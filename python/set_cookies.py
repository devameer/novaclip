#!/usr/bin/env python3
import sys
import json
import os
import stat

def save_cookies_text(netscape_text, cookie_file):
    try:
        if "Netscape HTTP Cookie File" not in netscape_text:
            print(json.dumps({
                "success": False,
                "error": "الملف ليس بصيغة Netscape المتوافقة مع yt-dlp."
            }))
            sys.exit(1)

        with open(cookie_file, "w", encoding="utf-8") as f:
            f.write(netscape_text)

        os.chmod(cookie_file, stat.S_IRUSR | stat.S_IWUSR)  # 0o600

        print(json.dumps({
            "success": True,
            "message": "تم حفظ الكوكيز بنجاح."
        }))
        sys.exit(0)

    except Exception as e:
        print(json.dumps({"success": False, "error": str(e)}))
        sys.exit(1)

if __name__ == "__main__":
    if len(sys.argv) < 3:
        print(json.dumps({"success": False, "error": "Missing required parameters"}))
        sys.exit(1)

    cookies_text = sys.argv[1]
    cookie_file = sys.argv[2]

    save_cookies_text(cookies_text, cookie_file)
