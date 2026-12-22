const { withAppBuildGradle } = require("expo/config-plugins");

// Use Android Gradle Plugin's per-developer debug key on fresh checkouts.
// Leave release credentials to the signing service or Android Studio.
module.exports = function withAndroidSigning(config) {
  return withAppBuildGradle(config, (config) => {
    const build = config.modResults;
    build.contents = build.contents
      .replace(
        /    signingConfigs \{\s+debug \{\s+storeFile file\('debug\.keystore'\)[^}]+}\s+}\s+buildTypes \{/,
        "    buildTypes {",
      )
      .replace(
        /(release \{\s+(?:\/\/[^\n]*\s+)*)signingConfig signingConfigs\.debug/,
        "$1",
      );
    return config;
  });
};
