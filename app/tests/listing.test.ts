import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type AddressBook, addressKey, findAddress, suggestAddresses } from '../src/domain/addresses';
import { checkDraft, type Draft, geohash, type LiveSale, mergeSales, newSaleId, saleAt, splitItems } from '../src/domain/listing';
import type { EventBundle } from '../src/domain/types';

const load = (f: string) => JSON.parse(readFileSync(new URL(`../src/data/belgium-wi/${f}`, import.meta.url), 'utf8'));
const { event, sales } = load('event.json') as EventBundle;
const book = load('addresses.json') as AddressBook;

describe('addresses', () => {
  it('treats different spellings as one place', () => {
    expect(addressKey('300 South Royal Avenue')).toBe(addressKey('300 S. Royal Ave'));
    expect(addressKey('825 Co Rd D')).toBe(addressKey('825 County Highway D'));
  });
  it('suggests addresses while the seller types', () => {
    const first = (t: string) => suggestAddresses(book, t)[0]?.address;
    expect(first('300 s roy')).toBe('300 S Royal Ave');
    expect(first('300 sou')).toMatch(/^300 S/);
    expect(first('300 royal')).toMatch(/^300 [NS] Royal Ave$/);
    expect(first('120 east l')).toBe('120 East Ln');
    expect(suggestAddresses(book, '300')).toEqual([]);
    expect(suggestAddresses(book, 'royal')).toEqual([]);
  });
  it('recognizes a full address however it is typed, and nothing else', () => {
    expect(findAddress(book, '300 south royal avenue')?.address).toBe('300 S Royal Ave');
    expect(findAddress(book, '99999 S Royal Ave')).toBeNull();
    expect(findAddress(book, '300 s roy')).toBeNull();
  });
});

describe('posting a sale', () => {
  const good: Draft = {
    address: '117 1st St', at: { lng: -87.83682, lat: 43.49579 }, name: '', items: 'Kayak, tools',
    days: [{ date: '2026-05-09', opens: '08:00', closes: '15:00' }],
  };
  it('splits items, keeping commas in parentheses and dropping repeats', () => {
    expect(splitItems('kids clothes (2T, 3T), Tools\n\ntools,  oak   table ')).toEqual(['Kids clothes (2T, 3T)', 'Tools', 'Oak table']);
  });
  it('says what is missing', () => {
    expect(checkDraft(good, event)).toEqual({});
    const empty = checkDraft({ address: 'Main St', at: null, name: '', items: ' , ', days: [] }, event);
    expect(Object.keys(empty).sort()).toEqual(['address', 'days', 'items', 'pin']);
    expect(checkDraft({ ...good, days: [{ date: '2026-05-09', opens: '15:00', closes: '08:00' }] }, event).days).toMatch(/after/);
    expect(checkDraft({ ...good, days: [{ date: '2026-06-09', opens: null, closes: null }] }, event).days).toMatch(/during/);
  });
  it('finds the village listing at the same address, and gives new addresses one id', () => {
    expect(saleAt(sales, '300 South Royal Avenue')?.name).toBe('Belgium Storage #34');
    expect(saleAt(sales, '5540 Co Hwy LL')?.address).toBe('5540 County Rd LL');
    expect(newSaleId('e', '117 1st Street')).toBe(newSaleId('e', '117 1ST ST.'));
  });
  it('matches the location codes in the shipped data', () => {
    for (const s of sales) expect(geohash(s)).toBe(s.geohash);
  });
});

describe('merging', () => {
  const live = (over: Partial<LiveSale>): LiveSale => ({ ...sales[0]!, status: 'active', updatedAt: 1, ...over });
  it('adds new sales, replaces claimed ones in place, and hides removed ones', () => {
    const merged = mergeSales(sales, {
      new: live({ id: 'new' }),
      gone: live({ id: 'gone', status: 'removed' }),
      [sales[0]!.id]: live({ items: ['Piano'] }),
      [sales[1]!.id]: live({ id: sales[1]!.id, status: 'removed' }),
    });
    expect(merged).toHaveLength(64);
    expect(merged[0]!.items).toEqual(['Piano']);
    expect(merged.some((s) => s.id === 'new')).toBe(true);
    expect(merged.some((s) => s.id === 'gone' || s.id === sales[1]!.id)).toBe(false);
  });
});
