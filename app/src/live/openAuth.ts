import type { FirebaseApp } from 'firebase/app';
import { type Auth, getAuth } from 'firebase/auth';

/** Browsers remember the sign-in by themselves. Phones use openAuth.native.ts. */
export const openAuth = (app: FirebaseApp): Auth => getAuth(app);
