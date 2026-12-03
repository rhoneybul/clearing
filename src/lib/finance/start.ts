/**
 * A member's first base plan, from their onboarding answers: who's in it,
 * their age, when they'd like to stop working and what they have (a pot for
 * each kind they hold, the home and its mortgage, cards and loans). Everything else they add
 * (src/app/plan.tsx, src/app/wealth.tsx). Plain data, tested in Node.
 */
import type { Answers } from '../onboarding';
import { holdingsFromAnswer, withHoldings } from './accounts';
import { emptyPlan, type PlanDoc } from './plan';

export function planFromAnswers(answers: Answers, name: string, today: Date = new Date()): PlanDoc {
  const age = Number(answers.age) || 45;
  const partner = answers.household === 'partner';
  const first = name.trim().split(/\s+/)[0] || 'You';
  const p = emptyPlan(today, partner ? [first, 'Your partner'] : [first], partner ? [age, age] : [age]);
  const retire = Number(answers.retire);
  if (retire) for (const x of p.people) x.retireAge = Math.max(retire, age);
  if (typeof answers.goal === 'string' && answers.goal.trim()) p.goal = answers.goal.trim().slice(0, 200);
  const held = holdingsFromAnswer(answers.assets);
  return held.length ? withHoldings(p, held, 'manual', today) : p;
}
