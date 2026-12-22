import type { StyleSpecification } from '@maplibre/maplibre-gl-style-spec';
import type { FeatureCollection } from 'geojson';
import townData from '../data/belgium-wi/map.json';
import regionData from '../data/belgium-wi/region.json';
import { townStyle } from './style';

/** The style for the phone maps. Label glyphs ship inside the app (plugins/withMapGlyphs.js), so names need no signal. */
export const PHONE_STYLE: StyleSpecification = {
  ...townStyle(townData as FeatureCollection, regionData as FeatureCollection),
  glyphs: 'asset://glyphs/{fontstack}/{range}.pbf',
};
