import { Camera, Map } from '@maplibre/maplibre-react-native';
import { StyleSheet } from 'react-native';
import type { LngLat } from '../domain/types';
import { CenterPin } from './CenterPin';
import { PHONE_STYLE } from './phoneStyle';

interface Props {
  start: LngLat;
  zoom: number;
  onMove: (center: LngLat) => void;
}

/** A map that slides under a fixed pin. PinPicker.web.tsx is the browser version. */
export function PinPicker({ start, zoom, onMove }: Props) {
  return (
    <>
      <Map
        style={StyleSheet.absoluteFill}
        mapStyle={PHONE_STYLE}
        logo={false}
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
