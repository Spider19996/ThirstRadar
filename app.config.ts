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
    // Added by libraries but not needed; Google Play asks about every one of them.
    blockedPermissions: [
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
    ],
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
    // The release build strips what it thinks is unused; WorkManager creates its database by name.
    ['expo-build-properties', { android: { extraProguardRules: '-keep class * extends androidx.room.RoomDatabase { <init>(); }' } }],
    ['expo-image-picker', { microphonePermission: false }],
    ['expo-camera', { cameraPermission: `${NAME} braucht die Kamera, um Einladungscodes zu scannen.`, recordAudioAndroid: false }],
    [
      'expo-location',
      {
        locationWhenInUsePermission: `${NAME} hängt deinen Standort an einen Check-in, wenn du das willst.`,
        locationAlwaysAndWhenInUsePermission: `${NAME} beendet deinen Check-in, wenn du den Ort verlässt.`,
        isAndroidBackgroundLocationEnabled: true,
        // Geofencing needs no foreground service, which Google Play would want declared.
        isAndroidForegroundServiceEnabled: false,
      },
    ],
  ],
  // GitHub Pages serves the web app from a sub folder.
  experiments: { typedRoutes: true, reactCompiler: true, baseUrl: process.env.WEB_BASE ?? '' },
  extra: { eas: { projectId: process.env.EAS_PROJECT_ID } },
};

export default config;
