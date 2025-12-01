#!/bin/bash
# Script to create a portable Python environment for macOS
# This creates a python-mac folder with Python runtime and dependencies

echo "==================================="
echo "YouTube Downloader - macOS Python Setup"
echo "==================================="
echo ""

# Check if we're on macOS
if [[ "$OSTYPE" != "darwin"* ]]; then
    echo "Note: This script is designed for macOS."
    echo "On Windows, you already have python-win/ bundled."
    echo ""
    echo "To build macOS version:"
    echo "  1. Run this on a Mac, or"
    echo "  2. Use GitHub Actions / CI for cross-platform builds"
    echo ""
    echo "Skipping Python setup for macOS..."
    exit 0
fi

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Detect architecture
ARCH=$(uname -m)
echo "Detected architecture: $ARCH"

# Python version to install
PYTHON_VERSION="3.11.9"
OUTPUT_DIR="python-mac"

# Check if Python 3 is installed
if ! command -v python3 &> /dev/null; then
    echo -e "${RED}Error: Python 3 is not installed${NC}"
    echo "Please install Python 3 using Homebrew:"
    echo "  brew install python3"
    exit 1
fi

# Check Python version
CURRENT_PYTHON=$(python3 --version | cut -d' ' -f2)
echo "Current Python version: $CURRENT_PYTHON"

# Check if pip is installed
if ! command -v pip3 &> /dev/null; then
    echo -e "${RED}Error: pip3 is not installed${NC}"
    exit 1
fi

echo ""
echo "Creating portable Python environment..."
echo "This will create a '$OUTPUT_DIR' folder with Python and all dependencies."
echo ""

# Clean up existing folder
if [ -d "$OUTPUT_DIR" ]; then
    echo -e "${YELLOW}Warning: $OUTPUT_DIR already exists${NC}"
    read -p "Do you want to delete it and create a new one? (y/n) " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        echo "Removing existing $OUTPUT_DIR..."
        rm -rf "$OUTPUT_DIR"
    else
        echo "Aborted."
        exit 1
    fi
fi

# Create output directory
mkdir -p "$OUTPUT_DIR"

# Method 1: Using virtual environment (recommended)
echo ""
echo "Step 1: Creating Python virtual environment..."
python3 -m venv "$OUTPUT_DIR"

# Activate virtual environment
source "$OUTPUT_DIR/bin/activate"

# Upgrade pip
echo ""
echo "Step 2: Upgrading pip..."
pip install --upgrade pip setuptools wheel

# Install dependencies
echo ""
echo "Step 3: Installing yt-dlp and dependencies..."
pip install yt-dlp requests mutagen pycryptodomex websockets brotli certifi

# Check installations
echo ""
echo "Step 4: Verifying installations..."
echo "Python: $(python --version)"
echo "pip: $(pip --version)"
echo "yt-dlp: $(yt-dlp --version)"

# Create a test script
cat > "$OUTPUT_DIR/test.py" << 'EOF'
#!/usr/bin/env python3
import sys
print(f"Python {sys.version}")
print(f"Executable: {sys.executable}")

try:
    import yt_dlp
    print(f"yt-dlp version: {yt_dlp.version.__version__}")
    print("✅ yt-dlp imported successfully")
except Exception as e:
    print(f"❌ Error importing yt-dlp: {e}")
    sys.exit(1)

try:
    from yt_dlp import YoutubeDL
    print("✅ YoutubeDL imported successfully")
except Exception as e:
    print(f"❌ Error importing YoutubeDL: {e}")
    sys.exit(1)

print("\n✅ All imports successful!")
EOF

chmod +x "$OUTPUT_DIR/test.py"

# Test the environment
echo ""
echo "Step 5: Testing the environment..."
"$OUTPUT_DIR/bin/python3" "$OUTPUT_DIR/test.py"

# Deactivate virtual environment
deactivate

# Get folder size
FOLDER_SIZE=$(du -sh "$OUTPUT_DIR" | cut -f1)

echo ""
echo -e "${GREEN}==================================="
echo "✅ Setup completed successfully!"
echo "===================================${NC}"
echo ""
echo "Portable Python environment created in: $OUTPUT_DIR"
echo "Folder size: $FOLDER_SIZE"
echo ""
echo "What's included:"
echo "  - Python $CURRENT_PYTHON runtime"
echo "  - yt-dlp (latest version)"
echo "  - All required dependencies"
echo ""
echo "Usage:"
echo "  1. The Electron app will automatically detect this folder"
echo "  2. When building with 'npm run build:mac', Python will be bundled"
echo "  3. Users won't need to install Python separately"
echo ""
echo "To test manually:"
echo "  $OUTPUT_DIR/bin/python3 --version"
echo "  $OUTPUT_DIR/bin/yt-dlp --version"
echo ""
echo -e "${YELLOW}Note: This folder will be packaged with your app (~${FOLDER_SIZE})${NC}"
echo ""

# Optional: Create a symlink for easier access in development
if [ ! -L "python" ]; then
    echo "Creating symlink 'python' -> '$OUTPUT_DIR' for development..."
    ln -s "$OUTPUT_DIR" python
fi

echo ""
echo "Next steps:"
echo "  1. Test the app in development: npm start"
echo "  2. Build for production: npm run build:mac"
echo ""
echo -e "${GREEN}Done!${NC}"
