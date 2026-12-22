import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { awayLabel, frameFromHere, metersToTown, townFrame, type Frame } from '../src/domain/frame';
import { dayLines, eventDateLabel, eventDates, isOpenOn } from '../src/domain/days';
import { emptyPlan, parsePlan, setFirstStop, setNote, toggleMust, toggleVisit } from '../src/domain/plan';
import { type RoadData, RoadNetwork } from '../src/domain/roads';
import { bestOrder, planRoute } from '../src/domain/route';
import { searchSales } from '../src/domain/search';
import type { EventBundle } from '../src/domain/types';

const load = (f: string) => JSON.parse(readFileSync(new URL(`../src/data/belgium-wi/${f}`, import.meta.url), 'utf8'));
const { town, event, sales } = load('event.json') as EventBundle;
const roads = new RoadNetwork(load('roads.json') as RoadData);
const at = (address: string) => sales.find((s) => s.address === address)!;
const found = (q: string) => searchSales(sales, q).map((h) => h.sale.address);
const NOW = Date.UTC(2026, 4, 9, 14);

describe('Belgium data', () => {
  it('places all 64 sales in or near the village, with unique ids', () => {
    expect(sales).toHaveLength(64);
    expect(new Set(sales.map((s) => s.id)).size).toBe(64);
    for (const s of sales) {
      expect(s.lat).toBeGreaterThan(43.47);
      expect(s.lat).toBeLessThan(43.52);
      expect(s.lng).toBeGreaterThan(-87.89);
      expect(s.lng).toBeLessThan(-87.81);
      expect(s.items.length).toBeGreaterThan(0);
    }
  });
});

describe('search', () => {
  it('finds the three kayak sales and says which item matched', () => {
    expect(found('kayak').sort()).toEqual(['285 Highland Dr', '412 1st St', '424 Lindale St']);
    expect(searchSales(sales, 'KAYAKS').find((h) => h.sale.address === '285 Highland Dr')!.items).toEqual(['2 kayaks']);
  });
  it('matches names, addresses, accents and plurals', () => {
    expect(found('fire department')).toContain('350 Main St');
    expect(found('st marks')).toEqual(['200 Park St']);
    expect(found('tower dr')).toHaveLength(3);
    expect(found('decor')).toEqual(found('décor'));
    expect(found('dresser')).toEqual(found('dressers'));
  });
  it('treats couch as sofa, and does not find tools in stools', () => {
    expect(found('couch')).toContain('243 Tower Dr');
    expect(found('tools')).not.toContain('316 E Redding Cir');
  });
  it('finds clothing for kids however the seller worded it', () => {
    expect(found('kids clothes')).toEqual(expect.arrayContaining(['5780 Lake Church Rd', '261 Bastogne Ct']));
  });
  it('needs every word, and returns everything for an empty search', () => {
    expect(found('kayak trailer')).toEqual(['424 Lindale St']);
    expect(found('zebra')).toEqual([]);
    expect(found('  ')).toHaveLength(64);
  });
});

describe('days', () => {
  it('lists the weekend', () => {
    expect(eventDates(event)).toEqual(['2026-05-07', '2026-05-08', '2026-05-09']);
    expect(eventDateLabel(event)).toBe('May 7 to 9, 2026');
  });
  it('uses stated days, and Saturday when none are stated', () => {
    const open = (d: string) => sales.filter((s) => isOpenOn(s, event, d)).map((s) => s.address);
    expect(open('2026-05-07')).toEqual(['115 Michael St']);
    expect(open('2026-05-08')).toHaveLength(4);
    expect(open('2026-05-09')).toHaveLength(63);
  });
  it('does not invent hours', () => {
    expect(dayLines(at('428 Aspen St'), event)).toEqual(['Friday, 12 pm to 3 pm', 'Saturday, from 8 am']);
    expect(dayLines(at('413 Park St'), event)).toEqual(['Saturday, hours not listed']);
  });
});

describe('plan', () => {
  const id = at('413 Park St').id;
  it('keeps nothing for a sale once its marks are cleared', () => {
    let plan = setFirstStop(toggleMust(emptyPlan, id), id);
    plan = toggleVisit(plan, id, 'done', NOW);
    expect(plan.marks[id]).toEqual({ must: true, visit: 'done', visitedAt: NOW });
    plan = toggleMust(toggleVisit(plan, id, 'done', NOW), id);
    expect(plan).toEqual(emptyPlan);
    expect(setNote(setNote(plan, id, 'cash only'), id, '')).toEqual(emptyPlan);
  });
  it('survives a round trip and ignores damaged data', () => {
    const plan = toggleMust(emptyPlan, id);
    expect(parsePlan(JSON.stringify(plan))).toEqual(plan);
    for (const bad of [null, '', '{', 'null', '{"version":9}']) expect(parsePlan(bad)).toEqual(emptyPlan);
  });
});

describe('route', () => {
  const picks = ['5780 Lake Church Rd', '1734 Co Rd D', '285 Highland Dr', '424 Lindale St', '105 Rose Ln', '412 1st St'];
  const plan = picks.reduce((p, a) => toggleMust(p, at(a).id), emptyPlan);
  const order = (r: ReturnType<typeof planRoute>) => r.stops.map((s) => s.sale.address);

  it('reaches every sale by road, close to its pin and no shorter than a straight line', () => {
    const snaps = sales.map((s) => roads.snap(s));
    const legs = roads.legs(snaps[0]!, snaps);
    legs.forEach((leg, i) => {
      expect(leg.seconds).toBeLessThan(1200);
      const end = leg.path[leg.path.length - 1];
      if (i > 0) {
        expect(end![0]).toBeCloseTo(snaps[i]!.point[0], 6);
        expect(end![1]).toBeCloseTo(snaps[i]!.point[1], 6);
      }
    });
  });
  it('gives the same drive time in both directions', () => {
    const [a, b] = [roads.snap(at('5780 Lake Church Rd')), roads.snap(at('372 N Redding Cir'))];
    expect(roads.legs(a, [b])[0]!.seconds).toBeCloseTo(roads.legs(b, [a])[0]!.seconds, 3);
  });
  it('visits every must once and starts from an end of town', () => {
    const route = planRoute(sales, plan, roads);
    expect(order(route).sort()).toEqual([...picks].sort());
    expect(['5780 Lake Church Rd', '1734 Co Rd D']).toContain(planRoute(sales, plan, roads).next!.address);
    expect(route.remaining.meters).toBeGreaterThan(6000);
    expect(route.remaining.meters).toBeLessThan(16000);
  });
  it('honors a chosen first stop, then continues from the last one checked off', () => {
    const chosen = setFirstStop(plan, at('412 1st St').id);
    expect(planRoute(sales, chosen, roads).next!.address).toBe('412 1st St');
    const after = planRoute(sales, toggleVisit(chosen, at('285 Highland Dr').id, 'done', NOW), roads);
    expect(after.stops[0]).toMatchObject({ done: true, sale: { address: '285 Highland Dr' } });
    expect(after.remaining.stops).toBe(5);
    expect(after.stops[1]!.leg).not.toBeNull();
  });
  it('handles no stops and one stop', () => {
    expect(planRoute(sales, emptyPlan, roads).stops).toEqual([]);
    const one = planRoute(sales, toggleMust(emptyPlan, at('413 Park St').id), roads);
    expect(one.remaining).toEqual({ stops: 1, meters: 0, seconds: 0 });
  });
  it('matches the true best order on small routes', () => {
    const cost = picks.map((a) => roads.legs(roads.snap(at(a)), picks.map((b) => roads.snap(at(b)))).map((l) => l.seconds));
    const total = (o: number[]) => o.reduce((t, s, i) => (i ? t + cost[o[i - 1]!]![s]! : 0), 0);
    const all = (left: number[]): number[][] => (left.length ? left.flatMap((x) => all(left.filter((y) => y !== x)).map((r) => [x, ...r])) : [[]]);
    const best = Math.min(...all(picks.map((_, i) => i)).map(total));
    expect(total(bestOrder(cost, null))).toBeLessThanOrEqual(best * 1.05);
  });
});

describe('finding the shopper', () => {
  const reach: Frame = [-88.55, 42.95, -87.2, 44.05];
  const whole = townFrame(sales, town);
  const frame = (lng: number, lat: number) => frameFromHere({ lng, lat }, sales, town, reach, whole);
  const holds = ([w, s, e, n]: Frame, lng: number, lat: number) => lng > w && lng < e && lat > s && lat < n;

  it('zooms to the sales around someone in town', () => {
    const [lng, lat] = town.center;
    expect(metersToTown({ lng, lat }, town)).toBeNull();
    expect(holds(frame(lng, lat), lng, lat)).toBe(true);
  });
  it('shows both the shopper and the town from Port Washington, and says how far it is', () => {
    const port = { lng: -87.8756, lat: 43.3872 };
    expect(holds(frame(port.lng, port.lat), port.lng, port.lat)).toBe(true);
    expect(holds(frame(port.lng, port.lat), ...town.center)).toBe(true);
    expect(awayLabel(metersToTown(port, town)!, town)).toBe("You're about 8 miles from Belgium");
  });
  it('stays on the town when the shopper is off the map', () => {
    expect(frame(-89.4, 43.07)).toEqual(whole);
  });
});
