/**
 * What-ifs and stress tests: each starts as a copy of the base plan with one
 * or more changes made to it, and is then the member's own to change (a
 * what-if has its own Details, Timeline and Plan). The changes on offer are
 * the ones the subject research says people test: retiring early, a crash,
 * a career break, moving house, a partner retiring earlier, spending less.
 * Plain functions, tested in Node.
 */
import { adults, thisYear, type PlanDoc } from './plan';

export type ChangeId = 'retire-57' | 'crash-30' | 'career-break' | 'move-house' | 'partner-60' | 'spend-less' | 'retire-later';

export interface Change {
  id: ChangeId;
  label: string;
  /** In a line, what it does to the plan. */
  line: string;
  /** Only where the plan has two adults. */
  needsPartner?: boolean;
}

export const CHANGES: Change[] = [
  { id: 'retire-57', label: 'Retire at 57', line: 'The first adult stops work at 57, the earliest a pension can pay from April 2028.' },
  { id: 'crash-30', label: 'A 30% crash', line: 'Markets fall 30% in the first year of retirement, when it does most harm.' },
  { id: 'career-break', label: 'A career break', line: 'Two years with no salary for the first adult, starting next year.' },
  { id: 'move-house', label: 'Move house', line: '£60,000 of moving costs and a bigger mortgage in three years.' },
  { id: 'partner-60', label: 'Partner retires at 60', line: 'The second adult stops work at 60.', needsPartner: true },
  { id: 'spend-less', label: 'Spend £4,000 less', line: '£4,000 a year less living spending, for life.' },
  { id: 'retire-later', label: 'Work one more year', line: 'The first adult retires a year later than planned.' },
];

export const changeById = (id: string) => CHANGES.find((c) => c.id === id);

const copy = (p: PlanDoc): PlanDoc => JSON.parse(JSON.stringify(p));

/** The base plan with the changes made, in order. */
export function applyChanges(base: PlanDoc, ids: string[], today: Date = new Date()): PlanDoc {
  const p = copy(base);
  const [first, second] = adults(p);
  const y = thisYear(today);
  for (const id of ids) {
    if (id === 'retire-57' && first) first.retireAge = 57;
    if (id === 'retire-later' && first) first.retireAge += 1;
    if (id === 'partner-60' && second) second.retireAge = 60;
    if (id === 'crash-30' && first) p.crashes.push({ year: Math.max(y, first.born + first.retireAge), drop: 0.3 });
    if (id === 'career-break' && first) {
      const age = y + 1 - first.born;
      for (const inc of p.incomes.filter((i) => i.personId === first.id && i.kind === 'salary')) {
        // The salary pauses for two years and picks up again.
        p.incomes.push({ ...inc, id: `${inc.id}_after`, fromAge: age + 2 });
        inc.toAge = age - 1;
      }
    }
    if (id === 'move-house') {
      p.expenses.push({ id: 'exp_move', label: 'Moving costs', amount: 60_000, kind: 'goal', fromYear: y + 3, toYear: y + 3 });
      p.expenses.push({ id: 'exp_bigger_mortgage', label: 'Bigger mortgage', amount: 6_000, kind: 'mortgage', fromYear: y + 3, toYear: y + 3 + 20 });
      p.home.value += 150_000;
      p.home.mortgage += 100_000;
    }
    if (id === 'spend-less') {
      const living = p.expenses.find((e) => e.kind === 'living');
      if (living) living.amount = Math.max(0, living.amount - 4_000);
    }
  }
  return p;
}

/** A what-if's name from its changes: "Retire at 57 and a 30% crash". */
export function whatIfName(ids: string[]): string {
  const labels = ids.map((id) => changeById(id)?.label).filter(Boolean) as string[];
  if (!labels.length) return 'My what-if';
  const lower = labels.map((l, i) => (i ? l.charAt(0).toLowerCase() + l.slice(1) : l));
  return lower.length === 1 ? lower[0] : `${lower.slice(0, -1).join(', ')} and ${lower[lower.length - 1]}`;
}
