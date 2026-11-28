/**
 * Expo config plugin for @obsidian_north/nexa-metadata.
 *
 * This plugin intentionally does not request permissions: metadata access is
 * driven by URIs the host app already has access to. The host app must supply
 * its own platform permissions, including `NSPhotoLibraryUsageDescription`
 * for `ph://` on iOS and any MediaStore/URI grants required on Android.
 */
module.exports = function withNexaMetadata(config) {
  return config;
};
