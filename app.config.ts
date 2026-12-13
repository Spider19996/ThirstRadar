// SPDX-License-Identifier: GPL-3.0-or-later
import { existsSync } from 'node:fs';
import type { ExpoConfig } from 'expo/config';

// English name; German devices get the German one through `locales`.
const NAME = 'ThirstRadar';

const config: ExpoConfig = {
  name: NAME,
  slug: 'durstradar',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'durstradar',
  userInterfaceStyle: 'automatic',
  platforms: ['android', 'web'],
  locales: { de: { android: { app_name: 'DurstRadar' } } },
  android: {
    package: 'org.durstradar.app',
    adaptiveIcon: {
      backgroundColor: '#F2A900',
      foregroundImage: './assets/images/android-icon-foreground.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    ...(existsSync('./google-services.json') ? { googleServicesFile: './google-services.json' } : {}),
  },
  web: { output: 'single', favicon: './assets/images/favicon.png' },
  plugins: [
    'expo-router',
    ['expo-splash-screen', { backgroundColor: '#F2A900', image: './assets/images/splash-icon.png', imageWidth: 76 }],
    'expo-notifications',
    ['expo-image-picker', { microphonePermission: false }],
    ['expo-camera', { cameraPermission: `${NAME} braucht die Kamera, um Einladungscodes zu scannen.`, recordAudioAndroid: false }],
    [
      'expo-location',
      {
        locationWhenInUsePermission: `${NAME} hängt deinen Standort an einen Check-in, wenn du das willst.`,
        locationAlwaysAndWhenInUsePermission: `${NAME} beendet deinen Check-in, wenn du den Ort verlässt.`,
        isAndroidBackgroundLocationEnabled: true,
      },
    ],
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
  extra: { eas: { projectId: process.env.EAS_PROJECT_ID } },
};

export default config;
