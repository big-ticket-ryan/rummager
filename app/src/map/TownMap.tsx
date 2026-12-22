import { Camera, type CameraRef, GeoJSONSource, Images, Layer, Map } from '@maplibre/maplibre-react-native';
import type { FeatureCollection } from 'geojson';
import { useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';
import townData from '../data/belgium-wi/map.json';
import { pinData, pinDotLayer, pinImages, pinLayer, routeData, routeLayers, townStyle, type TownMapProps } from './style';

// Label glyphs ship inside the app (plugins/withMapGlyphs.js), so street names need no signal.
const STYLE = { ...townStyle(townData as FeatureCollection), glyphs: 'asset://glyphs/{fontstack}/{range}.pbf' };
const PADDING = { top: 36, right: 36, bottom: 36, left: 36 };

/** The phone version of the map. TownMap.web.tsx draws the same layers in a browser. */
export function TownMap({ pins, route, selectedId, onSelect, frame, here }: TownMapProps) {
  const camera = useRef<CameraRef>(null);
  const frameKey = frame.join();
  const firstFrame = useRef(frame);
  useEffect(() => {
    camera.current?.fitBounds(frameKey.split(',').map(Number) as TownMapProps['frame'], { padding: PADDING, duration: 500 });
  }, [frameKey]);

  return (
    <Map
      style={StyleSheet.absoluteFill}
      mapStyle={STYLE}
      logo={false}
      touchRotate={false}
      touchPitch={false}
      onPress={() => onSelect(null)}
    >
      <Camera ref={camera} initialViewState={{ bounds: firstFrame.current, padding: PADDING }} minZoom={10.5} maxZoom={18.5} />
      <Images images={pinImages} />
      <GeoJSONSource id="route" data={routeData(route)}>
        {routeLayers.map((layer) => (
          <Layer key={layer.id} {...layer} />
        ))}
      </GeoJSONSource>
      <GeoJSONSource
        id="here"
        data={{
          type: 'FeatureCollection',
          features: here
            ? [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [here.lng, here.lat] } }]
            : [],
        }}
      >
        <Layer
          id="here"
          type="circle"
          paint={{ 'circle-radius': 8, 'circle-color': '#1F6FB2', 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 3 }}
        />
      </GeoJSONSource>
      <GeoJSONSource
        id="pins"
        data={pinData(pins, selectedId)}
        onPress={(event) => {
          event.stopPropagation();
          const id = event.nativeEvent.features[0]?.properties?.id;
          if (id) onSelect(String(id));
        }}
      >
        <Layer {...pinDotLayer} />
        <Layer {...pinLayer} />
      </GeoJSONSource>
    </Map>
  );
}
