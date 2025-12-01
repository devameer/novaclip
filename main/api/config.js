const { qualityPresets, cookiesOptions, checkFFmpeg } = require('../utils/config');

function get() {
  return {
    quality_presets: qualityPresets,
    cookies_options: cookiesOptions,
    ffmpeg_available: checkFFmpeg(),
  };
}

function getFFmpegStatus() {
  return {
    available: checkFFmpeg(),
  };
}

module.exports = {
  get,
  getFFmpegStatus,
};

