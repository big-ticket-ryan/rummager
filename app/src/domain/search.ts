import type { Sale } from './types';

/** Words shoppers type for the same thing. Each group matches any of its members. */
const SAME_THING = [
  ['couch', 'sofa', 'loveseat'],
  ['bike', 'bicycle'],
  ['tv', 'television'],
  ['dress', 'gown'],
  ['purse', 'handbag'],
  ['fridge', 'refrigerator', 'freezer'],
  ['record', 'vinyl', '45s'],
  ['antique', 'vintage'],
  ['motorcycle', 'harley', 'kawasaki', 'nighthawk'],
  ['lego', 'minifig'],
  ['plant', 'tulip'],
  ['clothes', 'clothing'],
  ['kid', 'child', 'children'],
];

function words(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** Drops a plural ending, so "dressers" and "dresser" compare equal. */
function stem(word: string): string {
  if (/^\d/.test(word) || word.length < 4 || word.endsWith('ss')) return word;
  if (/(ss|x|ch|sh)es$/.test(word)) return word.slice(0, -2);
  if (word.endsWith('ies') && word.length > 5) return `${word.slice(0, -3)}y`;
  return word.endsWith('s') ? word.slice(0, -1) : word;
}

function alternatives(term: string): string[] {
  const group = SAME_THING.find((g) => g.some((w) => stem(w) === term));
  return group ? group.map(stem) : [term];
}

/** True when every search word starts some word of the text. */
function matches(text: string, terms: string[][]): boolean {
  const found = words(text).map(stem);
  return terms.every((options) => options.some((o) => found.some((w) => w.startsWith(o))));
}

export interface SearchHit {
  sale: Sale;
  /** Items that matched, to show the shopper why the sale is listed. */
  items: string[];
}

/** Finds sales by item, name or address. An empty search returns every sale. */
export function searchSales(sales: Sale[], query: string): SearchHit[] {
  const terms = words(query).map(stem).map(alternatives);
  if (terms.length === 0) return sales.map((sale) => ({ sale, items: [] }));
  const hits: SearchHit[] = [];
  for (const sale of sales) {
    const items = sale.items.filter((item) => matches(item, terms));
    const place = `${sale.name ?? ''} ${sale.address} ${sale.area}`;
    if (items.length > 0) hits.push({ sale, items });
    else if (matches(`${place} ${sale.items.join(' ')}`, terms)) {
      hits.push({ sale, items: sale.items.filter((item) => terms.some((t) => matches(item, [t]))) });
    }
  }
  return hits;
}
