import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FirebaseApp } from 'firebase/app';
import { type Auth, getReactNativePersistence, initializeAuth } from 'firebase/auth';

/** Keeps the sign-in on the phone. Without this a seller couldn't edit their sale after closing the app. */
export const openAuth = (app: FirebaseApp): Auth =>
  initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
