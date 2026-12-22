import { metersBetween } from '../domain/roads';
import type { LngLat, Town } from '../domain/types';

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
