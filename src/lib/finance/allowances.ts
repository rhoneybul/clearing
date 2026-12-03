/**
 * The tax allowance tracker: what each adult has used of this tax year's
 * ISA, Lifetime ISA, pension and capital gains allowances, what's left
 * before 5 April, and the next things worth doing. Plain functions, tested
 * in Node.
 */
import { adults, type AllowanceUse, type PlanDoc } from './plan';
import { RULES, daysToTaxYearEnd, taxFor, trapFix } from './tax';

export interface AllowanceRow {
  id: keyof AllowanceUse;
  label: string;
  used: number;
  limit: number;
  /** Extra room on top: carry forward for pensions. */
  extra?: number;
  note?: string;
}

export function allowanceRows(p: PlanDoc, personId: string): AllowanceRow[] {
  const u = p.allowances[personId] ?? {};
  return [
    { id: 'isa', label: 'ISA', used: u.isa ?? 0, limit: RULES.isaAllowance, note: 'Every ISA together, the Lifetime ISA included.' },
    { id: 'lisa', label: 'Lifetime ISA', used: u.lisa ?? 0, limit: RULES.lisaAllowance, note: 'A 25% bonus on what goes in, inside the £20,000.' },
    { id: 'pension', label: 'Pension annual allowance', used: u.pension ?? 0, limit: RULES.pensionAnnualAllowance, extra: u.carryForward ?? 0, note: 'Plus unused allowance from the last three years (carry forward).' },
    { id: 'cgt', label: 'Capital gains exemption', used: u.cgt ?? 0, limit: RULES.cgtExempt, note: 'Bed and ISA uses it: sell, and buy back inside the ISA.' },
    { id: 'dividends', label: 'Dividend allowance', used: u.dividends ?? 0, limit: RULES.dividend.allowance },
  ];
}

export const left = (r: AllowanceRow) => Math.max(0, r.limit + (r.extra ?? 0) - r.used);

export interface NextThing {
  id: string;
  label: string;
  /** Where it opens. */
  href: string;
}

/** The next things worth doing this tax year, for Home's chips: the ISA left, Bed and ISA, the trap, the lagging pot. */
export function nextThings(p: PlanDoc, today: Date = new Date()): NextThing[] {
  const out: NextThing[] = [];
  for (const a of adults(p)) {
    const rows = allowanceRows(p, a.id);
    const isa = left(rows.find((r) => r.id === 'isa')!);
    const cgt = left(rows.find((r) => r.id === 'cgt')!);
    const two = adults(p).length > 1;
    if (isa > 0 && isa < RULES.isaAllowance) out.push({ id: `isa:${a.id}`, label: `Use ${money0(isa)} more ISA${two ? ` (${a.name})` : ''}`, href: '/tax' });
    if (cgt === RULES.cgtExempt && p.pots.some((x) => x.personId === a.id && x.kind === 'gia')) out.push({ id: `bed:${a.id}`, label: `Bed and ISA ${money0(cgt)}`, href: '/tax' });
    const fix = trapFix(p.taxDetail[a.id] ?? {});
    if (fix) out.push({ id: `trap:${a.id}`, label: 'Check salary sacrifice', href: '/tax?view=position' });
  }
  if (daysToTaxYearEnd(today) <= 120 && !out.length) out.push({ id: 'review', label: 'Review this tax year', href: '/tax' });
  return out;
}

const money0 = (n: number) => `£${Math.round(n).toLocaleString('en-GB')}`;

/** A person's tax this year from the detail they gave (else their salaries in the plan). */
export function taxThisYear(p: PlanDoc, personId: string) {
  const d = p.taxDetail[personId] ?? { salary: p.incomes.filter((i) => i.personId === personId && i.kind === 'salary').reduce((s, i) => s + i.amount, 0) };
  return { detail: d, result: taxFor(d), fix: trapFix(d) };
}
