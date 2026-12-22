import {
  collection, doc, type DocumentData, type Firestore, GeoPoint, onSnapshot, orderBy, query, runTransaction, serverTimestamp,
  Timestamp, where,
} from 'firebase/firestore';
import { type Draft, geohash, type LiveSale, newSaleId, saleAt, splitItems } from '../domain/listing';
import type { EventBundle, Sale } from '../domain/types';

/** Someone else already manages the listing at this address. */
export class AddressTaken extends Error {}

/** Re-read this much before the last change we saw, because server times can arrive slightly out of order. */
const OVERLAP_MS = 60_000;

/** Reads a sale from the database, or null if an older or newer app wrote something this one can't show. */
function toSale(id: string, d: DocumentData): LiveSale | null {
  if (!(d.location instanceof GeoPoint) || !(d.updatedAt instanceof Timestamp)) return null;
  if (typeof d.address !== 'string' || !Array.isArray(d.items) || !Array.isArray(d.days)) return null;
  return {
    id,
    eventId: d.eventId,
    townId: d.townId,
    source: d.source,
    kind: d.kind,
    name: d.name,
    address: d.address,
    area: d.area,
    lat: d.location.latitude,
    lng: d.location.longitude,
    geohash: d.geohash,
    pinAccuracy: d.pinAccuracy,
    items: d.items.map(String),
    days: d.days,
    ownerUid: d.ownerUid,
    status: d.status,
    updatedAt: d.updatedAt.toMillis(),
  };
}

/** Calls back with every sale that changed after `since`, now and as it happens. Returns a function that stops it. */
export function watchSales(
  db: Firestore,
  eventId: string,
  since: number,
  onChange: (changed: LiveSale[]) => void,
  onError: (error: Error) => void = () => {},
): () => void {
  const changed = query(
    collection(db, 'sales'),
    where('eventId', '==', eventId),
    where('updatedAt', '>', Timestamp.fromMillis(Math.max(0, since - OVERLAP_MS))),
    orderBy('updatedAt'),
  );
  return onSnapshot(
    changed,
    (snapshot) => {
      const sales = snapshot
        .docChanges()
        .filter((c) => c.type !== 'removed')
        .map((c) => toSale(c.doc.id, c.doc.data()))
        .filter((s) => s !== null);
      if (sales.length > 0) onChange(sales);
    },
    onError,
  );
}

const itemFields = (items: string[]) => ({ items, itemText: items.join('\n') });

/**
 * Posts a new sale, claims the village's listing at the same address, or saves changes to the seller's own.
 * It is a transaction so it fails straight away without signal instead of looking posted. Returns the sale's id.
 */
export async function postSale(db: Firestore, uid: string, { town, event }: EventBundle, sales: Sale[], draft: Draft): Promise<string> {
  const at = draft.at;
  if (!at) throw new Error('The pin is missing.');
  const address = draft.address.trim().replace(/\s+/g, ' ');
  const id = saleAt(sales, address)?.id ?? newSaleId(event.id, address);
  const ref = doc(db, 'sales', id);
  await runTransaction(db, async (tx) => {
    const found = (await tx.get(ref)).data();
    if (found?.ownerUid && found.ownerUid !== uid) throw new AddressTaken();
    const details = {
      name: draft.name.trim() || null,
      location: new GeoPoint(at.lat, at.lng),
      geohash: geohash(at),
      pinAccuracy: 'address',
      ...itemFields(splitItems(draft.items)),
      days: [...draft.days].sort((a, b) => a.date.localeCompare(b.date)),
      status: 'active',
      ownerUid: uid,
      updatedAt: serverTimestamp(),
    };
    if (found) tx.update(ref, details);
    else {
      tx.set(ref, {
        ...details,
        eventId: event.id,
        townId: town.id,
        source: 'self-listed',
        kind: 'sale',
        address,
        area: town.name,
        createdAt: serverTimestamp(),
      });
    }
  });
  return id;
}

/** Hides the seller's sale from everyone. Posting the same address again brings it back. */
export async function takeDownSale(db: Firestore, uid: string, saleId: string): Promise<void> {
  const ref = doc(db, 'sales', saleId);
  await runTransaction(db, async (tx) => {
    const found = (await tx.get(ref)).data();
    if (found?.ownerUid !== uid) throw new AddressTaken();
    tx.update(ref, { status: 'removed', updatedAt: serverTimestamp() });
  });
}

/** The database record for a sale from a town's published list. Only the setup script writes these. */
export function listedSaleRecord(sale: Sale) {
  const { id: _, lat, lng, items, ownerUid: __, ...rest } = sale;
  return {
    ...rest,
    ...itemFields(items),
    location: new GeoPoint(lat, lng),
    status: 'active',
    ownerUid: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

/** The database record for an event. Phones can post only inside its bounds and dates. */
export function eventRecord({ town, event }: EventBundle) {
  const { id: _, ...rest } = event;
  const [lng, lat] = town.center;
  return {
    ...rest,
    bounds: { south: lat - 0.1, west: lng - 0.12, north: lat + 0.1, east: lng + 0.12 },
    acceptingSales: true,
  };
}
