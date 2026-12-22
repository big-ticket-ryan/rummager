import { readFileSync } from 'node:fs';
import { type FirebaseApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import { connectFirestoreEmulator, doc, type Firestore, getFirestore, setDoc, setLogLevel } from 'firebase/firestore';
import type { LiveSale } from '../../src/domain/listing';
import type { EventBundle } from '../../src/domain/types';
import { eventRecord, listedSaleRecord, watchSales } from '../../src/live/sales';

// Refused writes are the point of many of these tests.
setLogLevel('silent');

const HOST = '127.0.0.1';
const project = { projectId: 'demo-sales', apiKey: 'demo' };
export const bundle = JSON.parse(
  readFileSync(new URL('../../src/data/belgium-wi/event.json', import.meta.url), 'utf8'),
) as EventBundle;

let count = 0;

/** A separate copy of the app, connected to the emulators. */
function phone(token?: 'owner'): { app: FirebaseApp; db: Firestore } {
  const app = initializeApp(project, `phone-${count++}`);
  const db = getFirestore(app, 'sales');
  connectFirestoreEmulator(db, HOST, 8080, token ? { mockUserToken: token } : {});
  return { app, db };
}

export const shopper = () => phone().db;

export async function seller(): Promise<{ db: Firestore; uid: string }> {
  const { app, db } = phone();
  const auth = getAuth(app);
  connectAuthEmulator(auth, `http://${HOST}:9099`, { disableWarnings: true });
  return { db, uid: (await signInAnonymously(auth)).user.uid };
}

/** Skips the rules, like our own setup script does. */
export const admin = phone('owner').db;

export async function reset(): Promise<void> {
  const url = `http://${HOST}:8080/emulator/v1/projects/demo-sales/databases/sales/documents`;
  const cleared = await fetch(url, { method: 'DELETE' });
  if (!cleared.ok) throw new Error(`Couldn't clear the emulator: ${cleared.status}`);
  await setDoc(doc(admin, 'events', bundle.event.id), eventRecord(bundle));
  const listed = bundle.sales.slice(0, 3);
  await Promise.all(listed.map((s) => setDoc(doc(admin, 'sales', s.id), listedSaleRecord(s))));
}

/** Watches like the app does, and lets a test wait until something shows up. */
export function watching(db: Firestore, since = 0) {
  const seen = new Map<string, LiveSale>();
  let check = () => {};
  const stop = watchSales(db, bundle.event.id, since, (changed) => {
    for (const s of changed) seen.set(s.id, s);
    check();
  });
  const until = (ready: () => boolean) =>
    new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Never arrived. Seen: ${[...seen.keys()].join(', ')}`)), 8000);
      check = () => {
        if (!ready()) return;
        clearTimeout(timer);
        resolve();
      };
      check();
    });
  return { seen, until, stop };
}
