import { type FirebaseApp, initializeApp } from 'firebase/app';
import { type Auth, connectAuthEmulator, signInAnonymously } from 'firebase/auth';
import { connectFirestoreEmulator, type Firestore, getFirestore } from 'firebase/firestore';
import { openAuth } from './openAuth';

// Expo copies these into the app when it is built. They are public ids, not secrets.
const projectId = process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID;
const apiKey = process.env.EXPO_PUBLIC_FIREBASE_API_KEY;
const appId = process.env.EXPO_PUBLIC_FIREBASE_APP_ID;
const database = process.env.EXPO_PUBLIC_FIRESTORE_DATABASE || '(default)';
/** Set to this computer's address to use the local emulators instead of a real project. */
const emulatorHost = process.env.EXPO_PUBLIC_EMULATOR_HOST;

export interface Live {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
}

function connect(): Live | null {
  if (emulatorHost) {
    const app = initializeApp({ projectId: 'demo-sales', apiKey: 'demo' });
    const live = { app, auth: openAuth(app), db: getFirestore(app) };
    connectAuthEmulator(live.auth, `http://${emulatorHost}:9099`, { disableWarnings: true });
    connectFirestoreEmulator(live.db, emulatorHost, 8080);
    return live;
  }
  if (!projectId || !apiKey) return null;
  const app = initializeApp({ projectId, apiKey, appId, authDomain: `${projectId}.firebaseapp.com` });
  return { app, auth: openAuth(app), db: getFirestore(app, database) };
}

/** Null when the app was built without a backend. It then shows only the sales it ships with. */
export const live = connect();

/** The account a seller posts from. Made on their first post, so shoppers never need one. */
export async function sellerUid({ auth }: Live): Promise<string> {
  await auth.authStateReady();
  return (auth.currentUser ?? (await signInAnonymously(auth)).user).uid;
}
