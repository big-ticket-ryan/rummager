import { Camera, type CameraRef, GeoJSONSource, Images, Layer, Map } from '@maplibre/maplibre-react-native';
import { Asset } from 'expo-asset';
import type { FeatureCollection } from 'geojson';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { mapReach } from '../data';
import townData from '../data/belgium-wi/map.json';
import regionData from '../data/belgium-wi/region.json';
import { LABEL_FONT, pinData, pinImages, pinLayer, routeData, routeLayers, townStyle, type TownMapProps } from './style';

const PADDING = { top: 36, right: 36, bottom: 36, left: 36 };

/** The phone version of the map. TownMap.web.tsx draws the same layers in a browser. */
export function TownMap({ pins, route, selectedId, onSelect, frame, here }: TownMapProps) {
  const camera = useRef<CameraRef>(null);
  const [fontFile, setFontFile] = useState<string | null>(null);
  useEffect(() => {
    // The phone map reads its label font from a file, so street names work offline too.
    Asset.fromModule(require('@expo-google-fonts/barlow/600SemiBold/Barlow_600SemiBold.ttf'))
      .downloadAsync()
      .then((asset) => setFontFile(asset.localUri ?? asset.uri));
  }, []);
  const style = useMemo(
    () => (fontFile ? { ...townStyle(townData as FeatureCollection, regionData as FeatureCollection), 'font-faces': { [LABEL_FONT]: fontFile } } : null),
    [fontFile],
  );
  const firstFrame = useRef(frame);
  useEffect(() => {
    camera.current?.fitBounds(frame, { padding: PADDING, duration: 500 });
  }, [frame]);

  if (!style) return null;
  return (
    <Map
      style={StyleSheet.absoluteFill}
      mapStyle={style}
      touchRotate={false}
      touchPitch={false}
      onPress={() => onSelect(null)}
    >
      <Camera ref={camera} initialViewState={{ bounds: firstFrame.current, padding: PADDING }} minZoom={7.5} maxBounds={mapReach} maxZoom={18.5} />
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
        <Layer {...pinLayer} />
      </GeoJSONSource>
    </Map>
  );
}
