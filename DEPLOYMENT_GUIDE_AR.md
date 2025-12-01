# دليل نشر التطبيق على جميع المنصات
## دليل شامل لجعل البرنامج يعمل بدون تثبيت Python مسبقاً

---

## 📋 جدول المحتويات

1. [نظرة عامة](#نظرة-عامة)
2. [المتطلبات الأساسية](#المتطلبات-الأساسية)
3. [إعداد Python المدمج](#إعداد-python-المدمج)
4. [البناء لنظام Windows](#البناء-لنظام-windows)
5. [البناء لنظام macOS](#البناء-لنظام-macos)
6. [البناء لنظام Linux](#البناء-لنظام-linux)
7. [الاختبار والتحقق](#الاختبار-والتحقق)
8. [حل المشاكل الشائعة](#حل-المشاكل-الشائعة)

---

## 🎯 نظرة عامة

هذا الدليل يشرح كيفية بناء تطبيق NovaClip بحيث يعمل على جميع المنصات (Windows, macOS, Linux) بدون الحاجة لتثبيت Python مسبقاً على الجهاز. التطبيق سيحتوي على نسخة مدمجة من Python وجميع المكتبات المطلوبة.

### المبدأ الأساسي

نقوم بتضمين نسخة محمولة (Portable) من Python مع التطبيق، بحيث:
- لا يحتاج المستخدم لتثبيت Python
- لا يحتاج المستخدم لتثبيت أي مكتبات إضافية
- التطبيق يعمل فوراً بعد التثبيت
- كل منصة لها نسخة Python خاصة بها

---

## 🛠 المتطلبات الأساسية

### للتطوير والبناء:

1. **Node.js** (الإصدار 16 أو أحدث)
   ```bash
   # تحقق من التثبيت
   node --version
   npm --version
   ```

2. **Git** (للتحكم في الإصدارات)
   ```bash
   git --version
   ```

3. **Python 3.8+** (فقط لإنشاء النسخ المحمولة)
   ```bash
   python --version
   ```

4. **أدوات خاصة بكل منصة:**
   - **Windows**: لا شيء إضافي مطلوب
   - **macOS**: Xcode Command Line Tools
   - **Linux**: بيئة تطوير أساسية (gcc, make)

---

## 📦 إعداد Python المدمج

### 1. الخطوة الأولى: تحميل Python المحمول

#### لنظام Windows:

```bash
# 1. قم بتحميل Python Embeddable من الموقع الرسمي
# https://www.python.org/downloads/windows/
# ابحث عن "Windows embeddable package (64-bit)"

# 2. أنشئ مجلد python-win في مجلد المشروع
mkdir python-win

# 3. فك الضغط في المجلد python-win
# يجب أن يحتوي على:
# python-win/
#   ├── python.exe
#   ├── python38.dll (أو الإصدار الذي حملته)
#   ├── python38.zip
#   └── ...
```

#### لنظام macOS:

```bash
# استخدم السكريبت الموجود في المشروع
chmod +x setup-python-mac.sh
./setup-python-mac.sh

# أو يدوياً:
# 1. قم بإنشاء بيئة افتراضية
python3 -m venv python-mac/venv

# 2. تفعيل البيئة
source python-mac/venv/bin/activate

# 3. تثبيت المكتبات المطلوبة
pip install yt-dlp requests
```

#### لنظام Linux:

```bash
# 1. أنشئ مجلد python-linux
mkdir -p python-linux

# 2. أنشئ بيئة افتراضية
python3 -m venv python-linux/venv

# 3. تفعيل البيئة
source python-linux/venv/bin/activate

# 4. تثبيت المكتبات المطلوبة
pip install yt-dlp requests

# 5. إلغاء التفعيل
deactivate
```

### 2. تثبيت المكتبات المطلوبة

#### لنظام Windows:

بعد فك ضغط Python Embeddable:

```bash
# 1. قم بتعديل ملف python38._pth (أو الإصدار الذي تستخدمه)
# احذف علامة # من سطر import site

# 2. حمل get-pip.py
curl https://bootstrap.pypa.io/get-pip.py -o get-pip.py

# 3. ثبت pip
python-win/python.exe get-pip.py

# 4. ثبت المكتبات المطلوبة
python-win/python.exe -m pip install yt-dlp requests

# 5. احذف ملفات التثبيت المؤقتة
del get-pip.py
```

#### سكريبت تلقائي لـ Windows (setup-python-win.bat):

أنشئ ملف `setup-python-win.bat`:

```batch
@echo off
echo ========================================
echo Setting up Python for Windows Build
echo ========================================

REM تحديد الإصدار
set PYTHON_VERSION=3.11.7
set PYTHON_EMBED_URL=https://www.python.org/ftp/python/%PYTHON_VERSION%/python-%PYTHON_VERSION%-embed-amd64.zip

echo.
echo [1/5] Creating python-win directory...
if not exist python-win mkdir python-win

echo.
echo [2/5] Downloading Python Embeddable...
curl -L %PYTHON_EMBED_URL% -o python-embed.zip

echo.
echo [3/5] Extracting Python...
tar -xf python-embed.zip -C python-win
del python-embed.zip

echo.
echo [4/5] Configuring Python paths...
cd python-win
for %%f in (python*._pth) do (
    echo Lib\site-packages>> %%f
    echo import site>> %%f
)

echo.
echo [5/5] Installing dependencies...
curl https://bootstrap.pypa.io/get-pip.py -o get-pip.py
python.exe get-pip.py
python.exe -m pip install --upgrade pip
python.exe -m pip install yt-dlp requests
del get-pip.py

cd ..
echo.
echo ========================================
echo Python setup completed successfully!
echo ========================================
pause
```

---

## 🪟 البناء لنظام Windows

### 1. التحضير:

```bash
# تثبيت المكتبات
npm install

# إعداد Python
setup-python-win.bat
```

### 2. البناء:

```bash
# بناء NSIS Installer (مثبت تقليدي)
npm run build:win

# أو بناء نسخة محمولة (Portable)
npm run build:win:portable

# أو بناء مجلد غير مضغوط (للاختبار)
npm run build:win:dir
```

### 3. النتائج:

ستجد الملفات في مجلد `dist/`:

- `YouTube Downloader-1.0.0-Setup.exe` - المثبت الرئيسي
- أو `YouTube Downloader-1.0.0.exe` - النسخة المحمولة

### 4. الاختبار:

```bash
# شغل التطبيق من مجلد البناء
.\dist\win-unpacked\YouTube Downloader.exe
```

---

## 🍎 البناء لنظام macOS

### 1. التحضير:

```bash
# تثبيت المكتبات
npm install

# إعداد Python
chmod +x setup-python-mac.sh
./setup-python-mac.sh

# إنشاء الأيقونة
chmod +x create-icns.sh
./create-icns.sh
```

### 2. إنشاء ملفات Entitlements:

أنشئ ملف `build/entitlements.mac.plist`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>com.apple.security.cs.allow-jit</key>
    <true/>
    <key>com.apple.security.cs.allow-unsigned-executable-memory</key>
    <true/>
    <key>com.apple.security.cs.allow-dyld-environment-variables</key>
    <true/>
    <key>com.apple.security.network.client</key>
    <true/>
    <key>com.apple.security.network.server</key>
    <true/>
    <key>com.apple.security.files.user-selected.read-write</key>
    <true/>
</dict>
</plist>
```

### 3. البناء:

```bash
# بناء كامل مع الأيقونة و Python
npm run build:mac:full

# أو بناء عادي
npm run build:mac
```

### 4. النتائج:

- `dist/YouTube Downloader-1.0.0.dmg` - ملف DMG للتوزيع
- `dist/YouTube Downloader-1.0.0-mac.zip` - ملف مضغوط

### 5. التوقيع والتوثيق (اختياري):

```bash
# إذا كان لديك حساب Apple Developer
# قم بتعيين متغيرات البيئة:
export APPLEID="your-apple-id@email.com"
export APPLEIDPASS="app-specific-password"
export TEAM_ID="your-team-id"

# ثم قم بالبناء مع التوقيع
npm run build:mac
```

---

## 🐧 البناء لنظام Linux

### 1. التحضير:

```bash
# تثبيت المكتبات
npm install

# تثبيت أدوات البناء
sudo apt-get update
sudo apt-get install -y rpm build-essential

# إعداد Python
python3 -m venv python-linux/venv
source python-linux/venv/bin/activate
pip install yt-dlp requests
deactivate
```

### 2. البناء:

```bash
# بناء AppImage و deb
npm run build:linux
```

### 3. النتائج:

- `dist/YouTube Downloader-1.0.0.AppImage` - نسخة AppImage (محمولة)
- `dist/youtube-downloader_1.0.0_amd64.deb` - حزمة Debian

### 4. الاختبار:

```bash
# اختبار AppImage
chmod +x "dist/YouTube Downloader-1.0.0.AppImage"
"dist/YouTube Downloader-1.0.0.AppImage"

# أو تثبيت حزمة deb
sudo dpkg -i dist/youtube-downloader_1.0.0_amd64.deb
```

---

## ⚙️ تكوين electron-builder

### هيكل المجلدات المطلوب:

```
yt-electron-app/
├── main/                    # كود Electron الرئيسي
├── renderer/                # واجهة المستخدم
├── python/                  # سكريبتات Python (اختياري)
├── python-win/              # Python المدمج لـ Windows
│   ├── python.exe
│   ├── python311.dll
│   ├── Lib/
│   └── Scripts/
├── python-mac/              # Python المدمج لـ macOS
│   └── venv/
│       ├── bin/
│       └── lib/
├── python-linux/            # Python المدمج لـ Linux
│   └── venv/
│       ├── bin/
│       └── lib/
├── build/                   # موارد البناء
│   ├── icon.icns           # أيقونة macOS
│   ├── icon.png            # أيقونة Linux
│   └── entitlements.mac.plist
├── icon.ico                 # أيقونة Windows
├── package.json
└── README.md
```

### التحقق من package.json:

تأكد من أن ملف `package.json` يحتوي على:

```json
{
  "build": {
    "asar": true,
    "asarUnpack": [
      "python/**",
      "**/*.py"
    ],
    "files": [
      "main/**/*",
      "renderer/**/*",
      "python/**/*",
      "package.json"
    ],
    "win": {
      "extraResources": [
        {
          "from": "python-win",
          "to": "python",
          "filter": ["**/*"]
        }
      ]
    },
    "mac": {
      "extraResources": [
        {
          "from": "python-mac",
          "to": "python",
          "filter": ["**/*"]
        }
      ]
    },
    "linux": {
      "extraResources": [
        {
          "from": "python-linux",
          "to": "python",
          "filter": ["**/*"]
        }
      ]
    }
  }
}
```

---

## 🔍 الاختبار والتحقق

### 1. اختبار محلي قبل البناء:

```bash
# شغل التطبيق في وضع التطوير
npm start

# أو
npm run dev
```

### 2. التحقق من Python المدمج:

أنشئ ملف اختبار `test-python.js` في مجلد `main/`:

```javascript
const { spawn } = require('child_process');
const path = require('path');
const { app } = require('electron');

function testPython() {
  const isDev = process.env.NODE_ENV === 'development';
  const resourcesPath = isDev
    ? path.join(__dirname, '..')
    : process.resourcesPath;

  let pythonPath;

  if (process.platform === 'win32') {
    pythonPath = path.join(resourcesPath, 'python', 'python.exe');
  } else {
    pythonPath = path.join(resourcesPath, 'python', 'venv', 'bin', 'python');
  }

  console.log('Python Path:', pythonPath);

  const python = spawn(pythonPath, ['--version']);

  python.stdout.on('data', (data) => {
    console.log(`Python version: ${data}`);
  });

  python.stderr.on('data', (data) => {
    console.log(`Python version: ${data}`);
  });

  python.on('close', (code) => {
    console.log(`Python test exited with code ${code}`);
  });
}

module.exports = { testPython };
```

### 3. قائمة التحقق قبل الإصدار:

- [ ] Python يعمل على جميع المنصات
- [ ] yt-dlp مثبت ويعمل
- [ ] التطبيق يبدأ بدون أخطاء
- [ ] التحميل يعمل بشكل صحيح
- [ ] الأيقونات تظهر بشكل صحيح
- [ ] حجم التطبيق معقول (< 200 MB)
- [ ] لا توجد تبعيات خارجية مطلوبة

### 4. اختبار على أجهزة نظيفة:

```bash
# على جهاز بدون Python:
# 1. ثبت التطبيق
# 2. شغله
# 3. جرب تحميل فيديو
# 4. تحقق من السجلات (logs)
```

---

## 🐛 حل المشاكل الشائعة

### المشكلة 1: Python لا يعمل بعد البناء

**الأعراض:** خطأ "Python not found" أو "Cannot spawn python"

**الحل:**

```javascript
// في main.js، تحقق من المسار بشكل صحيح
const isDev = !app.isPackaged;
const resourcesPath = isDev
  ? path.join(__dirname, '..')
  : process.resourcesPath;

const pythonExecutable = process.platform === 'win32'
  ? 'python.exe'
  : path.join('venv', 'bin', 'python');

const pythonPath = path.join(resourcesPath, 'python', pythonExecutable);

console.log('Looking for Python at:', pythonPath);
```

### المشكلة 2: المكتبات المطلوبة غير موجودة

**الأعراض:** "No module named 'yt_dlp'" أو "ModuleNotFoundError"

**الحل:**

```bash
# تأكد من تثبيت المكتبات في المسار الصحيح

# Windows
python-win\python.exe -m pip list

# macOS/Linux
python-mac/venv/bin/python -m pip list
python-linux/venv/bin/python -m pip list

# إعادة التثبيت إذا لزم الأمر
python-win\python.exe -m pip install --force-reinstall yt-dlp
```

### المشكلة 3: حجم التطبيق كبير جداً

**الأعراض:** التطبيق أكبر من 300 MB

**الحل:**

```bash
# 1. احذف ملفات الاختبار والتطوير من Python
cd python-win
rmdir /s /q test
rmdir /s /q tcl
rmdir /s /q Doc

# 2. استخدم asar لضغط الملفات
# في package.json:
{
  "build": {
    "asar": true,
    "asarUnpack": ["python/**"]
  }
}

# 3. احذف المكتبات غير المستخدمة
python.exe -m pip uninstall -y <package-name>
```

### المشكلة 4: خطأ في الأذونات على macOS

**الأعراض:** "Python execution blocked" أو "Permission denied"

**الحل:**

```bash
# أضف أذونات التنفيذ
chmod +x python-mac/venv/bin/python
chmod +x python-mac/venv/bin/python3

# تحقق من entitlements.mac.plist
# يجب أن يحتوي على:
# com.apple.security.cs.allow-unsigned-executable-memory
```

### المشكلة 5: البناء يفشل على Linux

**الأعراض:** خطأ في electron-builder أو AppImage

**الحل:**

```bash
# ثبت المتطلبات المفقودة
sudo apt-get install -y \
  libgconf-2-4 \
  libatk1.0-0 \
  libatk-bridge2.0-0 \
  libgdk-pixbuf2.0-0 \
  libgtk-3-0 \
  libgbm-dev \
  libnss3-dev \
  libxss-dev

# امسح ذاكرة التخزين المؤقت
rm -rf dist
rm -rf node_modules
npm install
npm run build:linux
```

### المشكلة 6: yt-dlp لا يعمل

**الأعراض:** خطأ في التحميل أو "yt-dlp not working"

**الحل:**

```bash
# تحديث yt-dlp لأحدث إصدار
python-win\python.exe -m pip install --upgrade yt-dlp

# أو استخدم الثنائي المباشر
# حمل yt-dlp.exe من GitHub وضعه في مجلد python-win
```

---

## 📊 مقارنة أحجام التطبيق

| المنصة | حجم المثبت | حجم بعد التثبيت | ملاحظات |
|--------|------------|-----------------|----------|
| Windows (NSIS) | ~120 MB | ~200 MB | يتضمن Python + yt-dlp |
| Windows (Portable) | ~150 MB | ~150 MB | ملف واحد قابل للتشغيل |
| macOS (DMG) | ~130 MB | ~220 MB | يتضمن Python venv |
| Linux (AppImage) | ~140 MB | ~140 MB | محمول بالكامل |
| Linux (deb) | ~120 MB | ~200 MB | للتثبيت في النظام |

---

## 🚀 نصائح للتحسين

### 1. تقليل حجم التطبيق:

```bash
# استخدم Python مخصص بدون ملفات غير ضرورية
# احذف:
# - test/
# - tkinter/
# - idle/
# - ensurepip/
# - __pycache__/
```

### 2. تسريع البناء:

```bash
# استخدم ذاكرة التخزين المؤقت
# في package.json:
{
  "build": {
    "buildDependenciesFromSource": false,
    "nodeGypRebuild": false
  }
}
```

### 3. التحديثات التلقائية:

```bash
# استخدم electron-updater (موجود بالفعل)
# في main.js:
const { autoUpdater } = require('electron-updater');

app.on('ready', () => {
  autoUpdater.checkForUpdatesAndNotify();
});
```

---

## 📝 قائمة التحقق النهائية

### قبل الإصدار:

- [ ] تحديث رقم الإصدار في package.json
- [ ] اختبار على Windows 10/11
- [ ] اختبار على macOS 10.13+
- [ ] اختبار على Ubuntu/Debian
- [ ] التحقق من عمل Python
- [ ] التحقق من عمل yt-dlp
- [ ] اختبار تحميل فيديو حقيقي
- [ ] التحقق من الأيقونات
- [ ] مراجعة السجلات (logs)
- [ ] اختبار على أجهزة بدون Python

### بعد البناء:

- [ ] التحقق من حجم الملفات
- [ ] اختبار المثبت
- [ ] التحقق من التوقيعات (إن وجدت)
- [ ] رفع على GitHub Releases
- [ ] تحديث ملف README
- [ ] كتابة ملاحظات الإصدار

---

## 📚 موارد إضافية

### روابط مفيدة:

- [Electron Builder Documentation](https://www.electron.build/)
- [Python Embeddable Package](https://www.python.org/downloads/windows/)
- [yt-dlp Documentation](https://github.com/yt-dlp/yt-dlp)
- [electron-updater](https://www.electron.build/auto-update)

### أوامر سريعة:

```bash
# بناء لجميع المنصات (يتطلب البناء على كل منصة)
npm run build

# بناء Windows فقط
npm run build:win

# بناء macOS فقط
npm run build:mac

# بناء Linux فقط
npm run build:linux

# تنظيف مجلد البناء
rm -rf dist
rm -rf node_modules/.cache
```

---

## 🎉 الخلاصة

باتباع هذا الدليل، ستتمكن من:

1. ✅ بناء تطبيق يعمل على Windows, macOS, Linux
2. ✅ عدم الحاجة لتثبيت Python على جهاز المستخدم
3. ✅ توزيع التطبيق كملف مثبت واحد
4. ✅ ضمان عمل جميع المكتبات المطلوبة
5. ✅ إنشاء تطبيق احترافي جاهز للتوزيع

**ملاحظة مهمة:** قد تحتاج لبناء كل منصة على نظامها الخاص (Windows على Windows، macOS على macOS)، أو استخدام خدمات CI/CD مثل GitHub Actions للبناء التلقائي على جميع المنصات.

---

## 📞 الدعم

إذا واجهت أي مشاكل:

1. تحقق من السجلات في `logs/` folder
2. راجع قسم [حل المشاكل الشائعة](#حل-المشاكل-الشائعة)
3. تحقق من GitHub Issues
4. اتصل بالفريق التقني

---

**تم إنشاء هذا الدليل بتاريخ:** 2025-11-15
**الإصدار:** 1.0.0
**اللغة:** العربية
