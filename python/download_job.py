#!/usr/bin/env python3
"""
Standalone download script for Electron app.
Receives job data as JSON and downloads directly without Redis.
"""

import json
import logging
import os
import re
import signal
import sys
from pathlib import Path
from typing import Any, Dict

from yt_dlp import YoutubeDL
from yt_dlp.utils import DownloadError

# Global flag for pause
pause_requested = False

def pause_handler(signum, frame):
    """Handle pause signal"""
    global pause_requested
    pause_requested = True
    logger.info('Pause signal received')

# Setup logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s [%(levelname)s] %(message)s',
)
logger = logging.getLogger('download_job')

def format_duration(seconds):
    """Format duration in seconds to HH:MM:SS"""
    if not seconds:
        return '0:00'
    hours = int(seconds // 3600)
    minutes = int((seconds % 3600) // 60)
    secs = int(seconds % 60)
    if hours > 0:
        return f'{hours}:{minutes:02d}:{secs:02d}'
    return f'{minutes}:{secs:02d}'

def format_speed(status):
    """Format download speed"""
    speed = status.get('_speed_str') or status.get('speed')
    if speed is None:
        return None
    if isinstance(speed, (int, float)):
        return f'{speed/1024/1024:.2f} MiB/s'
    return str(speed)

def summarize_status(status):
    """Calculate progress percentage"""
    total = status.get('total_bytes') or status.get('total_bytes_estimate')
    downloaded = status.get('downloaded_bytes')
    if total and downloaded:
        try:
            return float(downloaded) / float(total) * 100
        except ZeroDivisionError:
            return 0.0
    percent_str = status.get('_percent_str', '')
    if percent_str.endswith('%'):
        try:
            return float(percent_str.strip().replace('%', ''))
        except ValueError:
            return 0.0
    return 0.0

def main():
    global pause_requested
    
    # Setup signal handlers for pause/resume (Unix only)
    if sys.platform != 'win32':
        signal.signal(signal.SIGUSR1, pause_handler)  # Custom signal for pause
        signal.signal(signal.SIGCONT, lambda s, f: setattr(sys.modules[__name__], 'pause_requested', False))  # Resume
    
    if len(sys.argv) < 2:
        logger.error('Usage: download_job.py <job_json>')
        sys.exit(1)
    
    try:
        job_data = json.loads(sys.argv[1])
    except json.JSONDecodeError as e:
        logger.error(f'Failed to parse job data: {e}')
        sys.exit(1)
    
    job_id = job_data.get('id')
    url = job_data.get('url')
    quality = job_data.get('quality', 'bestvideo+bestaudio/best')
    download_type = job_data.get('download_type', 'single')
    playlist_numbering = job_data.get('playlist_numbering', 'yes')
    cookies_mode = job_data.get('cookies_mode', 'none')
    cookies_profile = job_data.get('cookies_profile')
    cookies_path = job_data.get('cookies_path')
    selected_video_ids = job_data.get('selected_video_ids')  # Array of video IDs to download
    audio_format = job_data.get('audio_format')  # MP3 format for audio downloads
    
    # Log job parameters for debugging
    logger.info(f'Job parameters - download_type: {download_type}, playlist_numbering: {playlist_numbering}, url: {url}, selected_video_ids: {selected_video_ids}')
    
    # Get download directory from environment variable
    # This is set by the Node.js process when spawning Python
    output_dir_env = os.getenv('OUTPUT_DIR')
    if not output_dir_env:
        # Fallback to default if not set
        output_dir_env = os.path.join(os.path.expanduser('~'), 'Downloads')
        logger.warning(f'OUTPUT_DIR not set, using default: {output_dir_env}')

    # Check if this is an audio download (MP3)
    is_audio_download = audio_format == 'mp3'

    # Use separate 'audios' folder for MP3 downloads
    if is_audio_download:
        download_dir = Path(output_dir_env).resolve() / 'audios'
    else:
        download_dir = Path(output_dir_env).resolve()

    download_dir.mkdir(parents=True, exist_ok=True)
    logger.info(f'Using download directory: {download_dir} (audio: {is_audio_download})')
    
    logger.info(f'Starting job {job_id}: {url}')
    
    # Print initial status
    print(f'UPDATE:{{"job_id":"{job_id}","status":"running","progress":0}}')
    sys.stdout.flush()
    
    # Determine output template
    is_playlist = download_type == 'playlist'
    logger.info(f'is_playlist: {is_playlist} (download_type: {download_type})')
    playlist_folder_name = None  # Store playlist folder name for later use
    
    if is_playlist:
        # For playlists, ensure all videos go into a folder named after the playlist
        # First, extract playlist info to get the playlist title
        try:
            # Extract playlist info first to get the title
            from yt_dlp import YoutubeDL as YDL
            meta_opts = {
                'quiet': True,
                'no_warnings': True,
                'extract_flat': True,
                'skip_download': True,
            }
            # Add cookies if needed for playlist info extraction
            if cookies_mode == 'cookies_txt' and cookies_path:
                cookies_file = Path(cookies_path)
                if cookies_file.is_file():
                    meta_opts['cookiefile'] = str(cookies_file)
            elif cookies_mode == 'browser' and cookies_profile:
                parts = cookies_profile.split()
                browser = parts[0] if parts else 'chrome'
                profile = parts[2] if len(parts) > 2 else None
                meta_opts['cookiesfrombrowser'] = (browser, profile, None)

            with YDL(meta_opts) as ydl:
                playlist_info = ydl.extract_info(url, download=False)
                playlist_title = playlist_info.get('title') or playlist_info.get('playlist_title') or 'playlist'
                # Sanitize playlist title for folder name
                playlist_folder_name = re.sub(r'[<>:"/\\|?*]', '', playlist_title)[:90]
                if not playlist_folder_name or playlist_folder_name.strip() == '':
                    playlist_folder_name = 'playlist'
        except Exception as e:
            logger.warning(f'Could not extract playlist title: {e}, using default')
            playlist_folder_name = 'playlist'

        # Create playlist folder path
        playlist_folder = download_dir / playlist_folder_name
        playlist_folder.mkdir(parents=True, exist_ok=True)
        logger.info(f'Created playlist folder: {playlist_folder}')

        # Set output template to use the playlist folder with absolute path
        if playlist_numbering == 'yes':
            outtmpl = str(playlist_folder / '%(playlist_index)05d - %(title).90s.%(ext)s')
        else:
            outtmpl = str(playlist_folder / '%(title).90s.%(ext)s')
    else:
        # For single videos/audios, use absolute path to download directory
        # For audio downloads, use simpler naming without ID
        if is_audio_download:
            outtmpl = str(download_dir / '%(title).90s.%(ext)s')
        else:
            outtmpl = str(download_dir / '%(title).90s [%(id)s].%(ext)s')
    
    # Setup yt-dlp options
    ydl_opts = {
        'format': quality,
        'outtmpl': {'default': outtmpl},
        'noplaylist': not is_playlist,
        'concurrent_fragment_downloads': 4,
        'ignoreerrors': is_playlist,
        'windowsfilenames': True,
        'restrictfilenames': True,
        'outtmpl_na_placeholder': '',
        'continue_dl': True,  # Enable resume support - yt-dlp will automatically resume partial downloads
    }

    # Configure postprocessors based on format
    if is_audio_download:
        # For MP3 audio downloads, extract audio and convert to MP3
        ydl_opts['postprocessors'] = [
            {
                'key': 'FFmpegExtractAudio',
                'preferredcodec': 'mp3',
                'preferredquality': '192',
            },
            {
                'key': 'FFmpegMetadata',
                'add_metadata': True,
            }
        ]
        # Keep original file naming after extraction
        ydl_opts['keepvideo'] = False
        # Write thumbnail to audio file if available
        ydl_opts['writethumbnail'] = False
        ydl_opts['writeinfojson'] = False
    else:
        # For video downloads, use mp4 and add metadata
        ydl_opts['merge_output_format'] = 'mp4'
        ydl_opts['postprocessors'] = [{'key': 'FFmpegMetadata'}]
    
    # If playlist and selected_video_ids is provided, filter the playlist
    if is_playlist and selected_video_ids and len(selected_video_ids) > 0:
        # Extract playlist entries and filter by selected IDs
        try:
            meta_opts = {
                'quiet': True,
                'no_warnings': True,
                'extract_flat': True,
                'skip_download': True,
            }
            if cookies_mode == 'cookies_txt' and cookies_path:
                cookies_file = Path(cookies_path)
                if cookies_file.is_file():
                    meta_opts['cookiefile'] = str(cookies_file)
            elif cookies_mode == 'browser' and cookies_profile:
                parts = cookies_profile.split()
                browser = parts[0] if parts else 'chrome'
                profile = parts[2] if len(parts) > 2 else None
                meta_opts['cookiesfrombrowser'] = (browser, profile, None)
            
            with YDL(meta_opts) as ydl:
                playlist_info = ydl.extract_info(url, download=False)
                entries = playlist_info.get('entries', [])
                selected_set = set(selected_video_ids)
                # Filter entries to only include selected videos
                filtered_entries = [entry for entry in entries if entry and entry.get('id') in selected_set]
                if not filtered_entries:
                    raise Exception('No matching videos found in playlist')
                # Create individual video URLs from selected entries
                video_urls = []
                for entry in filtered_entries:
                    video_id = entry.get('id')
                    if video_id:
                        video_urls.append(f"https://www.youtube.com/watch?v={video_id}")
                # Update URL to download individual videos
                url = video_urls[0] if len(video_urls) == 1 else video_urls
                ydl_opts['noplaylist'] = True  # Download as individual videos
                logger.info(f'Filtered playlist: {len(filtered_entries)} videos selected out of {len(entries)} total')
        except Exception as e:
            logger.warning(f'Failed to filter playlist by selected IDs: {e}, downloading entire playlist')
    
    # Add cookies if needed
    if cookies_mode == 'cookies_txt' and cookies_path:
        cookies_file = Path(cookies_path)
        if cookies_file.is_file():
            ydl_opts['cookiefile'] = str(cookies_file)
            logger.info(f'Using cookies file: {cookies_path}')
    elif cookies_mode == 'browser' and cookies_profile:
        # Parse browser profile (format: "chrome --profile default" or just "chrome")
        parts = cookies_profile.split()
        browser = parts[0] if parts else 'chrome'
        profile = parts[2] if len(parts) > 2 else None
        ydl_opts['cookiesfrombrowser'] = (browser, profile, None)
        logger.info(f'Using browser cookies: browser={browser}, profile={profile}')
    
    finished_path = None
    last_progress = 0.0
    
    def progress_hook(status):
        nonlocal finished_path, last_progress
        
        # Check for pause request
        if pause_requested:
            logger.info(f'Pause requested for job {job_id}')
            pause_data = {
                'job_id': job_id,
                'status': 'paused',
                'progress': last_progress
            }
            print(f'UPDATE:{json.dumps(pause_data)}')
            sys.stdout.flush()
            # Wait until resume (pause_requested becomes False)
            while pause_requested:
                import time
                time.sleep(0.5)
            logger.info(f'Resume requested for job {job_id}')
            resume_data = {
                'job_id': job_id,
                'status': 'running',
                'progress': last_progress
            }
            print(f'UPDATE:{json.dumps(resume_data)}')
            sys.stdout.flush()
        
        status_type = status.get('status')
        
        if status_type == 'downloading':
            progress = summarize_status(status)
            speed = format_speed(status)
            eta = status.get('_eta_str') or status.get('eta')
            
            # Only print if progress changed significantly
            if abs(progress - last_progress) >= 1.0:
                last_progress = progress
                progress_data = {
                    'job_id': job_id,
                    'progress': round(progress, 2),
                    'speed': speed,
                    'eta': eta
                }
                print(f'PROGRESS:{json.dumps(progress_data)}')
                sys.stdout.flush()
        
        elif status_type == 'finished':
            finished_path = Path(status.get('filename', '')).resolve()
            print(f'UPDATE:{{"job_id":"{job_id}","status":"processing","progress":100}}')
            sys.stdout.flush()
    
    ydl_opts['progress_hooks'] = [progress_hook]
    
    try:
        with YoutubeDL(ydl_opts) as ydl:
            # If multiple URLs (filtered playlist), download them one by one
            if isinstance(url, list):
                all_info = []
                for idx, video_url in enumerate(url, start=1):
                    try:
                        # Update output template for numbering if needed
                        if playlist_numbering == 'yes' and is_playlist:
                            ydl_opts['outtmpl'] = {'default': str(playlist_folder / f'{idx:05d} - %(title).90s.%(ext)s')}
                        info = ydl.extract_info(video_url, download=True)
                        if info:
                            all_info.append(info)
                    except Exception as e:
                        logger.warning(f'Failed to download video {idx}: {e}')
                        continue
                info = all_info[0] if all_info else None
            else:
                info = ydl.extract_info(url, download=True)
        
        if info:
            title = info.get('title') or info.get('uploader') or 'Unknown'
            
            # Update job with final info
            if is_playlist:
                # Use the playlist folder name we created earlier
                if playlist_folder_name:
                    playlist_folder = download_dir / playlist_folder_name
                    if playlist_folder.exists():
                        filepath = str(playlist_folder.resolve())
                        filename = playlist_folder_name
                    else:
                        # Fallback: try to find the folder
                        playlist_title = info.get('title') or info.get('playlist_title') or 'playlist'
                        playlist_title = re.sub(r'[<>:"/\\|?*]', '', playlist_title)[:90]
                        playlist_folder = download_dir / playlist_title
                        if playlist_folder.exists():
                            filepath = str(playlist_folder.resolve())
                            filename = playlist_title
                        else:
                            # Try to find any folder that was created
                            for item in download_dir.iterdir():
                                if item.is_dir() and item.name.startswith(playlist_title[:20] if playlist_title else 'playlist'):
                                    filepath = str(item.resolve())
                                    filename = item.name
                                    break
                            else:
                                filepath = None
                                filename = None
                else:
                    filepath = None
                    filename = None
            else:
                # For single files, try to find the actual downloaded file
                # For audio downloads, the file extension changes to .mp3 after conversion
                if is_audio_download:
                    # Build expected filename with .mp3 extension
                    sanitized_title = re.sub(r'[<>:"/\\|?*]', '', title)[:90]
                    expected_file = download_dir / f'{sanitized_title}.mp3'

                    if expected_file.exists():
                        filepath = str(expected_file.resolve())
                        filename = expected_file.name
                    else:
                        # Try to find any .mp3 file that matches the title
                        for item in download_dir.iterdir():
                            if item.is_file() and item.suffix.lower() == '.mp3' and sanitized_title[:30] in item.name:
                                filepath = str(item.resolve())
                                filename = item.name
                                break
                        else:
                            filepath = None
                            filename = None
                else:
                    # For video files
                    if finished_path and finished_path.exists():
                        filepath = str(finished_path.resolve())
                        filename = finished_path.name
                    else:
                        # Try to find the file
                        requested = info.get('requested_downloads') or []
                        if requested:
                            filepath_str = requested[0].get('filepath') or requested[0].get('filename')
                            if filepath_str:
                                finished_path = Path(filepath_str).resolve()
                                if finished_path.exists():
                                    filepath = str(finished_path)
                                    filename = finished_path.name
                                else:
                                    filepath = None
                                    filename = None
                            else:
                                filepath = None
                                filename = None
                        else:
                            filepath = None
                            filename = None
            
            # Print completion update
            completion_data = {
                'job_id': job_id,
                'status': 'completed',
                'progress': 100,
                'title': title,
                'filename': filename,
                'filepath': filepath,
            }
            print(f'UPDATE:{json.dumps(completion_data)}')
            sys.stdout.flush()
            
            logger.info(f'Job {job_id} completed successfully')
            sys.exit(0)
        else:
            raise Exception('No info returned from yt-dlp')
            
    except DownloadError as e:
        error_msg = str(e).strip()
        logger.error(f'Job {job_id} failed: {error_msg}')
        error_data = {
            'job_id': job_id,
            'status': 'failed',
            'error': error_msg
        }
        print(f'UPDATE:{json.dumps(error_data)}')
        sys.stdout.flush()
        sys.exit(1)
    except Exception as e:
        error_msg = repr(e)
        logger.exception(f'Job {job_id} crashed')
        error_data = {
            'job_id': job_id,
            'status': 'failed',
            'error': error_msg
        }
        print(f'UPDATE:{json.dumps(error_data)}')
        sys.stdout.flush()
        sys.exit(1)

if __name__ == '__main__':
    main()

