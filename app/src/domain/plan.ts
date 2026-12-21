/** One shopper's marks for one event. Kept on the phone; syncing comes with accounts. */
export type Visit = 'done' | 'back';

export interface Mark {
  must?: boolean;
  /** 'done' is checked off; 'back' means come back later. */
  visit?: Visit;
  /** When it was checked off, to keep finished stops in order. */
  visitedAt?: number;
  note?: string;
}

export interface Plan {
  version: 1;
  marks: Record<string, Mark>;
  /** A sale the shopper wants to begin with. */
  firstStop: string | null;
}

export const emptyPlan: Plan = { version: 1, marks: {}, firstStop: null };

function withMark(plan: Plan, saleId: string, mark: Mark): Plan {
  const marks = { ...plan.marks };
  const kept = Object.fromEntries(Object.entries(mark).filter(([, v]) => v !== undefined && v !== false && v !== ''));
  if (Object.keys(kept).length > 0) marks[saleId] = kept;
  else delete marks[saleId];
  return { ...plan, marks };
}

export function toggleMust(plan: Plan, saleId: string): Plan {
  const mark = plan.marks[saleId];
  const next = withMark(plan, saleId, { ...mark, must: !mark?.must });
  return !next.marks[saleId]?.must && plan.firstStop === saleId ? { ...next, firstStop: null } : next;
}

/** Sets a visit state, or clears it when it is already set. */
export function toggleVisit(plan: Plan, saleId: string, visit: Visit, now: number): Plan {
  const mark = plan.marks[saleId];
  const on = mark?.visit !== visit;
  return withMark(plan, saleId, {
    ...mark,
    visit: on ? visit : undefined,
    visitedAt: on && visit === 'done' ? now : undefined,
  });
}

export function setNote(plan: Plan, saleId: string, note: string): Plan {
  return withMark(plan, saleId, { ...plan.marks[saleId], note });
}

export function setFirstStop(plan: Plan, saleId: string | null): Plan {
  return { ...plan, firstStop: saleId };
}

/** Reads a saved plan, falling back to an empty one if it is missing or damaged. */
export function parsePlan(json: string | null): Plan {
  if (!json) return emptyPlan;
  try {
    const saved = JSON.parse(json) as Partial<Plan> | null;
    if (saved?.version !== 1 || typeof saved.marks !== 'object' || saved.marks === null) return emptyPlan;
    return { version: 1, marks: saved.marks, firstStop: saved.firstStop ?? null };
  } catch {
    return emptyPlan;
  }
}
