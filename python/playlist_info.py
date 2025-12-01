#!/usr/bin/env python3
"""
Extract comprehensive playlist information including statistics and video details.
"""

import sys
import json
import yt_dlp
import os
from datetime import datetime


def get_playlist_info(url, cookie_file=None):
    """
    Extract detailed information from a YouTube playlist.
    Uses two-pass approach: fast extraction then selective detail fetching.
    """
    # First pass: Fast extraction with flat mode
    fast_opts = {
        'quiet': True,
        'no_warnings': True,
        'extract_flat': 'in_playlist',  # Fast mode - get basic info only
        'skip_download': True,
        'ignoreerrors': True,
        'nocheckcertificate': True,
        'http_headers': {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
    }

    if cookie_file and os.path.isfile(cookie_file):
        fast_opts['cookiefile'] = cookie_file

    try:
        # Get playlist metadata and basic video list
        with yt_dlp.YoutubeDL(fast_opts) as ydl:
            playlist_info = ydl.extract_info(url, download=False)

        if not playlist_info:
            print(json.dumps({'success': False, 'error': 'Failed to extract playlist information'}))
            sys.exit(1)

        # Extract playlist metadata
        playlist_title = playlist_info.get('title', 'Untitled Playlist')
        playlist_id = playlist_info.get('id', '')
        uploader = playlist_info.get('uploader', playlist_info.get('channel', 'Unknown'))
        description = playlist_info.get('description', '')
        
        # Process videos from flat extraction
        entries = playlist_info.get('entries', [])
        videos = []
        total_duration = 0
        video_count = len(entries)
        
        for idx, entry in enumerate(entries):
            if not entry:
                continue
            
            video_id = entry.get('id', '')
            if not video_id:
                continue
                
            video_url = f"https://www.youtube.com/watch?v={video_id}"
            
            # Get duration from flat extraction (available for most videos)
            duration = entry.get('duration', 0) or 0
            total_duration += duration
            
            # Get best available thumbnail
            thumbnails = entry.get('thumbnails', [])
            thumbnail = ''
            if thumbnails:
                for thumb in reversed(thumbnails):
                    if thumb.get('url'):
                        thumbnail = thumb['url']
                        break
            elif video_id:
                # Fallback to standard YouTube thumbnail URLs
                thumbnail = f"https://i.ytimg.com/vi/{video_id}/mqdefault.jpg"
            
            video_data = {
                'id': video_id,
                'title': entry.get('title', 'Untitled'),
                'description': '',  # Not available in flat mode
                'channel': entry.get('uploader', entry.get('channel', uploader)),
                'channel_id': entry.get('uploader_id', entry.get('channel_id', '')),
                'duration': duration,
                'views': 0,  # Not available in fast mode
                'likes': 0,  # Not available in fast mode
                'comments': 0,  # Not available in fast mode
                'thumbnail': thumbnail,
                'url': video_url,
                'uploaded_date': '',  # Not available in fast mode
                'upload_timestamp': 0,
            }
            
            videos.append(video_data)
        
        # Calculate statistics
        avg_duration = total_duration / video_count if video_count > 0 else 0
        
        result = {
            'success': True,
            'title': playlist_title,
            'id': playlist_id,
            'uploader': uploader,
            'description': description,
            'video_count': video_count,
            'total_duration': total_duration,
            'avg_duration': avg_duration,
            'total_views': 0,  # Not available in fast mode
            'avg_views': 0,
            'total_likes': 0,
            'videos': videos,
            'url': url,
            'fast_mode': True,  # Indicate this was fast extraction
        }
        
        print(json.dumps(result, ensure_ascii=False))
        sys.exit(0)
        
    except Exception as e:
        print(json.dumps({
            'success': False,
            'error': str(e)
        }))
        sys.exit(1)


if __name__ == '__main__':
    if len(sys.argv) < 2:
        print(json.dumps({'success': False, 'error': 'Missing playlist URL'}))
        sys.exit(1)
    
    url = sys.argv[1]
    cookie_file = sys.argv[2] if len(sys.argv) > 2 else None
    get_playlist_info(url, cookie_file)
