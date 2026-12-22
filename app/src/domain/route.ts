import type { Plan } from './plan';
import type { Leg, RoadNetwork } from './roads';
import type { LngLat, Sale } from './types';

export interface RouteStop {
  sale: Sale;
  done: boolean;
  /** Drive from the stop before it, or from the shopper's location for the first one. */
  leg: Leg | null;
}

export interface Route {
  /** Checked-off stops in the order they were visited, then the rest in driving order. */
  stops: RouteStop[];
  next: Sale | null;
  remaining: { stops: number; meters: number; seconds: number };
}

/** Best visiting order for an open route (no return trip), by drive time. `cost[i][j]` in seconds. */
export function bestOrder(cost: number[][], start: number | null): number[] {
  const n = cost.length;
  const starts = start === null ? cost.map((_, i) => i) : [start];
  let best: number[] = [];
  let bestTotal = Infinity;
  for (const s of starts) {
    const order = [s];
    const left = new Set(cost.map((_, i) => i).filter((i) => i !== s));
    while (left.size > 0) {
      const here = order[order.length - 1]!;
      let near = -1;
      for (const i of left) if (near < 0 || cost[here]![i]! < cost[here]![near]!) near = i;
      order.push(near);
      left.delete(near);
    }
    improve(order, cost, start !== null);
    const total = order.reduce((sum, stop, i) => (i === 0 ? 0 : sum + cost[order[i - 1]!]![stop]!), 0);
    if (total < bestTotal - 1e-6) [best, bestTotal] = [order, total];
  }
  return n === 0 ? [] : best;
}

/** Reverses stretches of the route while that shortens it (2-opt). */
function improve(order: number[], cost: number[][], keepFirst: boolean): void {
  const between = (a: number | undefined, b: number | undefined) =>
    a === undefined || b === undefined ? 0 : cost[a]![b]!;
  for (let better = true; better; ) {
    better = false;
    for (let i = keepFirst ? 1 : 0; i < order.length - 1; i++) {
      for (let j = i + 1; j < order.length; j++) {
        const now = between(order[i - 1], order[i]) + between(order[j], order[j + 1]);
        const swapped = between(order[i - 1], order[j]) + between(order[i], order[j + 1]);
        if (swapped < now - 1e-6) {
          order.splice(i, j - i + 1, ...order.slice(i, j + 1).reverse());
          better = true;
        }
      }
    }
  }
}

/** The route through the shopper's must-visits. Replans from the last stop they checked off. */
export function planRoute(sales: Sale[], plan: Plan, roads: RoadNetwork, here: LngLat | null = null): Route {
  const must = sales.filter((s) => plan.marks[s.id]?.must);
  const isDone = (s: Sale) => plan.marks[s.id]?.visit === 'done';
  const done = must
    .filter(isDone)
    .sort((a, b) => (plan.marks[a.id]!.visitedAt ?? 0) - (plan.marks[b.id]!.visitedAt ?? 0));
  const todo = must.filter((s) => !isDone(s));

  const from: LngLat | null = here ?? done[done.length - 1] ?? null;
  const places: LngLat[] = from ? [from, ...todo] : todo;
  const snaps = places.map((p) => roads.snap(p));
  const legs = snaps.map((s) => roads.legs(s, snaps));
  const cost = legs.map((row) => row.map((leg) => leg.seconds));

  const chosen = done.length === 0 ? todo.findIndex((s) => s.id === plan.firstStop) : -1;
  let order: number[];
  if (from && chosen >= 0) {
    const rest = places.map((_, i) => i).filter((i) => i !== 0);
    const sub = rest.map((i) => rest.map((j) => cost[i]![j]!));
    order = [0, ...bestOrder(sub, chosen).map((i) => rest[i]!)];
  } else {
    order = bestOrder(cost, from ? 0 : chosen >= 0 ? chosen : null);
  }

  const offset = from ? 1 : 0;
  const ahead: RouteStop[] = order.slice(offset).map((place, i) => {
    const previous = order[i + offset - 1];
    return { sale: todo[place - offset]!, done: false, leg: previous === undefined ? null : legs[previous]![place]! };
  });
  const sum = (pick: (leg: Leg) => number) => ahead.reduce((t, s) => t + (s.leg ? pick(s.leg) : 0), 0);
  return {
    stops: [...done.map((sale) => ({ sale, done: true, leg: null })), ...ahead],
    next: ahead[0]?.sale ?? null,
    remaining: { stops: ahead.length, meters: sum((l) => l.meters), seconds: sum((l) => l.seconds) },
  };
}

export function milesLabel(meters: number): string {
  const miles = meters / 1609.344;
  return miles < 0.1 ? 'Under 0.1 mi' : `${miles.toFixed(1)} mi`;
}

export function minutesLabel(seconds: number): string {
  return `${Math.max(1, Math.round(seconds / 60))} min`;
}

/** Turn-by-turn directions in the phone's maps app. */
export function directionsUrl(sale: Sale): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${sale.lat},${sale.lng}&travelmode=driving`;
}
