/**
 * A member's lifetime plan, as data: the household, their incomes, what they
 * spend, their pots and home, the events on their timeline and the
 * assumptions. The base plan and every what-if are each one of these (a
 * what-if is a full copy, so it has its own Details, Timeline and Plan),
 * stored whole on a `plans` row (api/_lib/db.ts). Plain data, tested in Node.
 *
 * Every amount is a year's, in today's money.
 */
import { RULES, statePensionYearly } from './tax';

export type Sex = 'female' | 'male';
export type PotKind = 'isa' | 'lisa' | 'sipp' | 'workplace' | 'gia' | 'cash';

export interface Person {
  id: string;
  name: string;
  /** Year of birth. */
  born: number;
  sex: Sex;
  /** Planned retirement age: their salary stops, saving into pensions stops. */
  retireAge: number;
  statePensionAge: number;
  /** A week's state pension from their forecast (gov.uk); the full new state pension by default. */
  statePensionWeekly: number;
  /** A child: in the family, with no income or pots of their own. */
  child?: boolean;
}

export interface Income {
  id: string;
  personId: string;
  label: string;
  kind: 'salary' | 'rental' | 'other' | 'pension';
  amount: number;
  /** Ages (the person's) it runs between; a salary stops at retirement unless `toAge` says otherwise. */
  fromAge?: number;
  toAge?: number;
}

export interface Expense {
  id: string;
  label: string;
  amount: number;
  kind: 'living' | 'goal' | 'mortgage' | 'other';
  /** Calendar years it runs between, inclusive; a one-off when they're the same. Unset: from now, for life. */
  fromYear?: number;
  toYear?: number;
  /** Repeats every so many years (a car every 8), from `fromYear`. */
  everyYears?: number;
  /** The timeline event it's linked to: it starts in that event's year. */
  eventId?: string;
}

export interface Pot {
  id: string;
  personId: string;
  label: string;
  /** The provider it's with (src/lib/finance/providers.ts), or the member's own words. */
  provider: string;
  kind: PotKind;
  balance: number;
  /** Paid in each year while they work (gross, with any employer's share). */
  contribution: number;
  /** Fund charges plus platform fee, a percentage a year. */
  feePct: number;
  /** When the balance was last set, and how: typed by the member, or from the provider. */
  updatedAt: string;
  source: 'manual' | 'live';
  /** Balances over time, for growth and the lagging check: one a month at most. */
  history: { date: string; balance: number }[];
  /** The account it came from, when it came from one (src/lib/finance/accounts.ts): an import or a sync updates the pot with its ref. */
  ref?: string;
}

/** What's owed besides the mortgage: a credit card, a loan. Counted off net worth. */
export interface Debt {
  id: string;
  label: string;
  provider: string;
  balance: number;
  updatedAt: string;
  source: 'manual' | 'live';
  ref?: string;
}

export interface TimelineEvent {
  id: string;
  label: string;
  year: number;
  personId?: string;
}

export interface Assumptions {
  /** Investment growth a year after fees, before inflation. */
  growth: number;
  inflation: number;
  planToAge: number;
  /** The order pots pay out in retirement, by pot id; pots not named come after, cash and ISAs first. */
  drawOrder: string[];
  /** Pension withdrawals as UFPLS (25% of each tax-free) rather than tax-free cash up front. */
  ufpls: boolean;
  /** How far markets swing in a year, for the success rate. */
  volatility: number;
}

export interface Home {
  value: number;
  /** What's left on the mortgage; its repayments are an expense (kind 'mortgage'). */
  mortgage: number;
  mortgageEndsYear?: number;
}

/** A market fall in a given year: the stress test's crash. */
export interface Crash {
  year: number;
  drop: number;
}

/** What each person has used of this tax year's allowances. */
export interface AllowanceUse {
  isa: number;
  lisa: number;
  pension: number;
  /** Unused annual allowance from the last three years. */
  carryForward: number;
  cgt: number;
  dividends: number;
}

export interface PlanDoc {
  people: Person[];
  incomes: Income[];
  expenses: Expense[];
  pots: Pot[];
  home: Home;
  /** Cards and loans; plans saved before there were debts have none. */
  debts?: Debt[];
  events: TimelineEvent[];
  crashes: Crash[];
  assumptions: Assumptions;
  /** The detail behind each person's tax this year, by person id (the Tax page). */
  taxDetail: Record<string, Partial<import('./tax').IncomeDetail>>;
  allowances: Record<string, Partial<AllowanceUse>>;
  /** What they're working towards, in their words or a pick (src/lib/finance/goals.ts). */
  goal?: string;
}

export const DEFAULT_ASSUMPTIONS: Assumptions = { growth: 0.045, inflation: 0.025, planToAge: 100, drawOrder: [], ufpls: true, volatility: 0.12 };

export const thisYear = (today: Date = new Date()) => today.getFullYear();
export const ageIn = (p: Person, year: number) => year - p.born;

const id = (prefix: string, n: number | string) => `${prefix}_${n}`;

/**
 * An empty plan (the owner's base case): two people retiring at 65, planned
 * to 100, with the full state pension from 67 and nothing else. They add the rest.
 */
export function emptyPlan(today: Date = new Date(), names: [string, string?] = ['You', 'Your partner'], ages: [number, number?] = [45, 45]): PlanDoc {
  const y = thisYear(today);
  const people: Person[] = [
    { id: 'p1', name: names[0], born: y - ages[0], sex: 'male', retireAge: 65, statePensionAge: RULES.statePensionAge, statePensionWeekly: RULES.statePensionWeekly },
  ];
  if (names[1]) people.push({ id: 'p2', name: names[1], born: y - (ages[1] ?? ages[0]), sex: 'female', retireAge: 65, statePensionAge: RULES.statePensionAge, statePensionWeekly: RULES.statePensionWeekly });
  return { people, incomes: [], expenses: [], pots: [], home: { value: 0, mortgage: 0 }, events: [], crashes: [], assumptions: { ...DEFAULT_ASSUMPTIONS }, taxDetail: {}, allowances: {} };
}

/** The adults in the plan. */
export const adults = (p: PlanDoc) => p.people.filter((x) => !x.child);

/** The events the plan makes itself: each adult's retirement and state pension, the mortgage's end. Not editable as events; changed through what drives them. */
export function derivedEvents(p: PlanDoc): (TimelineEvent & { derived: true; kind: 'retire' | 'state-pension' | 'mortgage' })[] {
  const out: (TimelineEvent & { derived: true; kind: 'retire' | 'state-pension' | 'mortgage' })[] = [];
  for (const a of adults(p)) {
    out.push({ id: `retire:${a.id}`, label: `${a.name} retires at ${a.retireAge}`, year: a.born + a.retireAge, personId: a.id, derived: true, kind: 'retire' });
    out.push({ id: `sp:${a.id}`, label: `${a.name}’s state pension at ${a.statePensionAge}`, year: a.born + a.statePensionAge, personId: a.id, derived: true, kind: 'state-pension' });
  }
  if (p.home.mortgage > 0 && p.home.mortgageEndsYear) out.push({ id: 'mortgage', label: 'Mortgage paid off', year: p.home.mortgageEndsYear, derived: true, kind: 'mortgage' });
  return out;
}

/** The year an event happens, derived or the member's own. */
export function eventYear(p: PlanDoc, eventId: string): number | undefined {
  return derivedEvents(p).find((e) => e.id === eventId)?.year ?? p.events.find((e) => e.id === eventId)?.year;
}

/** What an expense costs in a calendar year. */
export function expenseIn(p: PlanDoc, e: Expense, year: number): number {
  const linked = e.eventId ? eventYear(p, e.eventId) : undefined;
  // Linked to an event, it moves with it: it starts in the event's year and keeps its length.
  const from = linked ?? e.fromYear ?? -Infinity;
  const to = e.toYear === undefined ? Infinity : linked !== undefined && e.fromYear !== undefined ? linked + (e.toYear - e.fromYear) : e.toYear;
  if (year < from || year > to) return 0;
  if (e.everyYears && e.everyYears > 0 && Number.isFinite(from) && (year - from) % e.everyYears !== 0) return 0;
  return e.amount;
}

/** The base case the owner described, filled in: for a demo and for the sample on the landing page. */
export function samplePlan(today: Date = new Date()): PlanDoc {
  const y = thisYear(today);
  const iso = today.toISOString();
  const pot = (n: number, personId: string, label: string, provider: string, kind: PotKind, balance: number, contribution: number, feePct: number, yearAgo: number): Pot => ({
    id: id('pot', n),
    personId,
    label,
    provider,
    kind,
    balance,
    contribution,
    feePct,
    updatedAt: iso,
    source: 'manual',
    history: [
      { date: new Date(Date.UTC(y - 1, today.getMonth(), 1)).toISOString(), balance: yearAgo },
      { date: iso, balance },
    ],
  });
  return {
    people: [
      { id: 'p1', name: 'Tom', born: y - 44, sex: 'male', retireAge: 65, statePensionAge: 67, statePensionWeekly: RULES.statePensionWeekly },
      { id: 'p2', name: 'Sarah', born: y - 42, sex: 'female', retireAge: 65, statePensionAge: 67, statePensionWeekly: RULES.statePensionWeekly },
      { id: 'c1', name: 'Ella', born: y - 12, sex: 'female', retireAge: 0, statePensionAge: 0, statePensionWeekly: 0, child: true },
      { id: 'c2', name: 'Sam', born: y - 9, sex: 'male', retireAge: 0, statePensionAge: 0, statePensionWeekly: 0, child: true },
    ],
    incomes: [
      { id: 'inc_1', personId: 'p1', label: 'Salary', kind: 'salary', amount: 108_000 },
      { id: 'inc_2', personId: 'p2', label: 'Salary', kind: 'salary', amount: 52_000 },
    ],
    expenses: [
      { id: 'exp_1', label: 'Household spending', amount: 54_000, kind: 'living' },
      { id: 'exp_2', label: 'Mortgage', amount: 14_400, kind: 'mortgage', toYear: y + 16 },
      { id: 'exp_3', label: 'Ella’s university', amount: 9_000, kind: 'goal', fromYear: y + 6, toYear: y + 8 },
      { id: 'exp_4', label: 'A new car', amount: 25_000, kind: 'goal', fromYear: y + 2, everyYears: 8 },
    ],
    pots: [
      pot(1, 'p1', 'SIPP', 'AJ Bell', 'sipp', 312_400, 18_000, 0.35, 267_390),
      pot(2, 'p1', 'Stocks and Shares ISA', 'Vanguard UK', 'isa', 148_900, 14_000, 0.3, 123_080),
      pot(3, 'p2', 'Stocks and Shares ISA', 'Hargreaves Lansdown', 'isa', 96_300, 6_000, 0.6, 83_000),
      pot(4, 'p2', 'Workplace pension', 'Aviva', 'workplace', 188_700, 9_000, 0.4, 167_320),
      pot(5, 'p1', 'Old workplace pension', 'Nest', 'workplace', 41_200, 0, 0.3, 38_540),
      pot(6, 'p1', 'Old workplace pension', 'Scottish Widows', 'workplace', 22_600, 0, 0.95, 21_920),
      pot(7, 'p1', 'Cash savings', 'Bank', 'cash', 24_000, 0, 0, 24_000),
    ],
    home: { value: 520_000, mortgage: 150_000, mortgageEndsYear: y + 16 },
    events: [{ id: 'evt_uni', label: 'Ella starts university', year: y + 6, personId: 'c1' }],
    crashes: [],
    assumptions: { ...DEFAULT_ASSUMPTIONS },
    taxDetail: { p1: { salary: 108_000, dividends: 1_200, savingsInterest: 900 } },
    allowances: { p1: { isa: 14_000, pension: 22_800, carryForward: 71_000 }, p2: { isa: 20_000, pension: 9_000 } },
    goal: 'retire-57',
  };
}

/** Pounds, whole: £810,100. */
export const money = (n: number) => `${n < 0 ? '−' : ''}£${Math.round(Math.abs(n)).toLocaleString('en-GB')}`;
/** £810k, £1.2m. */
export function shortMoney(n: number): string {
  const a = Math.abs(n);
  const s = a >= 1_000_000 ? `£${(a / 1_000_000).toFixed(a >= 10_000_000 ? 0 : 1)}m` : a >= 1_000 ? `£${Math.round(a / 1_000)}k` : `£${Math.round(a)}`;
  return n < 0 ? `−${s}` : s;
}
export const pct = (n: number, dp = 0) => `${(n * 100).toFixed(dp)}%`;

export const statePensionOf = (p: Person) => statePensionYearly(p.statePensionWeekly);
