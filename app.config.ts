// SPDX-License-Identifier: GPL-3.0-or-later
import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'ThirstRadar',
  slug: 'durstradar',
  version: '1.1.0',
  scheme: 'durstradar',
  userInterfaceStyle: 'automatic',
  platforms: ['web'],
  web: { output: 'single', favicon: './assets/images/favicon.png' },
  plugins: ['expo-router'],
  // GitHub Pages serves the app from a sub folder.
  experiments: { typedRoutes: true, reactCompiler: true, baseUrl: process.env.WEB_BASE ?? '' },
};

export default config;
