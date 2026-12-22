/** Every address in a town, by street: { "S Royal Ave": [["300", lng, lat], ...] }. */
export type AddressBook = Record<string, [number: string, lng: number, lat: number][]>;

export interface KnownAddress {
  address: string;
  lng: number;
  lat: number;
}

const SHORT: Record<string, string> = {
  street: 'st', drive: 'dr', avenue: 'ave', lane: 'ln', court: 'ct', circle: 'cir', road: 'rd', boulevard: 'blvd',
  north: 'n', south: 's', east: 'e', west: 'w', co: 'county', highway: 'hwy',
};

const LONG = Object.fromEntries(Object.entries(SHORT).map(([long, short]) => [short, long]));
const begins = (word: string | undefined, typed: string) => !!word && (word.startsWith(typed) || !!LONG[word]?.startsWith(typed));

/** One spelling per address, so "300 South Royal Avenue" and "300 S. Royal Ave" are the same place. */
export function addressKey(address: string): string {
  const words = address
    .toLowerCase()
    .replace(/[.'’]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((w) => SHORT[w] ?? w);
  return words.join(' ').replace(/\bcounty (rd|hwy)\b/, 'county hwy');
}

/** Addresses that match what the seller has typed so far. */
export function suggestAddresses(book: AddressBook, typed: string, limit = 5): KnownAddress[] {
  const [number, ...street] = addressKey(typed).split(' ');
  if (!number || !/^\d/.test(number) || street.length === 0) return [];
  const found: (KnownAddress & { exact: boolean })[] = [];
  for (const [name, houses] of Object.entries(book)) {
    const words = addressKey(name).split(' ');
    // Sellers often leave off the N, S, E or W.
    const from = /^[nsew]$/.test(words[0]!) && !begins(words[0], street[0]!) ? 1 : 0;
    if (!street.every((w, i) => (i < street.length - 1 ? words[from + i] === w : begins(words[from + i], w)))) continue;
    for (const [house, lng, lat] of houses) {
      if (!house.toLowerCase().startsWith(number)) continue;
      found.push({ address: `${house} ${name}`, lng, lat, exact: house.toLowerCase() === number });
    }
  }
  found.sort((a, b) => Number(b.exact) - Number(a.exact) || parseInt(a.address) - parseInt(b.address));
  return found.slice(0, limit).map(({ address, lng, lat }) => ({ address, lng, lat }));
}

/** The known address that is the same place as what was typed, however it was spelled. */
export function findAddress(book: AddressBook, typed: string): KnownAddress | null {
  const key = addressKey(typed);
  return suggestAddresses(book, typed, 50).find((a) => addressKey(a.address) === key) ?? null;
}
