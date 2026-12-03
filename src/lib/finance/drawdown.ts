/**
 * The drawdown order planner: which pot pays first in retirement, and what
 * that order costs in tax over a lifetime against the usual alternatives
 * (ISAs first, pensions first). Plain functions, tested in Node.
 */
import { type PlanDoc, type Pot } from './plan';
import { payingOrder, project } from './project';

export interface OrderResult {
  order: string[];
  lifetimeTax: number;
  /** Tax paid each year from the first adult's retirement on. */
  byYear: { year: number; tax: number }[];
  lastsAll: boolean;
}

const isPension = (p: Pot) => p.kind === 'sipp' || p.kind === 'workplace';

export function withOrder(p: PlanDoc, order: string[]): PlanDoc {
  return { ...p, assumptions: { ...p.assumptions, drawOrder: order } };
}

export function runOrder(p: PlanDoc, order: string[], today?: Date): OrderResult {
  const proj = project(withOrder(p, order), { today });
  const retireYear = Math.min(...p.people.filter((x) => !x.child).map((x) => x.born + x.retireAge));
  return {
    order,
    lifetimeTax: proj.lifetimeTax,
    byYear: proj.rows.filter((r) => r.year >= retireYear).map((r) => ({ year: r.year, tax: r.tax })),
    lastsAll: !proj.firstShortfall,
  };
}

/** The member's order (or the default) against pensions first and ISAs first. */
export function compareOrders(p: PlanDoc, today?: Date) {
  const mine = payingOrder(p).map((x) => x.id);
  const pensionsFirst = [...p.pots.filter(isPension), ...p.pots.filter((x) => !isPension(x))].map((x) => x.id);
  const isasFirst = [...p.pots.filter((x) => !isPension(x)), ...p.pots.filter(isPension)].map((x) => x.id);
  return { mine: runOrder(p, mine, today), pensionsFirst: runOrder(p, pensionsFirst, today), isasFirst: runOrder(p, isasFirst, today) };
}

/** Moves a pot one place up or down the order. */
export function move(order: string[], id: string, by: -1 | 1): string[] {
  const i = order.indexOf(id);
  const j = i + by;
  if (i < 0 || j < 0 || j >= order.length) return order;
  const next = [...order];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}
