/** The shapes the database will use. The bundled Belgium data already follows them. */
export interface Town {
  id: string;
  name: string;
  state: string;
  timeZone: string;
  /** [lng, lat] */
  center: [number, number];
}

export interface RummageEvent {
  id: string;
  townId: string;
  name: string;
  /** Local calendar dates, YYYY-MM-DD. */
  startDate: string;
  endDate: string;
  /** The day most sales are open, assumed for sales that list no days. */
  mainDate: string;
}

export interface SaleDay {
  date: string;
  /** Local HH:MM, or null when the seller didn't say. */
  opens: string | null;
  closes: string | null;
}

export interface Sale {
  id: string;
  eventId: string | null;
  townId: string;
  source: 'village-list' | 'self-listed';
  kind: 'sale' | 'food';
  name: string | null;
  address: string;
  area: string;
  lat: number;
  lng: number;
  geohash: string;
  /** 'street' means the pin is on the right street but not the exact house. */
  pinAccuracy: 'address' | 'street';
  items: string[];
  /** Only days the seller stated. Empty means none were listed. */
  days: SaleDay[];
  /** The seller who manages this listing in the app. Missing on village-list sales nobody has claimed. */
  ownerUid?: string | null;
}

export interface EventBundle {
  town: Town;
  event: RummageEvent;
  sales: Sale[];
}

export interface LngLat {
  lng: number;
  lat: number;
}
