#!/usr/bin/env python3
"""
Background worker that pulls download jobs from Redis and processes them with yt-dlp.
Progress and status updates are written back to Redis and published for SSE consumers.
"""

from __future__ import annotations

import json
import logging
import os
import queue
import re
import shutil
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Optional

import redis
from yt_dlp import YoutubeDL
from yt_dlp.utils import DownloadError


REDIS_HOST = os.getenv("REDIS_HOST", "127.0.0.1")
REDIS_PORT = int(os.getenv("REDIS_PORT", "6379"))
REDIS_DB = int(os.getenv("REDIS_DB", "0"))
REDIS_PASSWORD = os.getenv("REDIS_PASSWORD")

QUEUE_KEY = os.getenv("REDIS_QUEUE_KEY", "yt:jobs:queue")
JOBS_KEY = os.getenv("REDIS_JOBS_KEY", "yt:jobs:list")
JOB_DATA_PREFIX = os.getenv("REDIS_JOB_DATA_PREFIX", "yt:job:")
UPDATES_CHANNEL = os.getenv("REDIS_UPDATES_CHANNEL", "yt:jobs:updates")

# Ensure OUTPUT_DIR is set properly - use parent directory's downloads folder
DEFAULT_DOWNLOAD_DIR = Path(__file__).parent.parent / "downloads"
DOWNLOAD_DIR = Path(os.getenv("OUTPUT_DIR", str(DEFAULT_DOWNLOAD_DIR))).resolve()
DOWNLOAD_BASE_URL = os.getenv("DOWNLOAD_BASE_URL", "downloads").rstrip("/")
# Limit title length to prevent path too long errors on Windows (MAX_PATH = 260)
DEFAULT_OUTTMPL = os.getenv("YT_OUTTMPL", "%(title).90s [%(id)s].%(ext)s")

COOKIES_TXT_PATH = os.getenv("COOKIES_TXT_PATH")
COOKIES_BROWSER = os.getenv("COOKIES_BROWSER", "chrome")
COOKIES_BROWSER_PROFILE = os.getenv("COOKIES_BROWSER_PROFILE")

CONCURRENCY = max(1, int(os.getenv("WORKER_CONCURRENCY", "2")))
REDIS_TIMEOUT = int(os.getenv("REDIS_POP_TIMEOUT", "5"))

LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO").upper()
logging.basicConfig(
    level=getattr(logging, LOG_LEVEL, logging.INFO),
    format="%(asctime)s [%(levelname)s] %(threadName)s: %(message)s",
)
logger = logging.getLogger("worker")


def now_iso() -> str:
    return datetime.now(tz=timezone.utc).isoformat()


def job_key(job_id: str) -> str:
    return f"{JOB_DATA_PREFIX}{job_id}"


def sanitize_filename(filename: str) -> str:
    """
    Sanitize filename to be safe for Windows filesystems.
    Removes/replaces invalid characters: < > : " / \\ | ? *
    """
    # Replace problematic characters with safe alternatives
    replacements = {
        ':': ' -',
        '<': '',
        '>': '',
        '"': "'",
        '/': '-',
        '\\': '-',
        '|': '-',
        '?': '',
        '*': '',
    }

    for old, new in replacements.items():
        filename = filename.replace(old, new)

    # Remove control characters and other invalid chars
    filename = re.sub(r'[\x00-\x1f\x7f]', '', filename)

    # Trim whitespace and periods from ends
    filename = filename.strip('. ')

    # Ensure filename is not empty
    if not filename:
        filename = 'unnamed'

    return filename


def ensure_output_dir() -> None:
    DOWNLOAD_DIR.mkdir(parents=True, exist_ok=True)


def create_redis_client() -> redis.Redis:
    return redis.Redis(
        host=REDIS_HOST,
        port=REDIS_PORT,
        db=REDIS_DB,
        password=REDIS_PASSWORD,
        decode_responses=True,
        health_check_interval=30,
    )


def load_job(r: redis.Redis, job_id: str) -> Optional[Dict[str, Any]]:
    raw = r.get(job_key(job_id))
    if not raw:
        return None
    try:
        data = json.loads(raw)
        if isinstance(data, dict):
            return data
    except json.JSONDecodeError:
        logger.exception("Failed to decode job %s", job_id)
    return None


def save_job(r: redis.Redis, job: Dict[str, Any]) -> None:
    job["updated_at"] = now_iso()
    payload = json.dumps(job, ensure_ascii=False)
    pipe = r.pipeline()
    pipe.set(job_key(job["id"]), payload)
    pipe.publish(UPDATES_CHANNEL, payload)
    pipe.execute()


def summarize_status(d: Dict[str, Any]) -> float:
    total = d.get("total_bytes") or d.get("total_bytes_estimate")
    downloaded = d.get("downloaded_bytes")
    if total and downloaded:
        try:
            return float(downloaded) / float(total) * 100
        except ZeroDivisionError:
            return 0.0
    percent_str = d.get("_percent_str", "")
    if percent_str.endswith("%"):
        try:
            return float(percent_str.strip().replace("%", ""))
        except ValueError:
            return 0.0
    return 0.0


def format_speed(d: Dict[str, Any]) -> Optional[str]:
    speed = d.get("_speed_str") or d.get("speed")
    if speed is None:
        return None
    if isinstance(speed, (int, float)):
        return f"{speed/1024/1024:.2f} MiB/s"
    return str(speed)


def format_eta(d: Dict[str, Any]) -> Optional[str]:
    eta = d.get("_eta_str") or d.get("eta")
    if eta is None:
        return None
    return str(eta)


def build_output_url(filepath: Path) -> str:
    try:
        relative = filepath.relative_to(DOWNLOAD_DIR)
    except ValueError:
        relative = filepath.name
    from urllib.parse import quote

    return f"{DOWNLOAD_BASE_URL}/{quote(str(relative).replace(os.sep, '/'))}"


class DownloadWorker(threading.Thread):
    def __init__(self, id_: int, task_queue: "queue.Queue[str]") -> None:
        super().__init__(name=f"worker-{id_}", daemon=True)
        self.id_ = id_
        self._queue = task_queue
        self._redis = create_redis_client()

    def run(self) -> None:
        while True:
            try:
                job_id = self._queue.get()
                if job_id is None:
                    break
                self.handle_job(job_id)
            except Exception:
                logger.exception("Unhandled worker error")
            finally:
                self._queue.task_done()

    def handle_job(self, job_id: str) -> None:
        job = load_job(self._redis, job_id)
        if not job:
            logger.warning("Job %s disappeared from store", job_id)
            return

        # Check if job was paused before we started
        if job.get("status") == "paused":
            logger.info("Job %s is paused, skipping", job_id)
            return

        logger.info("Starting job %s (%s)", job_id, job.get("url"))
        job["status"] = "running"
        # Only reset progress if starting fresh (not resuming)
        if job.get("progress", 0) < 1:
            job["progress"] = 0.0
        job["error"] = None
        save_job(self._redis, job)

        last_update = 0.0
        finished_path: Optional[Path] = None

        def progress_hook(status: Dict[str, Any]) -> None:
            nonlocal last_update, finished_path, job
            
            # Check if job was cancelled/paused - reload from Redis to get latest status
            current_job = load_job(self._redis, job_id)
            if current_job:
                current_status = current_job.get("status")
                # Stop download if job was cancelled (marked as failed) or paused
                if current_status == "failed" and current_job.get("error") == "Cancelled by user":
                    logger.info("Job %s was cancelled by user, stopping download", job_id)
                    job["status"] = "failed"
                    job["error"] = "Cancelled by user"
                    save_job(self._redis, job)
                    raise DownloadError("Download cancelled by user")
                elif current_status == "paused":
                    logger.info("Job %s paused by user, stopping download", job_id)
                    job["status"] = "paused"
                    job["error"] = "Paused by user"
                    save_job(self._redis, job)
                    raise DownloadError("Download paused by user")
            
            now = time.time()
            status_type = status.get("status")

            if status_type == "downloading" and (now - last_update) >= 0.5:
                last_update = now
                job["progress"] = round(summarize_status(status), 2)
                job["speed"] = format_speed(status)
                job["eta"] = format_eta(status)
                job["status"] = "running"
                save_job(self._redis, job)
            elif status_type == "finished":
                finished_path = Path(status.get("filename", "")).resolve()
                job["progress"] = 100.0
                job["speed"] = None
                job["eta"] = None
                job["status"] = "processing"
                if finished_path:
                    job["filepath"] = str(finished_path)
                    job["filename"] = finished_path.name
                save_job(self._redis, job)

        download_type = job.get("download_type", "single")
        is_playlist = download_type == "playlist"
        playlist_numbering = job.get("playlist_numbering", "yes")

        # Determine output template based on settings
        # Using .90s to limit title length to 90 characters (prevents path too long errors)
        if is_playlist:
            if playlist_numbering == "yes":
                # With numbering: "00001 - Video Title.mp4"
                # Use os.sep for platform-specific path separator
                playlist_outtmpl = f"%(playlist).90s{os.sep}%(playlist_index)05d - %(title).90s.%(ext)s"
            else:
                # Without numbering: "Video Title.mp4"
                playlist_outtmpl = f"%(playlist).90s{os.sep}%(title).90s.%(ext)s"
        else:
            playlist_outtmpl = DEFAULT_OUTTMPL

        # Use restrictfilenames to ensure Windows compatibility
        ydl_opts: Dict[str, Any] = {
            "format": job.get("quality") or "bestvideo+bestaudio/best",
            "paths": {"home": str(DOWNLOAD_DIR).replace("\\", "/")},  # Use forward slashes for yt-dlp
            "outtmpl": {"default": playlist_outtmpl},
            "progress_hooks": [progress_hook],
            "noplaylist": not is_playlist,
            "merge_output_format": "mp4",
            "concurrent_fragment_downloads": 4,
            "postprocessors": [{"key": "FFmpegMetadata"}],
            "ignoreerrors": is_playlist,  # Continue on errors when downloading playlists
            "windowsfilenames": True,  # Restrict filenames to Windows-compatible characters
            "restrictfilenames": True,  # Additional filename restrictions (ASCII only)
            "outtmpl_na_placeholder": "",  # Replace unavailable fields with empty string instead of "NA"
        }

        cookies_mode = job.get("cookies_mode", "none")
        if cookies_mode == "cookies_txt":
            candidate = job.get("cookies_path") or COOKIES_TXT_PATH
            if candidate and Path(candidate).is_file():
                ydl_opts["cookiefile"] = candidate
                logger.debug("Job %s using cookies file %s", job_id, candidate)
        elif cookies_mode == "browser":
            profile = job.get("cookies_profile") or COOKIES_BROWSER_PROFILE
            ydl_opts["cookiesfrombrowser"] = (
                COOKIES_BROWSER,
                profile,
                None,
            )
            logger.debug(
                "Job %s using browser cookies (%s, profile=%s)",
                job_id,
                COOKIES_BROWSER,
                profile,
            )

        try:
            logger.info("Starting download with options: %s", {
                "format": ydl_opts["format"],
                "outtmpl": ydl_opts["outtmpl"]["default"],
                "windowsfilenames": ydl_opts.get("windowsfilenames"),
                "restrictfilenames": ydl_opts.get("restrictfilenames"),
                "download_dir": str(DOWNLOAD_DIR),
            })
            
            # Ensure download directory exists before starting
            DOWNLOAD_DIR.mkdir(parents=True, exist_ok=True)
            logger.info("Download directory: %s (exists: %s)", DOWNLOAD_DIR, DOWNLOAD_DIR.exists())
            
            with YoutubeDL(ydl_opts) as ydl:
                info = ydl.extract_info(job["url"], download=True)

            if info:
                job["title"] = info.get("title") or job.get("title")

                # Handle playlist downloads
                if is_playlist:
                    playlist_title = info.get("title") or info.get("playlist_title", "playlist")
                    playlist_folder = DOWNLOAD_DIR / playlist_title
                    if playlist_folder.exists():
                        job["filepath"] = str(playlist_folder)
                        job["filename"] = playlist_title
                        job["output_url"] = build_output_url(playlist_folder)
                    else:
                        job["output_url"] = None
                else:
                    # Single video download
                    if not finished_path:
                        requested = info.get("requested_downloads") or []
                        if requested:
                            filepath = requested[0].get("filepath") or requested[0].get("filename")
                            if filepath:
                                finished_path = Path(filepath).resolve()

                    if finished_path and finished_path.exists():
                        job["filepath"] = str(finished_path)
                        job["filename"] = finished_path.name
                        job["output_url"] = build_output_url(finished_path)
                    else:
                        job["output_url"] = None

            job["status"] = "completed"
            job["progress"] = 100.0
            job["eta"] = None
            job["speed"] = None
            save_job(self._redis, job)
            logger.info("Job %s completed", job_id)
        except DownloadError as err:
            # Check if this was a pause action (not a real error)
            if "paused by user" in str(err).lower():
                # Job is already marked as paused in progress_hook
                logger.info("Job %s was paused (not an error)", job_id)
            else:
                job["status"] = "failed"
                job["error"] = str(err).strip()
                save_job(self._redis, job)
                logger.error("Job %s failed (DownloadError): %s", job_id, err)
        except OSError as err:
            job["status"] = "failed"
            job["error"] = f"OSError({err.errno}, {err.strerror!r})"
            save_job(self._redis, job)
            logger.error("Job %s failed (OSError): errno=%s, strerror=%s, filename=%s",
                        job_id, err.errno, err.strerror, err.filename, exc_info=True)
        except Exception as err:  # noqa: BLE001
            job["status"] = "failed"
            job["error"] = repr(err)
            save_job(self._redis, job)
            logger.exception("Job %s crashed", job_id)


class QueuePoller(threading.Thread):
    def __init__(self, task_queue: "queue.Queue[str]") -> None:
        super().__init__(name="queue-poller", daemon=True)
        self._redis = create_redis_client()
        self._queue = task_queue

    def run(self) -> None:
        logger.info("Queue poller running, listening on %s", QUEUE_KEY)
        while True:
            try:
                result = self._redis.brpop(QUEUE_KEY, timeout=REDIS_TIMEOUT)
                if result is None:
                    continue
                _, job_id = result
                self._queue.put(job_id)
            except redis.ConnectionError:
                logger.exception("Lost connection to Redis, retrying in 2s")
                time.sleep(2)
                self._redis = create_redis_client()
            except Exception:
                logger.exception("Unexpected error while polling queue")
                time.sleep(1)


def main() -> None:
    ensure_output_dir()
    if not shutil.which("ffmpeg"):
        logger.warning("FFmpeg not found in PATH. Merging formats may fail.")

    task_queue: "queue.Queue[str]" = queue.Queue()

    workers = [DownloadWorker(index, task_queue) for index in range(1, CONCURRENCY + 1)]
    for worker in workers:
        worker.start()

    poller = QueuePoller(task_queue)
    poller.start()

    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        logger.info("Shutdown requested, waiting for workers to finish...")
    finally:
        for _ in workers:
            task_queue.put(None)  # sentinel
        for worker in workers:
            worker.join(timeout=5)
        logger.info("Worker shut down.")


if __name__ == "__main__":
    main()
