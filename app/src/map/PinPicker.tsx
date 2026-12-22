import { Camera, Map } from '@maplibre/maplibre-react-native';
import { Asset } from 'expo-asset';
import type { FeatureCollection } from 'geojson';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet } from 'react-native';
import townData from '../data/belgium-wi/map.json';
import regionData from '../data/belgium-wi/region.json';
import type { LngLat } from '../domain/types';
import { CenterPin } from './CenterPin';
import { LABEL_FONT, townStyle } from './style';

interface Props {
  start: LngLat;
  zoom: number;
  onMove: (center: LngLat) => void;
}

/** A map that slides under a fixed pin. PinPicker.web.tsx is the browser version. */
export function PinPicker({ start, zoom, onMove }: Props) {
  const [fontFile, setFontFile] = useState<string | null>(null);
  useEffect(() => {
    Asset.fromModule(require('@expo-google-fonts/barlow/600SemiBold/Barlow_600SemiBold.ttf'))
      .downloadAsync()
      .then((asset) => setFontFile(asset.localUri ?? asset.uri));
  }, []);
  const style = useMemo(
    () => (fontFile ? { ...townStyle(townData as FeatureCollection, regionData as FeatureCollection), 'font-faces': { [LABEL_FONT]: fontFile } } : null),
    [fontFile],
  );
  if (!style) return null;
  return (
    <>
      <Map
        style={StyleSheet.absoluteFill}
        mapStyle={style}
        touchRotate={false}
        touchPitch={false}
        onRegionDidChange={({ nativeEvent: { center, userInteraction } }) => {
          if (userInteraction) onMove({ lng: center[0], lat: center[1] });
        }}
      >
        <Camera initialViewState={{ center: [start.lng, start.lat], zoom }} minZoom={11} maxZoom={19} />
      </Map>
      <CenterPin />
    </>
  );
}
