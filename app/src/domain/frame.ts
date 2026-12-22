import { metersBetween } from './roads';
import type { LngLat, Town } from './types';

export type Frame = [number, number, number, number];

/** A box around the points, never tighter than a couple of blocks. */
export function frameAround(points: LngLat[], fallback: Frame): Frame {
  if (points.length === 0) return fallback;
  const lng = points.map((p) => p.lng);
  const lat = points.map((p) => p.lat);
  const room = 0.0012;
  return [Math.min(...lng) - room, Math.min(...lat) - room, Math.max(...lng) + room, Math.max(...lat) + room];
}

/** The village itself, leaving out the few sales on roads far outside it. */
export function townFrame(points: LngLat[], town: Town): Frame {
  const [lng, lat] = town.center;
  const inTown = points.filter((p) => metersBetween(p, { lng, lat }) < 1700);
  return frameAround(inTown, [lng - 0.02, lat - 0.01, lng + 0.02, lat + 0.01]);
}

/** Beyond this the bundled streets run out, so the shopper hasn't reached town yet. */
const IN_TOWN = 6000;

/** Meters to town in a straight line, or null when the shopper is already there. */
export function metersToTown(here: LngLat | null, town: Town): number | null {
  if (!here) return null;
  const meters = metersBetween(here, { lng: town.center[0], lat: town.center[1] });
  return meters > IN_TOWN ? meters : null;
}

/**
 * What to show when the shopper asks where they are: the sales around them in town, themselves and the whole
 * town from farther out, or just the town when they are off the map.
 */
export function frameFromHere(here: LngLat, sales: LngLat[], town: Town, reach: Frame, whole: Frame): Frame {
  if (metersToTown(here, town) === null) {
    return frameAround([here, ...sales.filter((s) => metersBetween(s, here) < 1500)], whole);
  }
  const [west, south, east, north] = reach;
  const onMap = here.lng > west && here.lng < east && here.lat > south && here.lat < north;
  if (!onMap) return whole;
  const [w, s, e, n] = frameAround([here, { lng: whole[0], lat: whole[1] }, { lng: whole[2], lat: whole[3] }], whole);
  // Room at the top, so the sale count doesn't cover the town.
  return [w, s, e, n + (n - s) * 0.18];
}

export function awayLabel(meters: number, town: Town): string {
  return `You're about ${Math.round(meters / 1609.344)} miles from ${town.name}`;
}
