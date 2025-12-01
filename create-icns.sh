#!/bin/bash
# Script to convert icon.ico to icon.icns for macOS
# This requires ImageMagick or sips (built-in on macOS)

echo "==================================="
echo "macOS Icon Converter (.ico -> .icns)"
echo "==================================="
echo ""

# Check if we're on macOS
if [[ "$OSTYPE" != "darwin"* ]]; then
    echo "Note: This script is designed for macOS."
    echo "On Windows/Linux, you can skip this step or run it on macOS."
    echo ""
    echo "If you need .icns file:"
    echo "  1. Use an online converter: https://cloudconvert.com/ico-to-icns"
    echo "  2. Or run this script on macOS"
    echo ""
    echo "Skipping icon conversion..."
    exit 0
fi

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

# Input and output
INPUT_ICON="icon.ico"
OUTPUT_ICON="build/icon.icns"
TEMP_DIR="build/icon.iconset"

# Check if input file exists
if [ ! -f "$INPUT_ICON" ]; then
    echo -e "${RED}Error: $INPUT_ICON not found${NC}"
    echo "Please ensure icon.ico exists in the project root"
    exit 1
fi

echo "Input: $INPUT_ICON"
echo "Output: $OUTPUT_ICON"
echo ""

# Create build directory if it doesn't exist
mkdir -p build

# Method 1: Using sips (built-in on macOS)
if command -v sips &> /dev/null; then
    echo "Using sips (macOS built-in tool)..."
    echo ""

    # Create iconset directory
    mkdir -p "$TEMP_DIR"

    echo "Converting icon to different sizes..."

    # Generate all required icon sizes
    # sips can't read .ico directly, so we first convert to png
    sips -s format png "$INPUT_ICON" --out "$TEMP_DIR/temp.png" &> /dev/null

    # Create all required sizes
    sips -z 16 16     "$TEMP_DIR/temp.png" --out "$TEMP_DIR/icon_16x16.png" &> /dev/null
    sips -z 32 32     "$TEMP_DIR/temp.png" --out "$TEMP_DIR/icon_16x16@2x.png" &> /dev/null
    sips -z 32 32     "$TEMP_DIR/temp.png" --out "$TEMP_DIR/icon_32x32.png" &> /dev/null
    sips -z 64 64     "$TEMP_DIR/temp.png" --out "$TEMP_DIR/icon_32x32@2x.png" &> /dev/null
    sips -z 128 128   "$TEMP_DIR/temp.png" --out "$TEMP_DIR/icon_128x128.png" &> /dev/null
    sips -z 256 256   "$TEMP_DIR/temp.png" --out "$TEMP_DIR/icon_128x128@2x.png" &> /dev/null
    sips -z 256 256   "$TEMP_DIR/temp.png" --out "$TEMP_DIR/icon_256x256.png" &> /dev/null
    sips -z 512 512   "$TEMP_DIR/temp.png" --out "$TEMP_DIR/icon_256x256@2x.png" &> /dev/null
    sips -z 512 512   "$TEMP_DIR/temp.png" --out "$TEMP_DIR/icon_512x512.png" &> /dev/null
    sips -z 1024 1024 "$TEMP_DIR/temp.png" --out "$TEMP_DIR/icon_512x512@2x.png" &> /dev/null

    # Remove temp file
    rm "$TEMP_DIR/temp.png"

    echo "Creating .icns file..."
    iconutil -c icns "$TEMP_DIR" -o "$OUTPUT_ICON"

    # Clean up
    rm -rf "$TEMP_DIR"

    echo -e "${GREEN}✅ Successfully created $OUTPUT_ICON${NC}"

# Method 2: Using ImageMagick (if installed)
elif command -v convert &> /dev/null; then
    echo "Using ImageMagick..."
    echo ""

    # Create iconset directory
    mkdir -p "$TEMP_DIR"

    echo "Converting icon to different sizes..."

    # Generate all required sizes
    convert "$INPUT_ICON" -resize 16x16     "$TEMP_DIR/icon_16x16.png"
    convert "$INPUT_ICON" -resize 32x32     "$TEMP_DIR/icon_16x16@2x.png"
    convert "$INPUT_ICON" -resize 32x32     "$TEMP_DIR/icon_32x32.png"
    convert "$INPUT_ICON" -resize 64x64     "$TEMP_DIR/icon_32x32@2x.png"
    convert "$INPUT_ICON" -resize 128x128   "$TEMP_DIR/icon_128x128.png"
    convert "$INPUT_ICON" -resize 256x256   "$TEMP_DIR/icon_128x128@2x.png"
    convert "$INPUT_ICON" -resize 256x256   "$TEMP_DIR/icon_256x256.png"
    convert "$INPUT_ICON" -resize 512x512   "$TEMP_DIR/icon_256x256@2x.png"
    convert "$INPUT_ICON" -resize 512x512   "$TEMP_DIR/icon_512x512.png"
    convert "$INPUT_ICON" -resize 1024x1024 "$TEMP_DIR/icon_512x512@2x.png"

    echo "Creating .icns file..."
    iconutil -c icns "$TEMP_DIR" -o "$OUTPUT_ICON"

    # Clean up
    rm -rf "$TEMP_DIR"

    echo -e "${GREEN}✅ Successfully created $OUTPUT_ICON${NC}"

else
    echo -e "${RED}Error: Neither 'sips' nor 'convert' (ImageMagick) found${NC}"
    echo ""
    echo "You have two options:"
    echo ""
    echo "1. Use sips (should be pre-installed on macOS):"
    echo "   This script should work automatically on macOS"
    echo ""
    echo "2. Install ImageMagick:"
    echo "   brew install imagemagick"
    echo ""
    echo "3. Or manually create .icns file:"
    echo "   - Use an online converter: https://cloudconvert.com/ico-to-icns"
    echo "   - Or use Finder: Get Info on .png file, copy icon, paste on .icns"
    echo ""
    exit 1
fi

# Verify the file was created
if [ -f "$OUTPUT_ICON" ]; then
    FILE_SIZE=$(ls -lh "$OUTPUT_ICON" | awk '{print $5}')
    echo ""
    echo "Icon details:"
    echo "  File: $OUTPUT_ICON"
    echo "  Size: $FILE_SIZE"
    echo ""
    echo -e "${GREEN}Done! You can now build for macOS:${NC}"
    echo "  npm run build:mac"
else
    echo -e "${RED}Error: Failed to create $OUTPUT_ICON${NC}"
    exit 1
fi

# Optional: Create a PNG version for Linux
if [ ! -f "build/icon.png" ]; then
    echo ""
    echo "Creating PNG icon for Linux..."
    if command -v sips &> /dev/null; then
        sips -s format png "$INPUT_ICON" --out "build/icon.png" -z 512 512 &> /dev/null
        echo -e "${GREEN}✅ Created build/icon.png for Linux${NC}"
    elif command -v convert &> /dev/null; then
        convert "$INPUT_ICON" -resize 512x512 "build/icon.png"
        echo -e "${GREEN}✅ Created build/icon.png for Linux${NC}"
    fi
fi

echo ""
echo -e "${GREEN}All done!${NC}"
