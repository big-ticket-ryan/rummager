import type { ExpoConfig } from 'expo/config';
import brand from './brand.json';

// The app's name and slug live in brand.json. The store id below is permanent once the app is first
// uploaded to a store, so settle the name before then.
const storeId = 'com.firesideapps.rummager';

const config: ExpoConfig = {
  name: brand.name,
  slug: brand.slug,
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  backgroundColor: '#16244A',
  ios: { supportsTablet: true, bundleIdentifier: storeId },
  android: {
    package: storeId,
    adaptiveIcon: {
      backgroundColor: '#16244A',
      foregroundImage: './assets/android-icon-foreground.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
  },
  web: { favicon: './assets/favicon.png', bundler: 'metro' },
  plugins: [
    'expo-font',
    '@maplibre/maplibre-react-native',
    [
      'expo-location',
      { locationWhenInUsePermission: 'Shows sales near you and starts your route from where you are.' },
    ],
  ],
};

export default config;
