#!/usr/bin/env python3
"""
Detect if a YouTube URL is a playlist or single video.
"""

import json
import sys
from yt_dlp import YoutubeDL
from yt_dlp.utils import DownloadError

def detect_url_type(url):
    """Detect if URL is a playlist or single video."""
    try:
        opts = {
            'quiet': True,
            'no_warnings': True,
            'extract_flat': True,
            'skip_download': True,
        }
        
        with YoutubeDL(opts) as ydl:
            info = ydl.extract_info(url, download=False)
            
            if not info:
                return {'type': 'unknown', 'error': 'Could not extract info'}
            
            # Check if it's a playlist
            if info.get('_type') == 'playlist' or 'entries' in info:
                entries = info.get('entries', [])
                if entries and len(entries) > 0:
                    return {
                        'type': 'playlist',
                        'playlist_title': info.get('title') or info.get('playlist_title') or 'Playlist',
                        'video_count': len(entries)
                    }
            
            # Check if URL contains playlist parameter
            if 'list=' in url.lower():
                # URL has playlist parameter but might be a single video in a playlist
                # Check if we got multiple entries
                entries = info.get('entries', [])
                if entries and len(entries) > 1:
                    return {
                        'type': 'playlist',
                        'playlist_title': info.get('title') or info.get('playlist_title') or 'Playlist',
                        'video_count': len(entries)
                    }
                else:
                    # Single video but URL has playlist parameter
                    return {
                        'type': 'single',
                        'is_in_playlist': True,
                        'video_title': info.get('title') or 'Video'
                    }
            
            # Single video
            return {
                'type': 'single',
                'video_title': info.get('title') or 'Video'
            }
            
    except DownloadError as e:
        return {'type': 'unknown', 'error': str(e)}
    except Exception as e:
        return {'type': 'unknown', 'error': str(e)}

if __name__ == '__main__':
    if len(sys.argv) < 2:
        print(json.dumps({'type': 'unknown', 'error': 'URL required'}))
        sys.exit(1)
    
    url = sys.argv[1]
    result = detect_url_type(url)
    print(json.dumps(result))
    sys.exit(0)

