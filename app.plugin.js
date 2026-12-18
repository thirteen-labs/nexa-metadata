/**
 * Expo config plugin for @obsidian_north/nexa-metadata.
 *
 * This plugin adds no permissions: metadata access is driven by URIs the host
 * app already has access to. The host app owns its permissions and any
 * MediaStore/URI grants required on Android. The iOS module does not support
 * `ph://` URIs; resolve Photos assets to `file://` first.
 *
 * On Android it enables core library desugaring in the host app, because
 * jaudiotagger uses java.nio.file (API 26+) and the module supports API 24.
 * Android Gradle Plugin requires desugaring to be on in every module.
 */
const DESUGAR_DEPENDENCY = "com.android.tools:desugar_jdk_libs_nio:2.1.5";

function enableCoreLibraryDesugaring(gradle) {
  let contents = gradle;

  const compileOptions = /compileOptions\s*\{/;
  const desugarFlag = /coreLibraryDesugaringEnabled\s*(=\s*)?(true|false)/;
  if (compileOptions.test(contents)) {
    if (desugarFlag.test(contents)) {
      contents = contents.replace(desugarFlag, "coreLibraryDesugaringEnabled true");
    } else if (!/coreLibraryDesugaringEnabled/.test(contents)) {
      contents = contents.replace(
        compileOptions,
        (match) => `${match}\n        coreLibraryDesugaringEnabled true`
      );
    }
  } else if (!/coreLibraryDesugaringEnabled/.test(contents)) {
    contents +=
      "\nandroid {\n    compileOptions {\n        coreLibraryDesugaringEnabled true\n    }\n}\n";
  }

  if (!/desugar_jdk_libs(_nio)?/.test(contents)) {
    contents += `\ndependencies {\n    coreLibraryDesugaring '${DESUGAR_DEPENDENCY}'\n}\n`;
  }
  return contents;
}

function withNexaMetadata(config) {
  let withAppBuildGradle;
  try {
    ({ withAppBuildGradle } = require("expo/config-plugins"));
  } catch (e) {
    // Not an Expo config context; leave the app build untouched.
    return config;
  }
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language === "groovy") {
      cfg.modResults.contents = enableCoreLibraryDesugaring(cfg.modResults.contents);
    }
    return cfg;
  });
}

withNexaMetadata.enableCoreLibraryDesugaring = enableCoreLibraryDesugaring;

module.exports = withNexaMetadata;
