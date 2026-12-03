/** Onboarding's engine (src/lib/onboarding.ts) and the app's steps (`ONBOARDING` in src/lib/progression.ts). Plain Node. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { onboardingAnswers, onboardingLine } from '../src/lib/activity';
import { SEARCH_SHOWN, answerProperties, asksAtOpen, dotsAt, endOf, freshWaiting, mergedRecord, moreLine, offered, positionOf, searched, skipProperties, stepAfter, stepBefore, stepById, stepsFor, toggled, typedDate, WAITING_HOURS, type Answers } from '../src/lib/onboarding';
import { HOW_THEY_LEFT, ONBOARDING, weekTime } from '../src/lib/progression';

const ids = (a: Answers) => stepsFor(ONBOARDING, a).map((s) => s.id);
const step = (id: string) => stepById(ONBOARDING, id)!;

test('the steps: unique ids, the opening first with the key value as a question, the end last', () => {
  const all = ONBOARDING.steps.map((s) => s.id);
  assert.equal(new Set(all).size, all.length);
  assert.equal(ONBOARDING.steps[0].kind, 'hello');
  assert.equal(ONBOARDING.steps.at(-1)!.kind, 'ready');
  assert.ok(ONBOARDING.hello.lines.length >= 1 && ONBOARDING.hello.lines[0].endsWith('?'));
  for (const s of ONBOARDING.steps) if (['choice', 'multi', 'grid'].includes(s.kind)) assert.ok(s.options?.length, `${s.id} has options`);
  for (const s of ONBOARDING.steps.filter((x) => x.kind === 'measure')) assert.ok(s.measure, `${s.id} says what it measures`);
  for (const s of ONBOARDING.steps.filter((x) => x.kind === 'commit')) assert.ok(s.commit, `${s.id} says its choices`);
});

test('the questions are who they are and what they have: no “What are you here for”, nothing about how organised they are', () => {
  assert.deepEqual(ids({}), ['hello', 'household', 'age', 'retire', 'assets', 'ready']);
  assert.ok(!ONBOARDING.steps.some((s) => s.kind === 'grid'), 'no “What are you here for” (the owner took it out)');
  assert.equal(ONBOARDING.landing({}), null);
  const p = ONBOARDING.profile!({ goal: '  Walk the coast path  ' });
  assert.equal(p.goal, 'Walk the coast path');
  assert.deepEqual(ONBOARDING.profile!({}), {});
});

test('what they have: an amount for each kind, never an amount sent to analytics', () => {
  const s = step('assets');
  assert.equal(s.kind, 'amounts');
  assert.ok(s.amounts!.some((x) => x.id === 'isa') && s.amounts!.some((x) => x.id === 'mortgage'));
  assert.deepEqual(answerProperties(s, { isa: 45019, cash: 2000, workplace: 0 }), { step: 'assets', answer: 'cash+isa', count: 2 });
});

test('steps walk forward and back, and the dots count only the questions', () => {
  const path = ids({});
  assert.equal(stepAfter(ONBOARDING, path[0], {})!.id, path[1]);
  assert.equal(stepBefore(ONBOARDING, path[1], {})!.id, path[0]);
  assert.equal(stepBefore(ONBOARDING, path[0], {}), null);
  assert.deepEqual(dotsAt(ONBOARDING, path[1], {}), { at: 0, of: path.length - 2 });
  assert.equal(positionOf(ONBOARDING, path[0]), 1);
});

test('analytics hears ids and enums, never a date, a number measured or anything typed', () => {
  const choice = { id: 'c', kind: 'choice', title: 'C' } as const;
  assert.deepEqual(answerProperties(choice, 'a'), { step: 'c', answer: 'a' });
  assert.deepEqual(answerProperties({ ...choice, kind: 'grid' }, ['a', 'b']), { step: 'c', answer: 'a+b', count: 2 });
  assert.deepEqual(answerProperties({ ...choice, kind: 'commit' }, { days: 3, minutes: 30 }), { step: 'c', days: 3, minutes: 30 });
  assert.deepEqual(answerProperties({ ...choice, count: () => ({ goal: 'tour' }) }, 'secret-id'), { step: 'c', goal: 'tour' });
  for (const kind of ['date', 'measure', 'text', 'notify', 'why'] as const) assert.deepEqual(answerProperties({ ...choice, kind }, kind === 'measure' ? 42 : 'words'), { step: 'c' });
  assert.deepEqual(skipProperties('notify', { nativeEvent: {} }), { step: 'notify' });
  assert.deepEqual(skipProperties('notify', 'refused'), { step: 'notify', reason: 'refused' });
  for (const s of ONBOARDING.steps.filter((x) => x.kind === 'text')) assert.deepEqual(answerProperties(s, 'my words'), { step: s.id });
});

test('options can be offered on the answers; a grid or multi keeps their order, and none clears the rest', () => {
  const options = [{ id: 'none', label: 'None' }, { id: 'a', label: 'A' }, { id: 'b', label: 'B', when: (x: Answers) => x.show === 'yes' }];
  assert.deepEqual(offered(options, {}).map((o) => o.id), ['none', 'a']);
  assert.deepEqual(offered(options, { show: 'yes' }).map((o) => o.id), ['none', 'a', 'b']);
  assert.deepEqual(toggled(options, ['b'], 'a', 'none'), ['a', 'b']);
  assert.deepEqual(toggled(options, ['a'], 'none', 'none'), ['none']);
});

test('who is asked at open: a member who hasn’t opened it and has no program; never the team; signed out once a device', () => {
  assert.equal(asksAtOpen({ role: 'member', record: null, hasProgram: false, deviceSeen: true }), true);
  assert.equal(asksAtOpen({ role: 'member', record: { answers: {}, seenAt: 'x' }, hasProgram: false, deviceSeen: false }), false);
  assert.equal(asksAtOpen({ role: 'member', record: null, hasProgram: true, deviceSeen: false }), false);
  assert.equal(asksAtOpen({ role: 'owner', record: null, hasProgram: false, deviceSeen: false }), false);
  assert.equal(asksAtOpen({ role: 'coach', record: null, hasProgram: false, deviceSeen: false }), false);
  assert.equal(asksAtOpen({ role: null, record: null, hasProgram: false, deviceSeen: false }), true);
  assert.equal(asksAtOpen({ role: null, record: null, hasProgram: false, deviceSeen: true }), false);
});

test('answers given signed out wait a day for an account; the record keeps the first time it was opened', () => {
  const now = new Date('2026-11-25T12:00:00Z');
  const at = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString();
  assert.equal(freshWaiting({ answers: { a: 'x' }, start: true, at: at(2) }, now)?.start, true);
  assert.equal(freshWaiting({ answers: {}, at: at(WAITING_HOURS + 1) }, now), null);
  assert.equal(freshWaiting(null, now), null);
  assert.deepEqual(mergedRecord({ answers: { a: '1' }, seenAt: 's' }, { answers: { b: '2' }, seenAt: 't', finishedAt: 'f', how: 'build' }), { answers: { a: '1', b: '2' }, seenAt: 's', finishedAt: 'f', how: 'build' });
});

test('a typed date is real and in the future', () => {
  const today = new Date('2026-11-25T00:00:00Z');
  assert.deepEqual(typedDate('14', '2', '2027', today), { iso: '2027-02-14' });
  assert.ok('problem' in typedDate('31', '4', '2027', today));
  assert.ok('problem' in typedDate('1', '1', '2020', today));
});

test('the end says what they start from, from their answers', () => {
  const card = ONBOARDING.ready({ household: 'me', retire: '60', assets: { isa: 45000, cash: 5000, home: 300000, mortgage: 200000 } });
  assert.equal(card.title, '£150,000 to start from');
  assert.ok(card.facts.includes('Stopping work: at 60'));
  assert.equal(ONBOARDING.ready({}).title, 'Your plan, ready to fill in');
  assert.ok(card.action && card.actionSignedOut);
  assert.equal(weekTime(4 * 45), 'About 3 hours a week');
  for (const how of ['build', 'later', 'account']) assert.ok(HOW_THEY_LEFT[how], how);
});

test('the dashboard reads the answers back in words', () => {
  const r = { answers: { household: 'partner', retire: '57', assets: { isa: 45019, cash: 0 } }, finishedAt: 'x', how: 'build' };
  const qa = onboardingAnswers(r);
  assert.equal(qa.find((x) => x.question === 'What do you have?')?.answer, 'Stocks and Shares ISAs £45,019');
  assert.equal(qa.find((x) => x.question === 'Who’s in your plan?')?.answer, 'Me and my partner');
  assert.equal(qa.find((x) => x.question === 'When would you like to stop working?')?.answer, 'At 57');
  assert.equal(onboardingLine(r), 'Started.');
});

test('a searchable list shows its first rows and says how many more there are to search for', () => {
  const options = Array.from({ length: 12 }, (_, i) => ({ id: `o${i}`, label: `Option ${i}`, line: i === 11 ? 'the far one' : undefined }));
  const first = searched(options, '');
  assert.equal(first.shown.length, SEARCH_SHOWN);
  assert.equal(first.more, 12 - SEARCH_SHOWN);
  assert.deepEqual(searched(options, 'far').shown.map((o) => o.id), ['o11']);
  assert.equal(searched(options, 'far').more, 0);
  assert.equal(searched(options.slice(0, 3), '').more, 0);
  assert.equal(moreLine(4, 'places'), '4 more places: search to find them');
  assert.equal(moreLine(4), '4 more: search to find them');
});

test('sign-up with answers waiting says the plan is built once they’re in', () => {
  assert.match(ONBOARDING.signUpLine!({}), /built from your answers/);
});

test('the end leads where the app says: a path, one worked out from the answers, or home', () => {
  assert.equal(endOf({}, {}), '/home');
  assert.equal(endOf({ end: '/program' }, {}), '/program');
  const byAnswer = { end: (a: Answers) => (a.level === 'test' ? '/level-test' : '/home') };
  assert.equal(endOf(byAnswer, { level: 'test' }), '/level-test');
  assert.equal(endOf(byAnswer, { level: 'b1' }), '/home');
  assert.match(endOf(ONBOARDING, {}), /^\//, 'the template’s own end is a path');
});
