// Loads town data into a database, and tries out Firestore's search on it. Needs ../app installed.
//
//   npm run data -- setup          write Belgium's event and its village list, leaving claimed sales alone
//   npm run data -- trial          compare Firestore's search with the app's own, and time it
//   npm run data -- fill 5000      add made-up sales across Wisconsin, to try search at scale
//   npm run data -- clean          delete the made-up sales
//
// Uses the emulator when FIRESTORE_EMULATOR_HOST is set. Otherwise set SALES_PROJECT to a project id, and sign in with
// GOOGLE_APPLICATION_CREDENTIALS or `gcloud auth application-default login`. The emulator has no text or distance search.
import { readFileSync } from 'node:fs';
import { GeoPoint as ClientGeoPoint } from 'firebase/firestore';
import { initializeApp } from 'firebase-admin/app';
import { FieldValue, GeoPoint, getFirestore, type Query } from 'firebase-admin/firestore';
import { Pipelines } from '@google-cloud/firestore';
import { geohash } from '../app/src/domain/listing';
import { metersBetween } from '../app/src/domain/roads';
import { searchSales } from '../app/src/domain/search';
import type { EventBundle, Sale } from '../app/src/domain/types';
import { eventRecord, listedSaleRecord } from '../app/src/live/sales';

const emulator = process.env.FIRESTORE_EMULATOR_HOST;
const projectId = emulator ? 'demo-sales' : process.env.SALES_PROJECT;
if (!projectId) throw new Error('Set SALES_PROJECT to the project to use.');
const db = getFirestore(initializeApp({ projectId }), process.env.SALES_DATABASE || '(default)');
const bundle = JSON.parse(readFileSync(new URL('../app/src/data/belgium-wi/event.json', import.meta.url), 'utf8')) as EventBundle;
const FILL_EVENT = 'made-up-sales';

/** The same record the app's tests use, in the form the server library writes. */
function record(sale: Sale) {
  const { location, ...rest } = listedSaleRecord(sale) as ReturnType<typeof listedSaleRecord> & { location: ClientGeoPoint };
  const now = FieldValue.serverTimestamp();
  return { ...rest, location: new GeoPoint(location.latitude, location.longitude), createdAt: now, updatedAt: now };
}

async function setup() {
  await db.doc(`events/${bundle.event.id}`).set(eventRecord(bundle));
  const refs = bundle.sales.map((s) => db.doc(`sales/${s.id}`));
  const existing = new Map((await db.getAll(...refs)).map((d) => [d.id, d.data()]));
  const batch = db.batch();
  const unclaimed = bundle.sales.filter((s) => !existing.get(s.id)?.ownerUid);
  for (const sale of unclaimed) batch.set(db.doc(`sales/${sale.id}`), record(sale));
  await batch.commit();
  console.log(`Wrote the event and ${unclaimed.length} sales. Left ${bundle.sales.length - unclaimed.length} claimed ones alone.`);
}

async function fill(count: number) {
  if (!(count > 0 && count <= 20_000)) throw new Error('Say how many, up to 20000.');
  const writer = db.bulkWriter();
  for (let i = 0; i < count; i++) {
    const like = bundle.sales[i % bundle.sales.length]!;
    const at = { lat: 42.5 + Math.random() * 4, lng: -92.5 + Math.random() * 5 };
    const id = `${FILL_EVENT}-${i}`;
    void writer.set(db.doc(`sales/${id}`), record({ ...like, ...at, id, eventId: FILL_EVENT, geohash: geohash(at) }));
  }
  await writer.close();
  console.log(`Added ${count} made-up sales. Remove them with: npm run data -- clean`);
}

async function clean() {
  const mine: Query = db.collection('sales').where('eventId', '==', FILL_EVENT).select();
  const writer = db.bulkWriter();
  const found = await mine.get();
  found.forEach((d) => void writer.delete(d.ref));
  await writer.close();
  console.log(`Deleted ${found.size} made-up sales.`);
}

async function trial() {
  const { field, documentMatches } = Pipelines;
  const run = async (pipeline: Pipelines.Pipeline) => {
    const from = performance.now();
    const snapshot = await pipeline.execute({ explainOptions: { mode: 'analyze', outputFormat: 'text' } });
    return { found: snapshot.results, ms: Math.round(performance.now() - from), stats: snapshot.explainStats?.text ?? '' };
  };
  const sales = () => db.pipeline().collection('sales');
  const ids = new Set(bundle.sales.map((s) => s.id));
  const addresses = new Map(bundle.sales.map((s) => [s.id, s.address]));
  const compare = (label: string, expected: Sale[], result: Awaited<ReturnType<typeof run>>) => {
    const got = new Set(result.found.map((r) => r.id!).filter((id) => ids.has(id)));
    const missed = expected.filter((s) => !got.has(s.id)).map((s) => s.address);
    const extra = [...got].filter((id) => !expected.some((s) => s.id === id)).map((id) => addresses.get(id));
    console.log(`${label.padEnd(20)} app ${String(expected.length).padStart(2)}  Firestore ${String(got.size).padStart(2)}  ${result.ms} ms`);
    if (missed.length) console.log('   missed:', missed.join(', '));
    if (extra.length) console.log('   extra:', extra.join(', '));
  };

  let stats = '';
  for (const words of ['kayak', 'kayaks', 'dresser', 'dressers', 'tools', 'couch', 'bike', 'décor', 'decor', 'lego', 'harley', 'kids clothes', 'furn']) {
    const result = await run(sales().search({ query: documentMatches(words) }));
    // Streets and names are not in the index yet, so compare items only.
    const expected = searchSales(bundle.sales, words).filter((h) => h.items.length > 0).map((h) => h.sale);
    compare(words, expected, result);
    stats ||= result.stats;
  }
  const [lng, lat] = bundle.town.center;
  const near = await run(sales().search({ query: field('location').geoDistance(new GeoPoint(lat, lng)).lessThanOrEqual(1000) }));
  compare('within 1 km', bundle.sales.filter((s) => metersBetween(s, { lng, lat }) <= 1000), near);
  console.log(`\nWhat a text search cost:\n${stats}\n\nWhat the distance search cost:\n${near.stats}`);
}

const [command = '', count] = process.argv.slice(2);
const commands: Record<string, () => Promise<void>> = { setup, trial, clean, fill: () => fill(Number(count)) };
if (!commands[command]) throw new Error('Say one of: setup, trial, fill <count>, clean.');
await commands[command]();
