import type { AddLayerObject, GeoJSONSource, Map as WebMap, StyleSpecification } from 'maplibre-gl';
import * as maplibre from 'maplibre-gl/dist/maplibre-gl-csp';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Asset } from 'expo-asset';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { FeatureCollection } from 'geojson';
import townData from '../data/belgium-wi/map.json';
import regionData from '../data/belgium-wi/region.json';
import { pinData, pinDotLayer, pinImages, pinLayer, routeData, routeLayers, townStyle, type TownMapProps } from './style';

// Copied into public/ by tools/copy-map-worker.mjs. Relative, so the app can be hosted in a subfolder.
maplibre.setWorkerUrl(new URL('maplibre-gl-csp-worker.js', document.baseURI).href);

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function TownMap({ pins, route, selectedId, onSelect, frame, here }: TownMapProps) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<WebMap | null>(null);
  const select = useRef(onSelect);
  useEffect(() => {
    select.current = onSelect;
  }, [onSelect]);
  const firstFrame = useRef(frame);

  useEffect(() => {
    const m = new maplibre.Map({
      container: box.current!,
      // The phone and browser map libraries ship slightly different typings of the same style format.
      style: townStyle(townData as FeatureCollection, regionData as FeatureCollection) as unknown as StyleSpecification,
      bounds: firstFrame.current,
      fitBoundsOptions: { padding: 28 },
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
      maxZoom: 18.5,
      minZoom: 5,
    });
    m.touchZoomRotate.disableRotation();
    m.addControl(new maplibre.AttributionControl({ compact: true }), 'bottom-left');
    let live = true;
    // Show the map credits long enough to read, then fold them into the (i) button so they don't cover the map.
    const fold = setTimeout(() => {
      const credits = box.current?.querySelector('.maplibregl-ctrl-attrib');
      credits?.classList.remove('maplibregl-compact-show');
      credits?.removeAttribute('open');
    }, 5000);
    // Not 'load', which waits for the street service: sales must show even when the signal is poor.
    m.on('style.load', async () => {
      await Promise.all(
        Object.entries(pinImages).map(async ([name, source]) => {
          const image = new Image();
          image.src = Asset.fromModule(source).uri;
          await image.decode();
          if (live) m.addImage(name, image);
        }),
      );
      if (!live) return;
      m.addSource('route', { type: 'geojson', data: routeData(null) });
      m.addSource('here', { type: 'geojson', data: routeData(null) });
      m.addSource('pins', { type: 'geojson', data: routeData(null) });
      for (const layer of routeLayers) m.addLayer({ ...layer, source: 'route' } as unknown as AddLayerObject);
      m.addLayer({
        id: 'here',
        type: 'circle',
        source: 'here',
        paint: { 'circle-radius': 8, 'circle-color': '#1F6FB2', 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 3 },
      });
      m.addLayer({ ...pinDotLayer, source: 'pins' } as unknown as AddLayerObject);
      m.addLayer({ ...pinLayer, source: 'pins' } as unknown as AddLayerObject);
      setMap(m);
    });
    m.on('click', (e) => {
      // Fingers are wide: take the closest pin within 18 px of the tap.
      const { x, y } = e.point;
      const near = m.getLayer('pins')
        ? m.queryRenderedFeatures([[x - 18, y - 18], [x + 18, y + 18]], { layers: ['pins'] })
        : [];
      const away = (f: (typeof near)[number]) => {
        const p = m.project((f.geometry as GeoJSON.Point).coordinates as [number, number]);
        return Math.hypot(p.x - x, p.y - y);
      };
      const hit = near.sort((a, b) => away(a) - away(b))[0];
      select.current(hit ? String(hit.properties.id) : null);
    });
    return () => {
      live = false;
      clearTimeout(fold);
      m.remove();
    };
  }, []);

  useEffect(() => {
    map?.getSource<GeoJSONSource>('pins')?.setData(pinData(pins, selectedId));
  }, [map, pins, selectedId]);

  useEffect(() => {
    map?.getSource<GeoJSONSource>('route')?.setData(routeData(route));
  }, [map, route]);

  useEffect(() => {
    map?.getSource<GeoJSONSource>('here')?.setData({
      type: 'FeatureCollection',
      features: here
        ? [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [here.lng, here.lat] } }]
        : [],
    });
  }, [map, here]);

  useEffect(() => {
    map?.fitBounds(frame, {
      padding: 36,
      maxZoom: 16,
      duration: still() ? 0 : 500,
    });
  }, [map, frame]);

  return (
    <View style={StyleSheet.absoluteFill}>
      <div ref={box} style={{ width: '100%', height: '100%' }} />
    </View>
  );
}
