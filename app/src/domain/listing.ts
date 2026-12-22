import { addressKey } from './addresses';
import type { LngLat, RummageEvent, Sale, SaleDay } from './types';

export const LIMITS = { name: 60, address: 80, items: 60, itemText: 2500 };

/** What a seller fills in. */
export interface Draft {
  address: string;
  /** Null until the address is recognized or the seller places the pin. */
  at: LngLat | null;
  name: string;
  /** One big box: items separated by commas or new lines. */
  items: string;
  days: SaleDay[];
}

/** A sale as the database last described it. */
export interface LiveSale extends Sale {
  status: 'active' | 'removed';
  /** Server time in milliseconds. */
  updatedAt: number;
}

/** Splits what a seller typed into items, leaving commas inside parentheses alone. */
export function splitItems(text: string): string[] {
  const seen = new Set<string>();
  return text
    .split(/\n|,(?![^(\n]*\))/)
    .map((item) => item.replace(/\s+/g, ' ').trim())
    .filter((item) => item !== '' && !seen.has(item.toLowerCase()) && seen.add(item.toLowerCase()))
    .map((item) => item[0]!.toUpperCase() + item.slice(1));
}

export function geohash({ lng, lat }: LngLat, length = 9): string {
  const alphabet = '0123456789bcdefghjkmnpqrstuvwxyz';
  const lo = [-180, -90];
  const hi = [180, 90];
  let out = '';
  for (let bit = 0, value = 0; out.length < length; bit++) {
    const axis = bit % 2;
    const mid = (lo[axis]! + hi[axis]!) / 2;
    const above = (axis === 0 ? lng : lat) >= mid;
    (above ? lo : hi)[axis] = mid;
    value = value * 2 + Number(above);
    if (bit % 5 === 4) {
      out += alphabet[value];
      value = 0;
    }
  }
  return out;
}

/** The sale already listed at this address, if there is one. */
export function saleAt(sales: Sale[], address: string): Sale | null {
  const key = addressKey(address);
  return sales.find((s) => addressKey(s.address) === key) ?? null;
}

/** Built from the event and address, so two people can't list the same address twice. */
export function newSaleId(eventId: string, address: string): string {
  return `${eventId}-${addressKey(address).replace(/ /g, '-')}`;
}

export type Problems = Partial<Record<'address' | 'pin' | 'name' | 'items' | 'days', string>>;

export function checkDraft(draft: Draft, event: RummageEvent): Problems {
  const problems: Problems = {};
  const items = splitItems(draft.items);
  const address = draft.address.trim();
  if (!/^\d+\S*\s+\S/.test(address)) problems.address = 'Enter a house number and street, like 300 S Royal Ave.';
  else if (address.length > LIMITS.address) problems.address = `Keep the address under ${LIMITS.address} letters.`;
  if (!draft.at) problems.pin = "We don't know this address. Place the pin on the map so shoppers can find you.";
  if (draft.name.trim().length > LIMITS.name) problems.name = `Keep the name under ${LIMITS.name} letters.`;
  if (items.length === 0) problems.items = 'List at least one thing you have for sale.';
  else if (items.length > LIMITS.items) problems.items = `That's ${items.length} items. Keep it to ${LIMITS.items}.`;
  else if (items.join('\n').length > LIMITS.itemText) problems.items = 'That list is too long. Try shortening it.';
  if (draft.days.length === 0) problems.days = 'Pick at least one day.';
  else if (draft.days.some((d) => d.date < event.startDate || d.date > event.endDate)) problems.days = 'Pick days during the event.';
  else if (draft.days.some((d) => d.opens && d.closes && d.opens >= d.closes)) problems.days = 'Closing time has to be after opening time.';
  return problems;
}

export function draftFrom(sale: Sale): Draft {
  return {
    address: sale.address,
    at: { lng: sale.lng, lat: sale.lat },
    name: sale.name ?? '',
    items: sale.items.join('\n'),
    days: sale.days,
  };
}

/** Lays what sellers posted over the list that ships with the app. */
export function mergeSales(listed: Sale[], live: Record<string, LiveSale>): Sale[] {
  const known = new Set(listed.map((s) => s.id));
  const added = Object.values(live).filter((s) => !known.has(s.id));
  return [...listed.map((s) => live[s.id] ?? s), ...added].filter((s) => !('status' in s) || s.status === 'active');
}
