import type { StyleSpecification } from 'maplibre-gl';
import * as maplibre from 'maplibre-gl/dist/maplibre-gl-csp';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { FeatureCollection } from 'geojson';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import townData from '../data/belgium-wi/map.json';
import regionData from '../data/belgium-wi/region.json';
import type { LngLat } from '../domain/types';
import { CenterPin } from './CenterPin';
import { townStyle } from './style';

interface Props {
  start: LngLat;
  zoom: number;
  onMove: (center: LngLat) => void;
}

/** A map that slides under a fixed pin. TownMap.web.tsx has already set up the map worker. */
export function PinPicker({ start, zoom, onMove }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const first = useRef({ start, zoom });
  const moved = useRef(onMove);
  useEffect(() => {
    moved.current = onMove;
  }, [onMove]);
  useEffect(() => {
    const m = new maplibre.Map({
      container: box.current!,
      style: townStyle(townData as FeatureCollection, regionData as FeatureCollection) as unknown as StyleSpecification,
      center: [first.current.start.lng, first.current.start.lat],
      zoom: first.current.zoom,
      minZoom: 11,
      maxZoom: 19,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
    });
    m.touchZoomRotate.disableRotation();
    m.on('moveend', (e) => {
      const { lng, lat } = m.getCenter();
      if (e.originalEvent) moved.current({ lng, lat });
    });
    return () => m.remove();
  }, []);
  return (
    <>
      <View style={StyleSheet.absoluteFill}>
        <div ref={box} style={{ width: '100%', height: '100%' }} />
      </View>
      <CenterPin />
    </>
  );
}
