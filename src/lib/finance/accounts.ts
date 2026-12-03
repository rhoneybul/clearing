/**
 * Accounts from anywhere, into a member's plan: what onboarding asked them
 * they have, a file exported from another app or a spreadsheet, and the bank
 * accounts and cards Open Banking connects (api/connect.ts). Each arrives as a
 * holding (a name, what kind of thing it is, a balance) and lands in the plan
 * the same way: a pot, the home or its mortgage, or a debt, matched to what's
 * there by its `ref` so a second import or sync updates rather than adds.
 *
 * The API imports this file, so it imports nothing at runtime (types only).
 * Plain data, tested in Node (tests/accounts.test.ts).
 */
import type { Debt, PlanDoc, Pot, PotKind } from './plan';

export type HoldingKind = PotKind | 'home' | 'mortgage' | 'debt';

export interface Holding {
  /** Stable for the same account from the same source ("tl:acc_123", "file:aj-bell-sipp"), so it updates in place. */
  ref: string;
  label: string;
  provider: string;
  kind: HoldingKind;
  /** What it's worth, or what's owed on a debt or mortgage: always positive. */
  balance: number;
}

/** What onboarding asks about, one amount each, in the order it asks. */
export const STARTING_ASSETS: {
  id: HoldingKind;
  label: string;
  line: string;
}[] = [
  {
    id: 'cash',
    label: 'Cash and savings',
    line: 'Current and savings accounts',
  },
  {
    id: 'isa',
    label: 'Stocks and Shares ISAs',
    line: 'Every ISA you hold, added up',
  },
  {
    id: 'workplace',
    label: 'Workplace pensions',
    line: 'From your jobs, past and present',
  },
  {
    id: 'sipp',
    label: 'Personal pensions and SIPPs',
    line: 'Ones you opened yourself',
  },
  { id: 'lisa', label: 'Lifetime ISA', line: 'For a first home or retirement' },
  {
    id: 'gia',
    label: 'Other investments',
    line: 'A general account, shares, funds',
  },
  { id: 'home', label: 'Your home', line: 'What it would sell for, roughly' },
  { id: 'mortgage', label: 'Mortgage', line: 'What’s left to pay' },
  {
    id: 'debt',
    label: 'Cards and loans',
    line: 'What you owe, not counting the mortgage',
  },
];

const isPotKind = (k: HoldingKind): k is PotKind => k !== 'home' && k !== 'mortgage' && k !== 'debt';

/** Onboarding's answer (an amount for each kind they hold) as holdings: one each, named for the kind. */
export function holdingsFromAnswer(answer: unknown): Holding[] {
  if (!answer || typeof answer !== 'object' || Array.isArray(answer)) return [];
  const amounts = answer as Record<string, unknown>;
  return STARTING_ASSETS.flatMap((a) => {
    const n = Math.abs(Number(amounts[a.id]));
    return Number.isFinite(n) && n > 0
      ? [
          {
            ref: `start:${a.id}`,
            label: a.label,
            provider: '',
            kind: a.id,
            balance: Math.round(n),
          },
        ]
      : [];
  });
}

/**
 * What kind of thing an account is, from its name and type in any app's words
 * ("S&S ISA", "Equity", "Transaction Account", "Mortgage", "Credit card").
 * The name is read first, since it says more ("Joint ISA" over its type, "Investment").
 */
export function kindFrom(...words: (string | undefined)[]): HoldingKind | null {
  for (const w of words) {
    const s = ` ${(w ?? '').toLowerCase().replace(/[^a-z0-9&]+/g, ' ')} `;
    if (!s.trim()) continue;
    if (/ (lifetime isa|lisa) /.test(s)) return 'lisa';
    if (/ (isa|s&s isa|stocks and shares isa|s s isa) /.test(s) || / isa /.test(s)) return 'isa';
    if (/ (sipp|self invested|personal pension) /.test(s)) return 'sipp';
    if (/ (pension|workplace|nest|auto enrol\w*|retirement) /.test(s)) return 'workplace';
    if (/ (mortgage|home loan|buy to let loan) /.test(s)) return 'mortgage';
    if (/ (credit card|card|loan|overdraft|debt|liability|bnpl) /.test(s)) return 'debt';
    if (/ (property|home|house|flat|real estate) /.test(s)) return 'home';
    if (/ (gia|general|trading|investment\w*|equity|equities|shares|stocks|funds?|brokerage|crypto) /.test(s)) return 'gia';
    if (/ (cash|current|savings?|saver|transaction|bank|easy access|deposit|premium bonds|fixed|notice|account) /.test(s)) return 'cash';
  }
  return null;
}

/** An amount as written in a statement or a spreadsheet: "£45,019.00", "-52.44", "(1,200)", "1.2k". Null when it isn't one. */
export function amountFrom(s: string): number | null {
  let t = s
    .trim()
    .replace(/[£$€\s,]/g, '')
    .replace(/^gbp/i, '');
  if (!t) return null;
  let sign = 1;
  if (/^\(.*\)$/.test(t)) {
    sign = -1;
    t = t.slice(1, -1);
  }
  const k = /k$/i.test(t);
  if (k) t = t.slice(0, -1);
  if (!/^[-+]?\d*\.?\d+$/.test(t)) return null;
  const n = sign * Number(t) * (k ? 1000 : 1);
  return Number.isFinite(n) ? n : null;
}

/** One line of a CSV (quotes and doubled quotes), or of a sheet pasted with tabs. */
function cells(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

const HEADS = {
  name: /^(name|account|account name|asset|description|holding|pot)$/,
  type: /^(type|kind|category|asset type|account type|class|wrapper)$/,
  balance: /^(balance|value|amount|current value|market value|valuation|worth|total)$/,
  provider: /^(provider|institution|platform|bank|with|company)$/,
};
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'account';

export interface Parsed {
  holdings: Holding[];
  /** Lines with a name and an amount whose kind couldn't be told: added as cash, and said so. */
  guessed: string[];
  /** Lines with no amount, or nothing in them, and accounts at nothing. */
  skipped: number;
}

/**
 * A file of accounts, from any app's export or a spreadsheet: CSV or pasted
 * with tabs, with a header row (name, type, balance, provider, in any order
 * and most apps' words) or without one (the name first and the amount last).
 * Accounts at nothing are left out.
 */
export function parseHoldings(text: string): Parsed {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const out: Parsed = { holdings: [], guessed: [], skipped: 0 };
  if (!lines.length) return out;
  const sep = lines[0].includes('\t') ? '\t' : lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
  const head = cells(lines[0], sep).map((h) => h.toLowerCase());
  const col = (re: RegExp) => head.findIndex((h) => re.test(h));
  const at = {
    name: col(HEADS.name),
    type: col(HEADS.type),
    balance: col(HEADS.balance),
    provider: col(HEADS.provider),
  };
  const hasHead = at.balance >= 0 && (at.name >= 0 || at.type >= 0);
  const seen = new Map<string, number>();
  for (const line of hasHead ? lines.slice(1) : lines) {
    const c = cells(line, sep);
    let name: string;
    let type = '';
    let provider = '';
    let amount: number | null;
    if (hasHead) {
      name = (at.name >= 0 ? c[at.name] : '') || (at.type >= 0 ? c[at.type] : '') || '';
      type = at.type >= 0 ? (c[at.type] ?? '') : '';
      provider = at.provider >= 0 ? (c[at.provider] ?? '') : '';
      amount = amountFrom(c[at.balance] ?? '');
    } else {
      const last = [...c].reverse().findIndex((x) => amountFrom(x) !== null);
      amount = last >= 0 ? amountFrom(c[c.length - 1 - last]) : null;
      const words = c.filter((x, i) => x && i !== c.length - 1 - last && amountFrom(x) === null);
      name = words[0] ?? '';
      type = words.slice(1).join(' ');
    }
    name = name.slice(0, 80);
    if (!name || amount === null || amount === 0) {
      out.skipped++;
      continue;
    }
    let kind = kindFrom(name, type);
    if (!kind) {
      kind = amount < 0 ? 'debt' : 'cash';
      out.guessed.push(name);
    }
    const key = `file:${slug(`${provider} ${name}`)}`;
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    out.holdings.push({
      ref: n > 1 ? `${key}-${n}` : key,
      label: name,
      provider: provider.slice(0, 60),
      kind,
      balance: Math.round(Math.abs(amount) * 100) / 100,
    });
  }
  return out;
}

/** A plan's debts, for a plan saved before it had any. */
export const debtsOf = (p: PlanDoc): Debt[] => p.debts ?? [];

/**
 * The plan with these holdings in it: each updates the pot or debt with its
 * ref (its balance, with a month's history kept), or is added as a new one
 * for the first adult; homes set the home's value and mortgages what's left
 * on it, added up. What a member typed about a pot (its charges, what they pay
 * in, its label once renamed) is kept.
 */
export function withHoldings(p: PlanDoc, holdings: Holding[], source: 'manual' | 'live', today: Date = new Date()): PlanDoc {
  const iso = today.toISOString();
  const month = iso.slice(0, 7);
  const personId = p.people.find((x) => !x.child)?.id ?? 'p1';
  const pots = [...p.pots];
  const debts = [...debtsOf(p)];
  const home = { ...p.home };
  const homes = holdings.filter((h) => h.kind === 'home');
  const mortgages = holdings.filter((h) => h.kind === 'mortgage');
  if (homes.length) home.value = Math.round(homes.reduce((s, h) => s + h.balance, 0));
  if (mortgages.length) home.mortgage = Math.round(mortgages.reduce((s, h) => s + h.balance, 0));
  for (const h of holdings) {
    if (isPotKind(h.kind)) {
      const i = pots.findIndex((x) => x.ref === h.ref);
      const old = i >= 0 ? pots[i] : undefined;
      const pot: Pot = {
        id: old?.id ?? `pot_${slug(h.ref)}`,
        personId: old?.personId ?? personId,
        label: old?.label ?? h.label,
        provider: old?.provider ?? h.provider,
        kind: old?.kind ?? h.kind,
        balance: h.balance,
        contribution: old?.contribution ?? 0,
        feePct: old?.feePct ?? (h.kind === 'cash' ? 0 : 0.5),
        updatedAt: iso,
        source,
        history: [...(old?.history ?? []).filter((x) => x.date.slice(0, 7) !== month), { date: iso, balance: h.balance }],
        ref: h.ref,
      };
      if (i >= 0) pots[i] = pot;
      else pots.push(pot);
    } else if (h.kind === 'debt') {
      const i = debts.findIndex((x) => x.ref === h.ref);
      const debt: Debt = {
        id: debts[i]?.id ?? `debt_${slug(h.ref)}`,
        label: debts[i]?.label ?? h.label,
        provider: h.provider,
        balance: h.balance,
        updatedAt: iso,
        source,
        ref: h.ref,
      };
      if (i >= 0) debts[i] = debt;
      else debts.push(debt);
    }
  }
  return { ...p, pots, debts, home };
}

/** What an import or a sync did, in words: "Added 3 accounts and updated 2". */
export function importLine(before: PlanDoc, holdings: Holding[]): string {
  const known = new Set([...before.pots.map((x) => x.ref), ...debtsOf(before).map((x) => x.ref)].filter(Boolean));
  const listed = holdings.filter((h) => h.kind !== 'home' && h.kind !== 'mortgage');
  const updated = listed.filter((h) => known.has(h.ref)).length;
  const added = listed.length - updated;
  const n = (k: number) => `${k} account${k === 1 ? '' : 's'}`;
  const parts = [
    added ? `added ${n(added)}` : '',
    updated ? `updated ${updated === listed.length && !added ? n(updated) : updated}` : '',
    holdings.some((h) => h.kind === 'home' || h.kind === 'mortgage') ? 'set your home' : '',
  ].filter(Boolean);
  if (!parts.length) return 'Nothing to add.';
  const s = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0];
  return `${s[0].toUpperCase()}${s.slice(1)}.`;
}

/** The kinds a set of holdings covers, for analytics: kinds only, never a name or an amount. */
export const kindsOf = (holdings: Holding[]) => [...new Set(holdings.map((h) => h.kind))].sort().join('+') || 'none';
