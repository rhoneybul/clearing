/**
 * The lifetime cashflow model: a plan run year by year from now to the last
 * adult's planning age, in today's money. Each year: what comes in (salaries,
 * state pensions, other income), what goes out (spending, saving into ISAs),
 * the tax on it, the gap met from the pots in the member's drawdown order
 * (pensions from 57, 25% of each withdrawal tax-free), any year the pots
 * can't cover marked short, then a year's growth. The success rate runs the
 * same plan through 500 seeded markets. Plain functions, tested in Node.
 */
import { adults, ageIn, expenseIn, statePensionOf, thisYear, type PlanDoc, type Pot } from './plan';
import { RULES, taxFor, type IncomeDetail } from './tax';

export interface YearRow {
  year: number;
  /** Each person's age that year, by id. */
  ages: Record<string, number>;
  salary: number;
  statePension: number;
  otherIncome: number;
  /** Taken from the pots to meet the gap (before tax on it). */
  drawn: number;
  /** Drawn from each pot, by id. */
  drawnFrom: Record<string, number>;
  spending: number;
  /** Put into ISAs, cash and other pots from take-home pay (pension saving comes out of pay before tax). */
  saved: number;
  tax: number;
  /** Not covered by income or the pots: a shortfall year, drawn in red. */
  shortfall: number;
  /** Each pot's balance at the end of the year, by id. */
  pots: Record<string, number>;
  invested: number;
  netWorth: number;
}

export interface Projection {
  rows: YearRow[];
  /** The first year the money ran short, if it did. */
  firstShortfall?: YearRow;
  shortfallYears: number[];
  lifetimeTax: number;
  /** What's left at the end, pots and home. */
  estate: number;
}

export interface RunOptions {
  /** Each year's real investment return, by year; the plan's own assumption when not given. */
  returns?: (year: number) => number;
  today?: Date;
}

/** The plan's yearly real return for a pot: growth after a typical 0.4% charge, moved by the pot's own charge, less inflation. */
export function realReturn(p: PlanDoc, pot: Pot | undefined, nominal = p.assumptions.growth): number {
  const fee = pot ? pot.feePct / 100 - 0.004 : 0;
  return (1 + nominal - fee) / (1 + p.assumptions.inflation) - 1;
}

const isPension = (k: Pot['kind']) => k === 'sipp' || k === 'workplace';
/** The default order: cash, then ISAs, then other investments, then pensions. */
const KIND_ORDER: Pot['kind'][] = ['cash', 'isa', 'lisa', 'gia', 'sipp', 'workplace'];

/** The pots in the order they pay out: the member's order first, then the rest by kind. */
export function payingOrder(p: PlanDoc): Pot[] {
  const named = p.assumptions.drawOrder.map((id) => p.pots.find((x) => x.id === id)).filter((x): x is Pot => !!x);
  const rest = p.pots.filter((x) => !named.includes(x)).sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
  return [...named, ...rest];
}

/** What's left on the mortgage in a year: paid down evenly to its end. */
function mortgageLeft(p: PlanDoc, year: number, start: number): number {
  const { mortgage, mortgageEndsYear } = p.home;
  if (!mortgage || !mortgageEndsYear || year >= mortgageEndsYear) return 0;
  return mortgage * (1 - (year - start) / Math.max(1, mortgageEndsYear - start));
}

export function lastYear(p: PlanDoc): number {
  const people = adults(p);
  if (!people.length) return thisYear();
  return Math.max(...people.map((a) => a.born + p.assumptions.planToAge));
}

/** One run of the plan. */
export function project(p: PlanDoc, opts: RunOptions = {}): Projection {
  const start = thisYear(opts.today);
  const end = lastYear(p);
  const people = adults(p);
  const balance: Record<string, number> = Object.fromEntries(p.pots.map((x) => [x.id, Math.max(0, x.balance)]));
  // A surplus with no cash pot to go to is kept here.
  let spare = 0;
  const lsaUsed: Record<string, number> = {};
  const rows: YearRow[] = [];
  const order = payingOrder(p);
  const cashPot = p.pots.find((x) => x.kind === 'cash');

  for (let year = start; year <= end; year++) {
    const ages = Object.fromEntries(p.people.map((x) => [x.id, ageIn(x, year)]));
    const alive = people.filter((a) => ageIn(a, year) <= p.assumptions.planToAge);
    if (!alive.length) break;
    const detail: Record<string, Partial<IncomeDetail>> = {};
    let salary = 0;
    let statePension = 0;
    let otherIncome = 0;
    let saved = 0;
    const working = new Set<string>();

    for (const a of alive) {
      const age = ageIn(a, year);
      const d: Partial<IncomeDetail> = { salary: 0, rental: 0, pensionIncome: 0, salarySacrifice: 0 };
      for (const inc of p.incomes.filter((i) => i.personId === a.id)) {
        const from = inc.fromAge ?? -Infinity;
        const to = inc.toAge ?? (inc.kind === 'salary' ? a.retireAge - 1 : Infinity);
        if (age < from || age > to) continue;
        if (inc.kind === 'salary') {
          d.salary! += inc.amount;
          salary += inc.amount;
          working.add(a.id);
        } else if (inc.kind === 'rental') {
          d.rental! += inc.amount;
          otherIncome += inc.amount;
        } else {
          d.pensionIncome! += inc.amount;
          otherIncome += inc.amount;
        }
      }
      if (age >= a.statePensionAge) {
        const sp = statePensionOf(a);
        d.pensionIncome! += sp;
        statePension += sp;
      }
      detail[a.id] = d;
    }

    // Saving while they work: pensions out of pay before tax (as salary sacrifice), the rest from take-home pay.
    for (const pot of p.pots) {
      if (!working.has(pot.personId) || !pot.contribution) continue;
      if (isPension(pot.kind)) {
        const d = detail[pot.personId];
        d.salarySacrifice = (d.salarySacrifice ?? 0) + Math.min(pot.contribution, d.salary ?? 0);
        balance[pot.id] += pot.contribution;
      } else {
        saved += pot.contribution;
        balance[pot.id] += pot.contribution * (pot.kind === 'lisa' ? 1.25 : 1);
      }
    }

    const taxNow = () => alive.reduce((t, a) => t + taxFor(detail[a.id]).total, 0);
    let tax = taxNow();
    const spending = p.expenses.reduce((s, e) => s + expenseIn(p, e, year), 0);
    const pensionSaved = alive.reduce((s, a) => s + (detail[a.id].salarySacrifice ?? 0), 0);
    let need = spending + saved + tax - (salary - pensionSaved + statePension + otherIncome);

    const drawnFrom: Record<string, number> = {};
    let drawn = 0;
    if (need < 0) {
      if (cashPot) balance[cashPot.id] += -need;
      else spare += -need;
      need = 0;
    }
    if (need > 0 && spare > 0) {
      const take = Math.min(spare, need);
      spare -= take;
      need -= take;
    }
    for (const pot of order) {
      if (need <= 0.5) break;
      const owner = p.people.find((x) => x.id === pot.personId);
      if (!balance[pot.id] || !owner) continue;
      if (isPension(pot.kind) && ageIn(owner, year) < RULES.minimumPensionAge) continue;
      if (!isPension(pot.kind)) {
        const take = Math.min(balance[pot.id], need);
        balance[pot.id] -= take;
        drawnFrom[pot.id] = take;
        drawn += take;
        need -= take;
        continue;
      }
      // A pension pays out gross: a quarter tax-free (to the lump sum allowance), the rest taxed with the owner's other income.
      const d = detail[owner.id] ?? (detail[owner.id] = {});
      const freeLeft = Math.max(0, RULES.lumpSumAllowance - (lsaUsed[owner.id] ?? 0));
      const before = taxFor(d).total;
      const taxOn = (gross: number) => {
        const free = Math.min(gross * 0.25, freeLeft);
        return { free, extra: taxFor({ ...d, pensionIncome: (d.pensionIncome ?? 0) + gross - free }).total - before };
      };
      let gross = need;
      for (let i = 0; i < 12; i++) gross = need + taxOn(gross).extra;
      gross = Math.min(gross, balance[pot.id]);
      const { free, extra } = taxOn(gross);
      balance[pot.id] -= gross;
      d.pensionIncome = (d.pensionIncome ?? 0) + gross - free;
      lsaUsed[owner.id] = (lsaUsed[owner.id] ?? 0) + free;
      drawnFrom[pot.id] = gross;
      drawn += gross;
      tax += extra;
      need -= gross - extra;
    }
    const shortfall = need > 0.5 ? need : 0;

    // A crash this year, then the year's growth.
    const crash = p.crashes.find((c) => c.year === year)?.drop ?? 0;
    for (const pot of p.pots) {
      if (pot.kind === 'cash') continue;
      const r = opts.returns ? opts.returns(year) + realReturn(p, pot) - realReturn(p, undefined) : realReturn(p, pot);
      balance[pot.id] = Math.max(0, balance[pot.id] * (1 - crash) * (1 + r));
    }
    const invested = p.pots.filter((x) => x.kind !== 'cash').reduce((s, x) => s + balance[x.id], 0);
    const all = Object.values(balance).reduce((s, b) => s + b, 0) + spare;
    rows.push({
      year,
      ages,
      salary,
      statePension,
      otherIncome,
      drawn,
      drawnFrom,
      spending,
      saved,
      tax,
      shortfall,
      pots: { ...balance },
      invested,
      netWorth: all + p.home.value - mortgageLeft(p, year, start),
    });
  }

  const short = rows.filter((r) => r.shortfall > 0);
  const last = rows[rows.length - 1];
  return {
    rows,
    firstShortfall: short[0],
    shortfallYears: short.map((r) => r.year),
    lifetimeTax: rows.reduce((s, r) => s + r.tax, 0),
    estate: last ? last.netWorth : 0,
  };
}

/** A small, fast, seeded random source (mulberry32), so a plan's success rate doesn't move each time it's opened. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A normal draw from two uniform ones (Box–Muller). */
const normal = (rand: () => number) => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());

/**
 * How often the money lasts: the plan run through `runs` markets whose
 * yearly real returns average the plan's and swing by its volatility. The
 * share of runs with no shortfall year.
 */
export function successRate(p: PlanDoc, runs = 500, opts: { today?: Date; seed?: number } = {}): number {
  const rand = seeded(opts.seed ?? 20_261_203);
  const mean = realReturn(p, undefined);
  let ok = 0;
  for (let i = 0; i < runs; i++) {
    const draws = new Map<number, number>();
    const returns = (year: number) => {
      if (!draws.has(year)) draws.set(year, mean + p.assumptions.volatility * normal(rand));
      return draws.get(year)!;
    };
    if (!project(p, { returns, today: opts.today }).firstShortfall) ok++;
  }
  return ok / runs;
}

/** Each pot's balance year by year, for its line to 100. */
export function potLines(p: PlanDoc, proj: Projection): { pot: Pot; points: { year: number; balance: number }[] }[] {
  return p.pots.map((pot) => ({ pot, points: proj.rows.map((r) => ({ year: r.year, balance: r.pots[pot.id] ?? 0 })) }));
}

/** The age the money lasts to, for the first adult: their planning age when it never runs short. */
export function lastsToAge(p: PlanDoc, proj: Projection): number {
  const first = adults(p)[0];
  if (!first) return p.assumptions.planToAge;
  return proj.firstShortfall ? Math.max(0, ageIn(first, proj.firstShortfall.year) - 1) : p.assumptions.planToAge;
}
