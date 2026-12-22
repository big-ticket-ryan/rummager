import type {
  ExpressionSpecification,
  FilterSpecification,
  LineLayerSpecification,
  StyleSpecification,
  SymbolLayerSpecification,
} from '@maplibre/maplibre-gl-style-spec';
import type { FeatureCollection } from 'geojson';

/** The town map: our own colors over map data that ships with the app, so it needs no signal. */

const kind = (name: string): ExpressionSpecification => ['==', ['get', 'kind'], name];
const road = (...names: string[]): FilterSpecification => [
  'all',
  kind('road'),
  ['in', ['get', 'road'], ['literal', names]],
];
const wide = (z12: number, z16: number, z19: number): LineLayerSpecification['paint'] => ({
  'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 11, z12, 16, z16, 19, z19],
});

const regionWide = (z8: number, z12: number): LineLayerSpecification['paint'] => ({
  'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 8, z8, 12, z12, 16, z12 * 4],
});

export const LABEL_FONT = 'Barlow-SemiBold';

/** `region` is the main roads and places around the town, for shoppers who aren't there yet. */
export function townStyle(town: FeatureCollection, region: FeatureCollection): StyleSpecification {
  const round = { 'line-cap': 'round', 'line-join': 'round' } as const;
  return {
    version: 8,
    sources: { town: { type: 'geojson', data: town, tolerance: 0.2 }, region: { type: 'geojson', data: region } },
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
        paint: { 'line-color': '#CDCBBB', ...wide(1.6, 11, 40) },
      },
      {
        id: 'main-edge',
        type: 'line',
        source: 'town',
        filter: road('main', 'highway'),
        layout: round,
        paint: { 'line-color': '#C2AE74', ...wide(3, 15, 54) },
      },
      {
        id: 'street',
        type: 'line',
        source: 'town',
        filter: road('street'),
        layout: round,
        paint: { 'line-color': '#FFFFFF', ...wide(0.9, 9, 37) },
      },
      {
        id: 'main',
        type: 'line',
        source: 'town',
        filter: road('main'),
        layout: round,
        paint: { 'line-color': '#FFF0BF', ...wide(1.8, 12.5, 50) },
      },
      {
        id: 'highway',
        type: 'line',
        source: 'town',
        filter: road('highway'),
        layout: round,
        paint: { 'line-color': '#F4CF72', ...wide(1.8, 12.5, 50) },
      },
      {
        id: 'rail',
        type: 'line',
        source: 'town',
        filter: kind('rail'),
        paint: { 'line-color': '#8D8F88', 'line-width': 1.2, 'line-dasharray': [4, 3] },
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
