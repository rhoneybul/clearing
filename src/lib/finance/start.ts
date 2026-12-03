/**
 * A member's first base plan, from their onboarding answers: who's in it,
 * their age and when they'd like to stop working. Everything else they add
 * (src/app/plan.tsx, src/app/wealth.tsx). Plain data, tested in Node.
 */
import type { Answers } from '../onboarding';
import { emptyPlan, type PlanDoc } from './plan';

export function planFromAnswers(answers: Answers, name: string, today: Date = new Date()): PlanDoc {
  const age = Number(answers.age) || 45;
  const partner = answers.household === 'partner';
  const first = name.trim().split(/\s+/)[0] || 'You';
  const p = emptyPlan(today, partner ? [first, 'Your partner'] : [first], partner ? [age, age] : [age]);
  const retire = Number(answers.retire);
  if (retire) for (const x of p.people) x.retireAge = Math.max(retire, age);
  if (typeof answers.goal === 'string' && answers.goal.trim()) p.goal = answers.goal.trim().slice(0, 200);
  return p;
}
