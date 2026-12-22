import type { ExpoConfig } from 'expo/config';
import brand from './brand.json';

// The name, slug and store id live in brand.json. The store id is permanent once the app is first
// uploaded to a store, so settle the name before then.

const config: ExpoConfig = {
  name: brand.name,
  slug: brand.slug,
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  backgroundColor: '#16244A',
  ios: { supportsTablet: true, bundleIdentifier: brand.storeId },
  android: {
    package: brand.storeId,
    // Libraries ask for these by default and the app doesn't use them.
    blockedPermissions: [
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.VIBRATE',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
    ],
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
    './plugins/withMapGlyphs',
    [
      'expo-location',
      { locationWhenInUsePermission: 'Shows sales near you and starts your route from where you are.' },
    ],
  ],
};

export default config;
