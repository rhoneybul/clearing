/**
 * The live wealth dashboard's numbers, like a business's KPIs: net worth,
 * what's invested, growth this tax year, the savings rate, progress to
 * financial independence and the total cost of investing; and the pots that
 * lag. Plain functions, tested in Node.
 */
import { adults, type PlanDoc, type Pot } from './plan';
import { taxFor, taxYearStart } from './tax';

/** The balance a pot had at a date: the newest history entry on or before it, else the oldest one. */
export function balanceAt(pot: Pot, date: Date): number {
  const sorted = [...pot.history].sort((a, b) => a.date.localeCompare(b.date));
  const before = sorted.filter((h) => new Date(h.date) <= date);
  return (before[before.length - 1] ?? sorted[0])?.balance ?? pot.balance;
}

/** A pot's growth over the last year, as a share (0.096 for 9.6%), less what was paid in. Null with under a year's history. */
export function yearGrowth(pot: Pot, today: Date = new Date()): number | null {
  const yearAgo = new Date(today.getTime() - 365 * 86_400_000);
  const sorted = [...pot.history].sort((a, b) => a.date.localeCompare(b.date));
  if (!sorted.length || new Date(sorted[0].date) > new Date(yearAgo.getTime() + 45 * 86_400_000)) return null;
  const then = balanceAt(pot, yearAgo);
  if (!then) return null;
  return (pot.balance - pot.contribution - then) / then;
}

export const invested = (p: PlanDoc) => p.pots.filter((x) => x.kind !== 'cash').reduce((s, x) => s + x.balance, 0);
export const cash = (p: PlanDoc) => p.pots.filter((x) => x.kind === 'cash').reduce((s, x) => s + x.balance, 0);
export const owed = (p: PlanDoc) => (p.debts ?? []).reduce((s, x) => s + x.balance, 0);
export const netWorth = (p: PlanDoc) => invested(p) + cash(p) + p.home.value - p.home.mortgage - owed(p);

/** What the household spends in a year now, living costs and the mortgage. */
export function annualSpend(p: PlanDoc, year = new Date().getFullYear()): number {
  return p.expenses.filter((e) => e.kind === 'living' || e.kind === 'mortgage').reduce((s, e) => s + ((e.fromYear ?? -Infinity) <= year && (e.toYear ?? Infinity) >= year ? e.amount : 0), 0);
}

/** The FI number: a year's living spending times 25 (the 4% rule). */
export const fiNumber = (p: PlanDoc) => p.expenses.filter((e) => e.kind === 'living').reduce((s, e) => s + e.amount, 0) * 25;

export function fiProgress(p: PlanDoc): number | null {
  const target = fiNumber(p);
  return target ? invested(p) / target : null;
}

/** Saved a year (all pots' contributions) against what's earned after tax. */
export function savingsRate(p: PlanDoc): number | null {
  const people = adults(p);
  const earned = people.reduce((s, a) => s + p.incomes.filter((i) => i.personId === a.id && i.kind === 'salary').reduce((t, i) => t + i.amount, 0), 0);
  if (!earned) return null;
  const takeHome = people.reduce((s, a) => s + taxFor({ salary: p.incomes.filter((i) => i.personId === a.id && i.kind === 'salary').reduce((t, i) => t + i.amount, 0) }).takeHome, 0);
  const saved = p.pots.reduce((s, x) => s + x.contribution, 0);
  return saved / Math.max(1, takeHome);
}

/** The total cost of investing: each pot's charge, weighted by its balance. */
export function costOfInvesting(p: PlanDoc): number | null {
  const pots = p.pots.filter((x) => x.kind !== 'cash');
  const total = pots.reduce((s, x) => s + x.balance, 0);
  return total ? pots.reduce((s, x) => s + x.balance * x.feePct, 0) / total / 100 : null;
}

/** Growth this tax year across the invested pots, in pounds and as a share. */
export function growthThisTaxYear(p: PlanDoc, today: Date = new Date()) {
  const start = taxYearStart(today);
  const pots = p.pots.filter((x) => x.kind !== 'cash');
  const then = pots.reduce((s, x) => s + balanceAt(x, start), 0);
  const now = pots.reduce((s, x) => s + x.balance, 0);
  return { pounds: now - then, share: then ? (now - then) / then : 0 };
}

export interface Lagging {
  pot: Pot;
  growth: number;
  average: number;
  why: 'growth' | 'charge';
}

/**
 * The pots lagging behind: a year's growth three points or more under the
 * household's average, or a charge of 0.75% or more.
 */
export function lagging(p: PlanDoc, today: Date = new Date()): Lagging[] {
  const pots = p.pots.filter((x) => x.kind !== 'cash');
  const growths = pots.map((x) => [x, yearGrowth(x, today)] as const).filter((x): x is readonly [Pot, number] => x[1] !== null);
  const weight = growths.reduce((s, [x]) => s + x.balance, 0);
  const average = weight ? growths.reduce((s, [x, g]) => s + g * x.balance, 0) / weight : 0;
  const out: Lagging[] = [];
  for (const [pot, growth] of growths) {
    if (growth <= average - 0.03) out.push({ pot, growth, average, why: 'growth' });
    else if (pot.feePct >= 0.75) out.push({ pot, growth, average, why: 'charge' });
  }
  for (const pot of pots) if (!growths.some(([x]) => x === pot) && pot.feePct >= 0.75) out.push({ pot, growth: 0, average, why: 'charge' });
  return out;
}

/**
 * What moving a pot into another would add by an age: the gap in their
 * charges, compounded on the balance (and the gap in growth, when it lagged).
 */
export function consolidationGain(p: PlanDoc, from: Pot, into: Pot, years: number): number {
  const gap = Math.max(0, (from.feePct - into.feePct) / 100);
  const r = p.assumptions.growth - into.feePct / 100;
  return Math.round(from.balance * ((1 + r) ** years - (1 + r - gap) ** years));
}

/** One line per pot for the Wealth list: "via AJ Bell, updated 06:12" or "typed in 3 Dec". */
/** When, briefly: a time today ("09:30"), else a day ("3 Dec"). */
export function whenLine(iso: string, today: Date = new Date()): string {
  const at = new Date(iso);
  return at.toDateString() === today.toDateString() ? at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function sourceLine(pot: Pick<Pot, 'updatedAt' | 'source' | 'provider' | 'ref'>, today: Date = new Date()): string {
  const when = whenLine(pot.updatedAt, today);
  if (pot.source === 'live') return `via ${pot.provider || 'your bank'}, updated ${when}`;
  if (pot.ref?.startsWith('file:')) return `Imported${pot.provider ? ` from ${pot.provider}` : ''}, updated ${when}`;
  return `${pot.provider || 'Typed in'}, updated ${when}`;
}
