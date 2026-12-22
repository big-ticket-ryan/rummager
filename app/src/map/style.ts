import type {
  CircleLayerSpecification,
  ExpressionSpecification,
  FilterSpecification,
  LineLayerSpecification,
  StyleSpecification,
  SymbolLayerSpecification,
} from '@maplibre/maplibre-gl-style-spec';
import type { FeatureCollection } from 'geojson';
import { townReach } from '../data';

/**
 * The map: our own colors over two kinds of data. The town and the main roads around it ship with the app, so they
 * need no signal. Streets everywhere else come from a street map service when there is one.
 */

/**
 * Free, with no key and no view limit, but no promise that it stays up. The app must keep working without it.
 * Any service with OpenMapTiles layers can take its place, including our own copy.
 */
const STREETS_URL = 'https://tiles.openfreemap.org/planet';
/** The hosted preview runs in a frame that can't reach other sites. */
const online = process.env.EXPO_PUBLIC_PREVIEW !== '1';

const kind = (name: string): ExpressionSpecification => ['==', ['get', 'kind'], name];
const road = (...names: string[]): FilterSpecification => [
  'all',
  kind('road'),
  ['in', ['get', 'road'], ['literal', names]],
];
const wide = (z6: number, z12: number, z16: number, z19: number): LineLayerSpecification['paint'] => ({
  'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 6, z6, 12, z12, 16, z16, 19, z19],
});
/** Shared by the town's streets and the service's, so the join between them doesn't show. */
const WIDTH = {
  streetEdge: wide(0.4, 2.4, 11, 40),
  street: wide(0.2, 1.2, 9, 37),
  mainEdge: wide(1, 3.6, 15, 54),
  main: wide(0.6, 2.2, 12.5, 50),
  highway: wide(1.2, 3, 12.5, 50),
};

const regionWide = (z8: number, z12: number): LineLayerSpecification['paint'] => ({
  'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 8, z8, 12, z12, 16, z12 * 4],
  // These lines are simplified, so up close they'd run beside the real road.
  'line-opacity': ['interpolate', ['linear'], ['zoom'], 13, 1, 14, 0],
});

export const MAP_CREDIT = '© OpenStreetMap contributors, Overture Maps';
export const LABEL_FONT = 'Barlow-SemiBold';

const inClass = (...names: string[]): FilterSpecification => ['in', ['get', 'class'], ['literal', names]];
const STREET_CLASSES = ['minor', 'service', 'track'];
const MAIN_CLASSES = ['tertiary', 'primary', 'secondary', 'trunk'];

/** Streets from the service, drawn to match the town's own. */
function streetLayers(): StyleSpecification['layers'] {
  const round = { 'line-cap': 'round', 'line-join': 'round' } as const;
  const from = (layer: string) => ({ source: 'streets', 'source-layer': layer }) as const;
  const label = { 'text-color': '#4C5570', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.6 };
  return [
    { id: 'near-wood', type: 'fill', ...from('landcover'), filter: inClass('wood'), paint: { 'fill-color': '#CFE0B8' } },
    { id: 'near-park', type: 'fill', ...from('park'), minzoom: 9, paint: { 'fill-color': '#BFDDA0', 'fill-opacity': 0.6 } },
    { id: 'near-water', type: 'fill', ...from('water'), paint: { 'fill-color': '#9CCBE6' } },
    { id: 'near-stream', type: 'line', ...from('waterway'), minzoom: 11, paint: { 'line-color': '#9CCBE6', 'line-width': 1.5 } },
    { id: 'near-building', type: 'fill', ...from('building'), minzoom: 14.5, paint: { 'fill-color': '#DDD9C9' } },
    {
      id: 'near-street-edge',
      type: 'line',
      ...from('transportation'),
      filter: inClass(...STREET_CLASSES),
      minzoom: 13,
      layout: round,
      paint: { 'line-color': '#CDCBBB', ...WIDTH.streetEdge },
    },
    {
      id: 'near-main-edge',
      type: 'line',
      ...from('transportation'),
      filter: inClass(...MAIN_CLASSES, 'motorway'),
      minzoom: 11,
      layout: round,
      paint: { 'line-color': '#C2AE74', ...WIDTH.mainEdge },
    },
    {
      id: 'near-street',
      type: 'line',
      ...from('transportation'),
      filter: inClass(...STREET_CLASSES),
      layout: round,
      paint: { 'line-color': '#FFFFFF', ...WIDTH.street },
    },
    {
      id: 'near-main',
      type: 'line',
      ...from('transportation'),
      filter: inClass(...MAIN_CLASSES),
      layout: round,
      paint: { 'line-color': '#FFF0BF', ...WIDTH.main },
    },
    {
      id: 'near-highway',
      type: 'line',
      ...from('transportation'),
      filter: inClass('motorway'),
      layout: round,
      paint: { 'line-color': '#F4CF72', ...WIDTH.highway },
    },
    {
      id: 'near-road-name',
      type: 'symbol',
      ...from('transportation_name'),
      filter: inClass(...STREET_CLASSES, ...MAIN_CLASSES, 'motorway'),
      minzoom: 12.5,
      layout: {
        'symbol-placement': 'line',
        'symbol-spacing': 260,
        'text-field': ['coalesce', ['get', 'name'], ['get', 'ref'], ''],
        'text-font': [LABEL_FONT],
        'text-size': ['interpolate', ['linear'], ['zoom'], 13.5, 11, 17, 14],
      },
      paint: label,
    },
  ];
}

/** Drawn over the town, so a name near its edge isn't cut off. */
const nearPlaces: SymbolLayerSpecification = {
  id: 'near-place',
  type: 'symbol',
  source: 'streets',
  'source-layer': 'place',
  filter: inClass('city', 'town', 'village', 'hamlet', 'suburb'),
  layout: {
    'symbol-sort-key': ['coalesce', ['get', 'rank'], 99],
    'text-field': ['coalesce', ['get', 'name'], ''],
    'text-font': [LABEL_FONT],
    'text-size': ['match', ['get', 'class'], 'city', 17, 14],
  },
  paint: { 'text-color': '#4C5570', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.6 },
};

/** `region` is the main roads and places around the town, for shoppers who aren't there yet. */
export function townStyle(town: FeatureCollection, region: FeatureCollection): StyleSpecification {
  const round = { 'line-cap': 'round', 'line-join': 'round' } as const;
  const [west, south, east, north] = townReach;
  const box = [[west, south], [east, south], [east, north], [west, north], [west, south]];
  return {
    version: 8,
    sources: {
      town: { type: 'geojson', data: town, tolerance: 0.2, attribution: MAP_CREDIT },
      region: { type: 'geojson', data: region },
      'town-land': {
        type: 'geojson',
        data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [box] } },
      },
      ...(online && { streets: { type: 'vector', url: STREETS_URL } as const }),
    },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': '#EAF0DC' } },
      { id: 'region-water', type: 'fill', source: 'region', filter: kind('water'), paint: { 'fill-color': '#9CCBE6' } },
      {
        id: 'region-minor',
        type: 'line',
        source: 'region',
        filter: road('minor'),
        layout: round,
        paint: { 'line-color': '#FFFFFF', ...regionWide(0.8, 1.8) },
      },
      {
        id: 'region-main',
        type: 'line',
        source: 'region',
        filter: road('main'),
        layout: round,
        paint: { 'line-color': '#FBE3A0', ...regionWide(1.2, 2.4) },
      },
      {
        id: 'region-highway',
        type: 'line',
        source: 'region',
        filter: road('highway'),
        layout: round,
        paint: { 'line-color': '#F4CF72', ...regionWide(1.8, 3.5) },
      },
      ...(online ? streetLayers() : []),
      // The app's own town data takes over here, so its streets aren't drawn twice.
      { id: 'town-land', type: 'fill', source: 'town-land', paint: { 'fill-color': '#EAF0DC' } },
      { id: 'town', type: 'fill', source: 'town', filter: kind('town'), paint: { 'fill-color': '#F4F3EA' } },
      { id: 'wood', type: 'fill', source: 'town', filter: kind('wood'), paint: { 'fill-color': '#CFE0B8' } },
      { id: 'park', type: 'fill', source: 'town', filter: kind('park'), paint: { 'fill-color': '#BFDDA0' } },
      { id: 'water', type: 'fill', source: 'town', filter: kind('water'), paint: { 'fill-color': '#9CCBE6' } },
      {
        id: 'stream',
        type: 'line',
        source: 'town',
        filter: kind('stream'),
        paint: { 'line-color': '#9CCBE6', 'line-width': 1.5 },
      },
      {
        id: 'building',
        type: 'fill',
        source: 'town',
        filter: kind('building'),
        minzoom: 14.5,
        paint: { 'fill-color': '#DDD9C9' },
      },
      {
        id: 'street-edge',
        type: 'line',
        source: 'town',
        filter: road('street'),
        minzoom: 13,
        layout: round,
        paint: { 'line-color': '#CDCBBB', ...WIDTH.streetEdge },
      },
      {
        id: 'main-edge',
        type: 'line',
        source: 'town',
        filter: road('main', 'highway'),
        minzoom: 11,
        layout: round,
        paint: { 'line-color': '#C2AE74', ...WIDTH.mainEdge },
      },
      {
        id: 'street',
        type: 'line',
        source: 'town',
        filter: road('street'),
        layout: round,
        paint: { 'line-color': '#FFFFFF', ...WIDTH.street },
      },
      {
        id: 'main',
        type: 'line',
        source: 'town',
        filter: road('main'),
        layout: round,
        paint: { 'line-color': '#FFF0BF', ...WIDTH.main },
      },
      {
        id: 'highway',
        type: 'line',
        source: 'town',
        filter: road('highway'),
        layout: round,
        paint: { 'line-color': '#F4CF72', ...WIDTH.highway },
      },
      {
        id: 'rail',
        type: 'line',
        source: 'town',
        filter: kind('rail'),
        paint: { 'line-color': '#8D8F88', 'line-width': 1.2 },
      },
      {
        id: 'road-name',
        type: 'symbol',
        source: 'town',
        filter: ['all', kind('road'), ['!=', ['get', 'name'], '']],
        minzoom: 13.5,
        layout: {
          'symbol-placement': 'line',
          'symbol-spacing': 260,
          'text-field': ['get', 'name'],
          'text-font': [LABEL_FONT],
          'text-size': ['interpolate', ['linear'], ['zoom'], 13.5, 11, 17, 14],
        },
        paint: { 'text-color': '#4C5570', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.6 },
      },
      ...(online ? [nearPlaces] : []),
      {
        id: 'place',
        type: 'symbol',
        source: 'region',
        filter: kind('place'),
        layout: {
          'symbol-sort-key': ['get', 'rank'],
          'text-field': ['get', 'name'],
          'text-font': [LABEL_FONT],
          'text-size': ['match', ['get', 'size'], 'big', 17, 14],
        },
        paint: { 'text-color': '#4C5570', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.6 },
      },
    ],
  };
}

export type PinIcon = 'todo' | 'must' | 'done' | 'back' | 'food' | 'number';

export interface Pin {
  id: string;
  lng: number;
  lat: number;
  icon: PinIcon;
  /** Stop number, drawn on a 'number' pin. */
  label?: string;
}

export interface TownMapProps {
  pins: Pin[];
  route: [number, number][] | null;
  selectedId: string | null;
  /** Called with a sale's id, or null when the shopper taps the bare map. */
  onSelect: (id: string | null) => void;
  /** [west, south, east, north] to show. The map moves when this changes. */
  frame: [number, number, number, number];
  here: { lng: number; lat: number } | null;
}

/** Later pins draw on top, so must-visits are never hidden by ordinary ones. */
const ORDER: Record<PinIcon, number> = { done: 0, todo: 1, food: 2, back: 3, must: 4, number: 5 };

/** The sticker behind each icon: its color, and its radius in points at full size. */
const STICKER: Record<PinIcon, [string, number]> = {
  todo: ['#F26A1B', 9],
  must: ['#D6156C', 12.5],
  done: ['#3E7D3A', 9],
  back: ['#8A5A00', 10.5],
  food: ['#1F6FB2', 10.5],
  number: ['#D6156C', 12.5],
};

export function pinData(pins: Pin[], selectedId: string | null): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: pins.map((p) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
      properties: {
        id: p.id,
        icon: p.icon,
        label: p.label ?? '',
        order: p.id === selectedId ? 9 : ORDER[p.icon],
        scale: p.id === selectedId ? 1.45 : 1,
        color: STICKER[p.icon][0],
        radius: STICKER[p.icon][1] * (p.id === selectedId ? 1.45 : 1),
      },
    })),
  };
}

export function routeData(route: [number, number][] | null): FeatureCollection {
  const line = route && route.length > 1 ? route : null;
  return {
    type: 'FeatureCollection',
    features: line
      ? [{ type: 'Feature', geometry: { type: 'LineString', coordinates: line }, properties: {} }]
      : [],
  };
}

export const routeLayers: Omit<LineLayerSpecification, 'source'>[] = [
  {
    id: 'route-edge',
    type: 'line',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#FFFFFF', 'line-width': 9 },
  },
  {
    id: 'route',
    type: 'line',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#16244A', 'line-width': 5 },
  },
];

/** Plain dots under the pin art, so sales still show if a phone can't draw the icons. */
export const pinDotLayer: Omit<CircleLayerSpecification, 'source'> = {
  id: 'pin-dots',
  type: 'circle',
  layout: { 'circle-sort-key': ['get', 'order'] },
  paint: {
    'circle-color': ['get', 'color'],
    'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, ['*', 0.62, ['get', 'radius']], 15, ['get', 'radius']],
    'circle-stroke-color': '#FFFFFF',
    'circle-stroke-width': 1,
  },
};

/** Pin art is 96 px and drawn at 32 points when zoomed in. */
const pinSize = (art: number) => art / 96;

export const pinLayer: Omit<SymbolLayerSpecification, 'source'> = {
  id: 'pins',
  type: 'symbol',
  layout: {
    'icon-image': ['get', 'icon'],
    'icon-size': [
      'interpolate',
      ['linear'],
      ['zoom'],
      12,
      ['*', pinSize(20), ['get', 'scale']],
      15,
      ['*', pinSize(32), ['get', 'scale']],
    ],
    'icon-allow-overlap': true,
    'icon-ignore-placement': true,
    'symbol-sort-key': ['get', 'order'],
    'text-field': ['get', 'label'],
    'text-font': [LABEL_FONT],
    'text-size': 14,
    'text-allow-overlap': true,
    'text-ignore-placement': true,
  },
  paint: { 'text-color': '#FFFFFF' },
};

export const pinImages: Record<PinIcon, number> = {
  todo: require('../../assets/pins/todo.png'),
  must: require('../../assets/pins/must.png'),
  done: require('../../assets/pins/done.png'),
  back: require('../../assets/pins/back.png'),
  food: require('../../assets/pins/food.png'),
  number: require('../../assets/pins/number.png'),
};
