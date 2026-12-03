/**
 * Changes to a plan, as pure functions that return a new plan: the screens
 * call these and save the result, so the logic is tested in Node.
 */
import type { PlanDoc, Pot } from './plan';

/** Sets a pot's balance, keeping its history to one entry a month (the newest wins). */
export function withBalance(p: PlanDoc, potId: string, balance: number, today: Date = new Date()): PlanDoc {
  const iso = today.toISOString();
  const month = iso.slice(0, 7);
  return {
    ...p,
    pots: p.pots.map((x) => (x.id === potId ? { ...x, balance, updatedAt: iso, source: 'manual', history: [...x.history.filter((h) => h.date.slice(0, 7) !== month), { date: iso, balance }] } : x)),
  };
}

export function withPot(p: PlanDoc, pot: Pot): PlanDoc {
  return p.pots.some((x) => x.id === pot.id) ? { ...p, pots: p.pots.map((x) => (x.id === pot.id ? pot : x)) } : { ...p, pots: [...p.pots, pot] };
}

export function withoutPot(p: PlanDoc, potId: string): PlanDoc {
  return { ...p, pots: p.pots.filter((x) => x.id !== potId), assumptions: { ...p.assumptions, drawOrder: p.assumptions.drawOrder.filter((id) => id !== potId) } };
}

/** A whole number from what was typed: "£12,500" is 12500; nothing usable is null. */
export function typedAmount(s: string): number | null {
  const n = Number(s.replace(/[£,\s]/g, ''));
  return Number.isFinite(n) && s.trim() !== '' ? n : null;
}
