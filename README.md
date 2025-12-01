# NovaClip - Electron App

تطبيق سطح المكتب لتحميل مقاطع فيديو YouTube مبني على Electron.

## الميزات

- ✅ نفس التصميم بالضبط من الموقع
- ✅ أفضل أداء مع Electron IPC
- ✅ SQLite بدلاً من Redis (أخف وأبسط)
- ✅ Real-time updates عبر IPC
- ✅ System Tray support
- ✅ Desktop Notifications

## المتطلبات

### جميع الأنظمة:
- Node.js 18+

### Windows:
- Python 3.8+ (أو استخدام Python المضمن مع التطبيق)
- yt-dlp
- FFmpeg (اختياري، لكن موصى به)

### macOS:
- Python 3.8+ (مثبت مسبقاً على معظم أنظمة Mac)
- yt-dlp: `brew install yt-dlp`
- FFmpeg: `brew install ffmpeg`

راجع [دليل macOS](MACOS-SETUP.md) للتفاصيل

### Linux:
- Python 3.8+
- yt-dlp
- FFmpeg

## التثبيت

```bash
cd yt-electron-app
npm install
```

## التشغيل

```bash
npm start
```

أو للتطوير:

```bash
npm run dev
```

## البناء

### Windows
```bash
npm run build:win
```

### macOS
```bash
# بناء كامل مع Python مضمن (موصى به - مثل Windows)
npm run build:mac:full

# أو بناء سريع (يحتاج Python على نظام المستخدم)
npm run build:mac
```

**ملاحظة:** `build:mac:full` يضمّن Python تلقائياً - المستخدم لن يحتاج تثبيت شيء!

للمزيد من التفاصيل، راجع [دليل macOS الكامل](MACOS-SETUP.md)

### Linux
```bash
npm run build:linux
```

## البنية

```
yt-electron-app/
├── main/              # Main Process (Node.js)
│   ├── main.js       # Electron entry point
│   ├── preload.js    # Preload script
│   ├── api/          # API handlers
│   ├── storage/      # SQLite storage
│   └── worker/       # Python worker wrapper
├── renderer/         # Renderer Process (Frontend)
│   ├── index.html
│   ├── css/
│   └── js/
└── python/           # Python scripts (نفس الكود)
```

## التطوير

المشروع يستخدم:
- **Electron** - Desktop framework
- **better-sqlite3** - SQLite driver
- **Python** - yt-dlp worker

## الرخصة

MIT

