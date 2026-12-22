const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
// Only the pure modules used for fare previews and place search are shared.
config.watchFolders = [path.resolve(__dirname, "../src/features")];
module.exports = config;
