#!/usr/bin/env python3
import sys
import json
import yt_dlp
import os
import re

def sanitize_for_fs(name, fallback="playlist"):
    cleaned = re.sub(r'[\\/*?:"<>|]', "_", (name or "").strip())
    cleaned = cleaned.strip(". ")
    if not cleaned:
        cleaned = fallback
    return cleaned[:180]

def unique_subfolder(base_dir, desired_name):
    candidate_name = desired_name
    suffix = 2
    while True:
        path = os.path.join(base_dir, candidate_name)
        if not os.path.exists(path):
            return path, candidate_name
        candidate_name = f"{desired_name} ({suffix})"
        suffix += 1

def download_playlist(url, resolution, download_dir, cookie_file=None, numbered=True, start_index=None, end_index=None, selected_video_ids=None):
    try:
        # Get playlist metadata
        meta_opts = {
            "quiet": True,
            "no_warnings": True,
            "extract_flat": True,
            "skip_download": True,
            "nocheckcertificate": True,
            "http_headers": {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
            }
        }

        if cookie_file and os.path.isfile(cookie_file):
            meta_opts["cookiefile"] = cookie_file

        with yt_dlp.YoutubeDL(meta_opts) as ydl:
            info = ydl.extract_info(url, download=False)

        playlist_title = info.get("title") or "playlist"
        safe_name = sanitize_for_fs(playlist_title)
        target_dir, final_name = unique_subfolder(download_dir, safe_name)
        os.makedirs(target_dir, exist_ok=True)

        # Filter videos if selected_video_ids is provided
        entries = info.get("entries", [])
        if selected_video_ids and len(selected_video_ids) > 0:
            # Convert selected_video_ids to set for faster lookup
            selected_set = set(selected_video_ids)
            # Filter entries to only include selected videos
            filtered_entries = [entry for entry in entries if entry and entry.get("id") in selected_set]
            if not filtered_entries:
                print(json.dumps({"success": False, "error": "No matching videos found in playlist"}))
                sys.exit(1)
            # Create a custom playlist URL with only selected videos
            # We'll download them individually
            video_urls = []
            for entry in filtered_entries:
                video_id = entry.get("id")
                if video_id:
                    video_urls.append(f"https://www.youtube.com/watch?v={video_id}")
        else:
            # Download entire playlist
            video_urls = [url]

        # Download playlist
        height = "".join(ch for ch in resolution if ch.isdigit())
        if height:
            fmt = f"best[height<={height}][ext=mp4]/best[height<={height}]"
        else:
            fmt = "bestvideo+bestaudio/best"

        if numbered:
            if selected_video_ids and len(selected_video_ids) > 0:
                # For selected videos, use a counter starting from 1
                filename_template = "%(playlist_index)05d - %(title)s.%(ext)s"
            else:
                filename_template = "%(playlist_index)05d - %(title)s.%(ext)s"
        else:
            filename_template = "%(title)s.%(ext)s"

        ydl_opts = {
            "format": fmt,
            "outtmpl": os.path.join(target_dir, filename_template),
            "noplaylist": len(video_urls) == 1 and not video_urls[0].startswith("https://www.youtube.com/playlist"),
            "ignoreerrors": True,
            "noprogress": True,
            "quiet": True,
            "no_warnings": True,
            "nocheckcertificate": True,
            "http_headers": {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
            }
        }

        if cookie_file and os.path.isfile(cookie_file):
            ydl_opts["cookiefile"] = cookie_file

        if start_index:
            ydl_opts["playliststart"] = start_index
        if end_index:
            ydl_opts["playlistend"] = end_index

        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            if selected_video_ids and len(selected_video_ids) > 0:
                # Download selected videos individually
                for idx, video_url in enumerate(video_urls, start=1):
                    try:
                        # Update filename template to use index instead of playlist_index
                        if numbered:
                            ydl_opts["outtmpl"] = os.path.join(target_dir, f"{idx:05d} - %(title)s.%(ext)s")
                        ydl.download([video_url])
                    except Exception as e:
                        print(f"Warning: Failed to download video {video_url}: {str(e)}", file=sys.stderr)
                        continue
            else:
                ydl.download(video_urls)

        print(json.dumps({
            "success": True,
            "message": f"Playlist downloaded to folder '{final_name}'.",
            "folder": final_name
        }))
        sys.exit(0)

    except Exception as e:
        print(json.dumps({"success": False, "error": str(e)}))
        sys.exit(1)

if __name__ == "__main__":
    if len(sys.argv) < 4:
        print(json.dumps({"success": False, "error": "Missing required parameters"}))
        sys.exit(1)

    url = sys.argv[1]
    resolution = sys.argv[2]
    download_dir = sys.argv[3]
    cookie_file = sys.argv[4] if len(sys.argv) > 4 else None
    numbered = sys.argv[5].lower() == "true" if len(sys.argv) > 5 else True
    start_index = int(sys.argv[6]) if len(sys.argv) > 6 and sys.argv[6] else None
    end_index = int(sys.argv[7]) if len(sys.argv) > 7 and sys.argv[7] else None
    selected_video_ids = None
    if len(sys.argv) > 8 and sys.argv[8]:
        try:
            selected_video_ids = json.loads(sys.argv[8])
        except:
            selected_video_ids = None

    download_playlist(url, resolution, download_dir, cookie_file, numbered, start_index, end_index, selected_video_ids)
