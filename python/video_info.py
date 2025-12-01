#!/usr/bin/env python3
import sys
import json
import yt_dlp
import os

def get_video_info(url, cookie_file=None):
    try:
        # First try fast flat extraction for basic info
        fast_opts = {
            "quiet": True,
            "no_warnings": True,
            "extract_flat": True,  # Fast mode - get basic info only
            "skip_download": True,
            "nocheckcertificate": True,
            "no_playlist": True,
            "http_headers": {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
            }
        }

        if cookie_file and os.path.isfile(cookie_file):
            fast_opts["cookiefile"] = cookie_file

        # Try fast extraction first
        with yt_dlp.YoutubeDL(fast_opts) as ydl:
            info = ydl.extract_info(url, download=False)

        # Extract basic info from flat mode
        video_id = info.get("id") or ""
        title = info.get("title") or "Untitled"
        uploader = info.get("uploader") or info.get("channel") or ""
        duration = info.get("duration") or 0
        
        # Get thumbnail - try from info first, then fallback
        thumbnail = info.get("thumbnail") or ""
        if not thumbnail:
            # Try thumbnails list
            thumbnails = info.get("thumbnails", [])
            if thumbnails:
                # Get best quality thumbnail
                for thumb in reversed(thumbnails):
                    if thumb.get("url"):
                        thumbnail = thumb["url"]
                        break
            # Fallback to standard YouTube thumbnail URL
            if not thumbnail and video_id:
                thumbnail = f"https://i.ytimg.com/vi/{video_id}/mqdefault.jpg"

        # Note: Duration may not be available in flat mode for some videos
        # We skip fetching it separately to keep preview fast
        # Duration will be 0 if not available in flat mode

        video_info = {
            "title": title,
            "uploader": uploader,
            "duration": duration,
            "thumbnail": thumbnail,
        }

        print(json.dumps({"success": True, "data": video_info}))
        sys.exit(0)

    except Exception as e:
        print(json.dumps({"success": False, "error": str(e)}))
        sys.exit(1)

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(json.dumps({"success": False, "error": "Missing URL parameter"}))
        sys.exit(1)

    url = sys.argv[1]
    cookie_file = sys.argv[2] if len(sys.argv) > 2 else None

    get_video_info(url, cookie_file)
