import type { LngLat } from './types';

/** Junctions, and the roads between them: [from, to, meters, mph, [lng, lat, lng, lat...]]. */
export interface RoadData {
  nodes: number[][];
  edges: [number, number, number, number, number[]][];
}

export interface Leg {
  meters: number;
  seconds: number;
  path: [number, number][];
}

/** A place on the network: partway along one road. */
export interface Snap {
  edge: number;
  /** Share of the road's length from its first junction, 0 to 1. */
  along: number;
  point: [number, number];
}

const METERS_PER_DEGREE = 111_320;

export function metersBetween(a: LngLat, b: LngLat): number {
  const x = (b.lng - a.lng) * METERS_PER_DEGREE * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  return Math.hypot(x, (b.lat - a.lat) * METERS_PER_DEGREE);
}

const gap = (a: [number, number], b: [number, number]) =>
  metersBetween({ lng: a[0], lat: a[1] }, { lng: b[0], lat: b[1] });

/** The road network of one town, bundled with the app so routes work with no signal. */
export class RoadNetwork {
  private readonly links: { edge: number; to: number }[][];
  private readonly shapes: [number, number][][];

  constructor(private readonly data: RoadData) {
    this.links = data.nodes.map(() => []);
    this.shapes = data.edges.map(([from, to, , , middle], edge) => {
      this.links[from]!.push({ edge, to });
      this.links[to]!.push({ edge, to: from });
      const path: [number, number][] = [this.node(from)];
      for (let i = 0; i < middle.length; i += 2) path.push([middle[i]!, middle[i + 1]!]);
      path.push(this.node(to));
      return path;
    });
  }

  private node(i: number): [number, number] {
    const [lng = 0, lat = 0] = this.data.nodes[i]!;
    return [lng, lat];
  }

  private seconds(edge: number): number {
    const [, , meters, mph] = this.data.edges[edge]!;
    return meters / (mph * 0.44704);
  }

  /** The nearest point on any road. */
  snap(at: LngLat): Snap {
    const squash = Math.cos((at.lat * Math.PI) / 180);
    let best: Snap = { edge: 0, along: 0, point: this.node(0) };
    let bestGap = Infinity;
    this.shapes.forEach((path, edge) => {
      const total = this.length(path);
      let before = 0;
      for (let i = 1; i < path.length; i++) {
        const [a, b] = [path[i - 1]!, path[i]!];
        const [dx, dy] = [(b[0] - a[0]) * squash, b[1] - a[1]];
        const size = dx * dx + dy * dy;
        const raw = size === 0 ? 0 : ((at.lng - a[0]) * squash * dx + (at.lat - a[1]) * dy) / size;
        const t = Math.min(1, Math.max(0, raw));
        const point: [number, number] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        const away = gap(point, [at.lng, at.lat]);
        const piece = gap(a, b);
        if (away < bestGap) {
          bestGap = away;
          best = { edge, along: total === 0 ? 0 : (before + piece * t) / total, point };
        }
        before += piece;
      }
    });
    return best;
  }

  /** Quickest drives from one place to several others. Ignores one-way streets and turns. */
  legs(from: Snap, targets: Snap[]): Leg[] {
    const time = new Array<number>(this.data.nodes.length).fill(Infinity);
    const came = new Array<{ edge: number; from: number } | null>(this.data.nodes.length).fill(null);
    const open = new Set<number>();
    const [a, b] = this.data.edges[from.edge]!;
    time[a] = this.seconds(from.edge) * from.along;
    open.add(a);
    const toB = this.seconds(from.edge) * (1 - from.along);
    if (toB < time[b]!) time[b] = toB;
    open.add(b);
    while (open.size > 0) {
      let here = -1;
      for (const n of open) if (here < 0 || time[n]! < time[here]!) here = n;
      open.delete(here);
      for (const { edge, to } of this.links[here]!) {
        const t = time[here]! + this.seconds(edge);
        if (t < time[to]!) {
          time[to] = t;
          came[to] = { edge, from: here };
          open.add(to);
        }
      }
    }
    return targets.map((target) => this.trace(from, target, time, came));
  }

  private trace(from: Snap, target: Snap, time: number[], came: ({ edge: number; from: number } | null)[]): Leg {
    const [a, b] = this.data.edges[target.edge]!;
    const cost = this.seconds(target.edge);
    const viaA = time[a]! + cost * target.along;
    const viaB = time[b]! + cost * (1 - target.along);
    if (from.edge === target.edge) {
      const direct = cost * Math.abs(from.along - target.along);
      if (direct <= Math.min(viaA, viaB)) return this.leg(this.slice(from.edge, from.along, target.along), direct);
    }
    const end = viaA <= viaB ? a : b;
    const pieces = [this.slice(target.edge, end === a ? 0 : 1, target.along)];
    let node = end;
    for (let step = came[node]; step; step = came[node]) {
      const forward = this.data.edges[step.edge]![0] === step.from;
      pieces.unshift(this.slice(step.edge, forward ? 0 : 1, forward ? 1 : 0));
      node = step.from;
    }
    const [start] = this.data.edges[from.edge]!;
    pieces.unshift(this.slice(from.edge, from.along, node === start ? 0 : 1));
    return this.leg(pieces.flat(), Math.min(viaA, viaB));
  }

  private leg(points: [number, number][], seconds: number): Leg {
    const path = points.filter((p, i) => i === 0 || p[0] !== points[i - 1]![0] || p[1] !== points[i - 1]![1]);
    return { meters: this.length(path), seconds, path };
  }

  private length(path: [number, number][]): number {
    return path.reduce((sum, p, i) => (i === 0 ? 0 : sum + gap(path[i - 1]!, p)), 0);
  }

  /** Part of a road between two shares of its length, in travel order. */
  private slice(edge: number, start: number, end: number): [number, number][] {
    const path = this.shapes[edge]!;
    const total = this.length(path);
    const [lo, hi] = [Math.min(start, end) * total, Math.max(start, end) * total];
    const out: [number, number][] = [];
    let before = 0;
    const at = (a: [number, number], b: [number, number], t: number): [number, number] => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
    ];
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1]!, path[i]!];
      const piece = gap(a, b);
      const after = before + piece;
      if (piece > 0 && after >= lo && before <= hi) {
        if (out.length === 0) out.push(at(a, b, Math.max(0, (lo - before) / piece)));
        out.push(at(a, b, Math.min(1, (hi - before) / piece)));
      }
      before = after;
    }
    return start <= end ? out : out.reverse();
  }
}
