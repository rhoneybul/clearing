/** Clearing's planning engine (src/lib/finance/). Plain Node: npm test. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { allowanceRows, left, nextThings } from '../src/lib/finance/allowances';
import { compareOrders, move } from '../src/lib/finance/drawdown';
import { emptyPlan, expenseIn, samplePlan, type PlanDoc } from '../src/lib/finance/plan';
import { lastsToAge, project, successRate } from '../src/lib/finance/project';
import { daysToTaxYearEnd, inheritanceTax, personalAllowanceFor, taxFor, trapFix } from '../src/lib/finance/tax';
import { costOfInvesting, fiProgress, lagging, netWorth } from '../src/lib/finance/wealth';
import { applyChanges, whatIfName } from '../src/lib/finance/whatif';

const TODAY = new Date('2026-12-03T09:00:00Z');
const near = (a: number, b: number, by = 1) => assert.ok(Math.abs(a - b) <= by, `${a} is not within ${by} of ${b}`);

test('income tax and NI on a £50,000 salary, 2025/26', () => {
  const t = taxFor({ salary: 50_000 });
  near(t.incomeTax, 7_486);
  near(t.nationalInsurance, 2_994.4);
  assert.equal(t.inTrap, false);
});

test('the personal allowance tapers away between £100,000 and £125,140', () => {
  assert.equal(personalAllowanceFor(100_000), 12_570);
  assert.equal(personalAllowanceFor(110_000), 7_570);
  assert.equal(personalAllowanceFor(125_140), 0);
  const t = taxFor({ salary: 108_000 });
  assert.equal(t.inTrap, true);
  near(t.marginalRate, 0.62, 0.001);
});

test('salary sacrifice brings £108,000 out of the trap and saves tax and NI', () => {
  const fix = trapFix({ salary: 108_000 });
  assert.ok(fix);
  assert.equal(fix.sacrifice, 8_000);
  // 60% income tax plus 2% NI on £8,000.
  near(fix.saves, 4_960, 5);
  assert.equal(trapFix({ salary: 60_000 }), null);
});

test('dividends and savings use their allowances first', () => {
  assert.equal(taxFor({ salary: 30_000, dividends: 500, savingsInterest: 1_000 }).dividendTax, 0);
  assert.equal(taxFor({ salary: 30_000, dividends: 1_500 }).dividendTax, 87.5);
  assert.equal(taxFor({ salary: 30_000, savingsInterest: 1_000 }).incomeTax, taxFor({ salary: 30_000 }).incomeTax);
});

test('inheritance tax above both nil-rate bands', () => {
  assert.equal(inheritanceTax(400_000, true), 0);
  assert.equal(inheritanceTax(600_000, true), 40_000);
  assert.equal(inheritanceTax(600_000, false), 110_000);
});

test('days to 5 April', () => {
  assert.equal(daysToTaxYearEnd(new Date('2026-12-03T12:00:00Z')), 123);
  assert.equal(daysToTaxYearEnd(new Date('2027-04-05T12:00:00Z')), 0);
});

test('an expense linked to an event moves with it', () => {
  const p = samplePlan(TODAY);
  p.expenses.push({ id: 'e', label: 'Trip', amount: 5_000, kind: 'goal', fromYear: 2030, toYear: 2031, eventId: 'retire:p1' });
  // Tom retires at 65 in 2047: the two-year expense follows.
  assert.equal(expenseIn(p, p.expenses.at(-1)!, 2030), 0);
  assert.equal(expenseIn(p, p.expenses.at(-1)!, 2047), 5_000);
  assert.equal(expenseIn(p, p.expenses.at(-1)!, 2048), 5_000);
  assert.equal(expenseIn(p, p.expenses.at(-1)!, 2049), 0);
  // A car every 8 years from 2028.
  const car = p.expenses.find((e) => e.id === 'exp_4')!;
  assert.equal(expenseIn(p, car, 2028), 25_000);
  assert.equal(expenseIn(p, car, 2029), 0);
  assert.equal(expenseIn(p, car, 2036), 25_000);
});

test('the sample plan runs to 100 and lasts', () => {
  const p = samplePlan(TODAY);
  const proj = project(p, { today: TODAY });
  assert.equal(proj.rows[0].year, 2026);
  // Sarah is two years younger: the plan runs to her 100th.
  assert.equal(proj.rows.at(-1)!.year, 2026 - 42 + 100);
  assert.equal(proj.firstShortfall, undefined);
  assert.equal(lastsToAge(p, proj), 100);
  assert.ok(proj.lifetimeTax > 0);
});

test('an empty plan with spending and nothing else runs short', () => {
  const p = emptyPlan(TODAY, ['Jo'], [50]);
  p.expenses.push({ id: 'x', label: 'Living', amount: 30_000, kind: 'living' });
  const proj = project(p, { today: TODAY });
  assert.equal(proj.firstShortfall?.year, 2026);
  assert.ok(proj.shortfallYears.length > 0);
});

test('retiring at 57 with a crash lowers the success rate', () => {
  const base = samplePlan(TODAY);
  const whatIf = applyChanges(base, ['retire-57', 'crash-30'], TODAY);
  assert.equal(whatIf.people[0].retireAge, 57);
  assert.equal(whatIf.crashes[0].year, 2026 - 44 + 57);
  assert.equal(base.people[0].retireAge, 65, 'the base plan is untouched');
  const a = successRate(base, 120, { today: TODAY });
  const b = successRate(whatIf, 120, { today: TODAY });
  assert.ok(a >= b, `${a} < ${b}`);
  assert.equal(whatIfName(['retire-57', 'crash-30']), 'Retire at 57 and a 30% crash');
});

test('the success rate is the same each time it is worked out', () => {
  const p = samplePlan(TODAY);
  assert.equal(successRate(p, 60, { today: TODAY }), successRate(p, 60, { today: TODAY }));
});

test('a career break pauses the salary and picks it up again', () => {
  const p = applyChanges(samplePlan(TODAY), ['career-break'], TODAY);
  const rows = project(p, { today: TODAY }).rows;
  assert.equal(rows.find((r) => r.year === 2027)!.salary, 52_000);
  assert.equal(rows.find((r) => r.year === 2029)!.salary, 160_000);
});

test('drawdown orders are compared on lifetime tax', () => {
  const p = samplePlan(TODAY);
  const c = compareOrders(p, TODAY);
  for (const r of [c.mine, c.pensionsFirst, c.isasFirst]) assert.ok(r.lifetimeTax > 0);
  assert.deepEqual(move(['a', 'b', 'c'], 'b', -1), ['b', 'a', 'c']);
  assert.deepEqual(move(['a', 'b', 'c'], 'a', -1), ['a', 'b', 'c']);
});

test('the wealth numbers and the lagging pot', () => {
  const p = samplePlan(TODAY);
  assert.equal(netWorth(p), 810_100 + 24_000 + 520_000 - 150_000);
  near(fiProgress(p)!, 810_100 / (54_000 * 25), 0.001);
  assert.ok(costOfInvesting(p)! > 0.003 && costOfInvesting(p)! < 0.006);
  const lag = lagging(p, TODAY);
  assert.deepEqual(
    lag.map((l) => l.pot.provider),
    ['Scottish Widows'],
  );
});

test('allowances and the next things to do', () => {
  const p: PlanDoc = samplePlan(TODAY);
  const isa = allowanceRows(p, 'p1').find((r) => r.id === 'isa')!;
  assert.equal(left(isa), 6_000);
  const pension = allowanceRows(p, 'p1').find((r) => r.id === 'pension')!;
  assert.equal(left(pension), 60_000 - 22_800 + 71_000);
  const labels = nextThings(p, TODAY).map((n) => n.label);
  assert.ok(labels.includes('Use £6,000 more ISA (Tom)'));
  assert.ok(labels.includes('Check salary sacrifice'));
});

test('a first plan from onboarding’s answers', async () => {
  const { planFromAnswers } = await import('../src/lib/finance/start');
  const p = planFromAnswers({ household: 'partner', age: '50', retire: '57' }, 'Tom Smith', TODAY);
  assert.deepEqual(p.people.map((x) => x.name), ['Tom', 'Your partner']);
  assert.equal(p.people[0].born, 1976);
  assert.equal(p.people[0].retireAge, 57);
  assert.equal(planFromAnswers({}, '', TODAY).people.length, 1);
});

test('a typed balance joins the history, one a month', async () => {
  const { withBalance, typedAmount } = await import('../src/lib/finance/edit');
  const p = samplePlan(TODAY);
  const q = withBalance(withBalance(p, 'pot_1', 300_000, TODAY), 'pot_1', 301_000, TODAY);
  const pot = q.pots.find((x) => x.id === 'pot_1')!;
  assert.equal(pot.balance, 301_000);
  assert.equal(pot.history.filter((h) => h.date.startsWith('2026-12')).length, 1);
  assert.equal(p.pots[0].balance, 312_400, 'the plan given is untouched');
  assert.equal(typedAmount('£12,500'), 12_500);
  assert.equal(typedAmount(''), null);
});
