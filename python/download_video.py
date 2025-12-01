#!/usr/bin/env python3
import sys
import json
import yt_dlp
import os

def download_video(url, resolution, download_dir, cookie_file=None):
    try:
        height = "".join(ch for ch in resolution if ch.isdigit()) or "720"

        ydl_opts = {
            "format": f"best[height<={height}][ext=mp4]/best[height<={height}]",
            "outtmpl": os.path.join(download_dir, "%(title)s.%(ext)s"),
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

        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=True)
            filename = ydl.prepare_filename(info)

        print(json.dumps({
            "success": True,
            "message": f"Video {resolution} downloaded.",
            "filename": os.path.basename(filename)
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

    download_video(url, resolution, download_dir, cookie_file)
