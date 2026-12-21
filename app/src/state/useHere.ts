import * as Location from 'expo-location';
import { useCallback, useState } from 'react';
import type { LngLat } from '../domain/types';

/** The hosted preview runs in a frame that can't ask for location, so it hides the button. */
export const canLocate = process.env.EXPO_PUBLIC_PREVIEW !== '1';

/** The shopper's position, asked for only when they tap the button and never stored. */
export function useHere() {
  const [here, setHere] = useState<LngLat | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const locate = useCallback(async () => {
    setProblem(null);
    try {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) {
        setProblem('Location is off for this app. You can turn it on in your phone settings.');
        return;
      }
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setHere({ lng: coords.longitude, lat: coords.latitude });
    } catch {
      setProblem("Couldn't find your location. Try again outside.");
    }
  }, []);
  return { here, problem, locate };
}
