import {
  deleteDoc, doc, type DocumentData, type Firestore, GeoPoint, getDoc, serverTimestamp, setDoc, Timestamp, updateDoc,
} from 'firebase/firestore';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Draft } from '../../src/domain/listing';
import { AddressTaken, postSale, takeDownSale } from '../../src/live/sales';
import { admin, bundle, reset, seller, shopper, watching } from './phones';

const { event, sales } = bundle;
const draft = (over: Partial<Draft> = {}): Draft => ({
  address: '117 1st St',
  at: { lng: -87.83682, lat: 43.49579 },
  name: '',
  items: 'Kayak, Tools',
  days: [{ date: event.mainDate, opens: '08:00', closes: '15:00' }],
  ...over,
});
const refused = (work: Promise<unknown>) => expect(work).rejects.toMatchObject({ code: 'permission-denied' });

beforeEach(reset);

describe('between phones', () => {
  it('shows a new sale, its changes and its removal on a phone with no account', async () => {
    const other = watching(shopper());
    await other.until(() => other.seen.size === 3);
    const { db, uid } = await seller();
    const id = await postSale(db, uid, bundle, sales, draft());
    await other.until(() => other.seen.has(id));
    expect(other.seen.get(id)).toMatchObject({ address: '117 1st St', items: ['Kayak', 'Tools'], ownerUid: uid, status: 'active' });

    await postSale(db, uid, bundle, [other.seen.get(id)!], draft({ items: 'Kayak, Tools, Piano' }));
    await other.until(() => other.seen.get(id)!.items.length === 3);

    await takeDownSale(db, uid, id);
    await other.until(() => other.seen.get(id)!.status === 'removed');
    other.stop();
  });

  it('lets a seller take over their village listing, once', async () => {
    const [mine, yours] = [await seller(), await seller()];
    const listed = sales[0]!;
    const claim = draft({ address: listed.address, at: listed, items: 'Piano' });
    expect(await postSale(mine.db, mine.uid, bundle, sales, claim)).toBe(listed.id);
    const saved = (await getDoc(doc(shopper(), 'sales', listed.id))).data()!;
    expect(saved).toMatchObject({ items: ['Piano'], source: 'village-list', address: listed.address, ownerUid: mine.uid });
    await expect(postSale(yours.db, yours.uid, bundle, sales, claim)).rejects.toBeInstanceOf(AddressTaken);
  });

  it('keeps one listing when two sellers post the same address', async () => {
    const [a, b] = [await seller(), await seller()];
    const results = await Promise.allSettled([
      postSale(a.db, a.uid, bundle, sales, draft()),
      postSale(b.db, b.uid, bundle, sales, draft({ address: '117 1st Street' })),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
  });

  it('downloads only what changed since last time', async () => {
    const { db, uid } = await seller();
    await updateDoc(doc(admin, 'sales', sales[1]!.id), { updatedAt: Timestamp.fromMillis(Date.now() - 3_600_000) });
    const id = await postSale(db, uid, bundle, sales, draft());
    const later = watching(shopper(), Date.now());
    await later.until(() => later.seen.has(id));
    expect(later.seen.has(sales[1]!.id)).toBe(false);
    later.stop();
  });
});

describe('what the rules refuse', () => {
  const record = (uid: string, over: DocumentData = {}): DocumentData => ({
    eventId: event.id, townId: event.townId, source: 'self-listed', kind: 'sale', name: null, address: '1 Test St', area: 'Belgium',
    location: new GeoPoint(43.4992, -87.8445), geohash: 'dp9x3sdvn', pinAccuracy: 'address', items: ['A', 'B'], itemText: 'A\nB',
    days: [], status: 'active', ownerUid: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over,
  });
  const id = `${event.id}-1-test-st`;
  const post = (db: Firestore, uid: string, over: DocumentData = {}, at = id) => setDoc(doc(db, 'sales', at), record(uid, over));

  it('accepts a valid record, so the refusals below mean something', async () => {
    const { db, uid } = await seller();
    await post(db, uid);
    await post(db, uid, { days: [{ date: event.startDate, opens: null, closes: null }] }, `${event.id}-2-test-st`);
  });

  it('refuses posting without signing in, or as someone else', async () => {
    const { db } = await seller();
    await refused(post(shopper(), 'nobody'));
    await refused(post(db, 'someone-else'));
  });

  it('refuses changing, taking or deleting a sale that belongs to someone else', async () => {
    const [mine, yours] = [await seller(), await seller()];
    await post(mine.db, mine.uid);
    const theirs = doc(yours.db, 'sales', id);
    await refused(updateDoc(theirs, { name: 'Mine now', updatedAt: serverTimestamp() }));
    await refused(updateDoc(theirs, { ownerUid: yours.uid, updatedAt: serverTimestamp() }));
    await refused(deleteDoc(theirs));
    await refused(deleteDoc(doc(mine.db, 'sales', id)));
  });

  it.each<[string, DocumentData]>([
    ['a pin outside the town', { location: new GeoPoint(43.9, -87.8445) }],
    ['a made-up event', { eventId: 'nowhere-2026' }],
    ['posing as the village list', { source: 'village-list' }],
    ['search words shoppers never see', { itemText: 'A\nB\nkayak' }],
    ['no items', { items: [], itemText: '' }],
    ['items that are not text', { items: [{ a: 1 }], itemText: 'A' }],
    ['too much text', { items: ['x'.repeat(2501)], itemText: 'x'.repeat(2501) }],
    ['an empty name', { name: '' }],
    ['a long name', { name: 'x'.repeat(61) }],
    ['an extra field', { featured: true }],
    ['a false time', { updatedAt: Timestamp.fromMillis(0) }],
    ['a day outside the event', { days: [{ date: '2026-07-01', opens: null, closes: null }] }],
    ['closing before opening', { days: [{ date: event.mainDate, opens: '15:00', closes: '08:00' }] }],
    ['a time that is not a time', { days: [{ date: event.mainDate, opens: 'early', closes: null }] }],
    ['a day that is not a day', { days: ['Saturday'] }],
  ])('refuses %s', async (_, over) => {
    const { db, uid } = await seller();
    const at = over.eventId ? `${over.eventId}-1-test-st` : id;
    await refused(post(db, uid, over, at));
  });

  it('refuses an id that does not belong to the event', async () => {
    const { db, uid } = await seller();
    await refused(post(db, uid, {}, 'something-else'));
  });

  it('refuses rewriting the address, and phones writing events', async () => {
    const { db, uid } = await seller();
    await post(db, uid);
    await refused(updateDoc(doc(db, 'sales', id), { address: '2 Test St', updatedAt: serverTimestamp() }));
    await refused(updateDoc(doc(db, 'events', event.id), { acceptingSales: false }));
  });

  it('stops new sales when an event is closed, but still lets sellers take theirs down', async () => {
    const { db, uid } = await seller();
    await post(db, uid);
    await updateDoc(doc(admin, 'events', event.id), { acceptingSales: false });
    await refused(post(db, uid, {}, `${event.id}-2-test-st`));
    await refused(updateDoc(doc(db, 'sales', id), { name: 'New name', updatedAt: serverTimestamp() }));
    await takeDownSale(db, uid, id);
  });
});
