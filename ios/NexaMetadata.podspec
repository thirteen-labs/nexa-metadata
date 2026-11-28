Pod::Spec.new do |s|
  s.name           = 'NexaMetadata'
  s.version        = '1.0.0'
  s.summary        = 'Universal metadata extraction for Expo / React Native'
  s.description    = 'Nexa Metadata — normalized audio/video/image/document metadata via AVFoundation & ImageIO'
  s.author         = { 'Obsidian North' => 'hello@obsidian-north.com' }
  s.homepage       = 'https://github.com/obsidian-north/nexa-metadata'
  s.license        = { :type => 'MIT' }
  s.platform       = :ios, '15.1'
  s.swift_version  = '5.9'
  s.source         = { :path => '.' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.{h,m,swift}'
end
