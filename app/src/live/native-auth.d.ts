import type { Persistence, ReactNativeAsyncStorage } from 'firebase/auth';

// Firebase exports this only in its React Native build, which its type definitions leave out.
declare module 'firebase/auth' {
  export function getReactNativePersistence(storage: ReactNativeAsyncStorage): Persistence;
}
