/**
 * The progression: where someone starts, the levels they move through, the
 * skills in each, and the library. This is the product's coaching method made
 * into data: replace every word here with the coach's own (fohm-scaffold's
 * new-app skill says how, and deletes the line below once it's yours). Plain data and
 * logic, tested in Node (tests/progression.test.ts).
 */

import { APP } from './brand';
import type { Answers, Onboarding, StepOption, WhyRow } from './onboarding';
import { creditLine, firstShown, type CreditedPhoto } from './photos';
import { STARTING_ASSETS, holdingsFromAnswer } from './finance/accounts';
import { money } from './finance/plan';

export interface Skill {
  id: string;
  title: string;
  /** Why it matters, in plain words. */
  why: string;
  /** What to do. */
  drills: string[];
  /** Photos of it, best first: open licence and credit each (src/lib/photos.ts); the first that may be shown leads Home's Up next. */
  photos?: CreditedPhoto[];
}

export interface Level {
  id: string;
  title: string;
  summary: string;
  skills: Skill[];
}

/**
 * Clearing's method: the order a planner puts a household's money in. Know
 * every pot first, then use what the tax system gives, then a plan to 100
 * that's been tested. Ids are stored on accounts and progress: never rename
 * one that's in use.
 */
export const LEVELS: Level[] = [
  {
    id: 'gather',
    title: 'Everything in one place',
    summary: 'Every pension, ISA and savings account, with what each is worth and what it costs.',
    skills: [
      { id: 'gather-pots', title: 'Add every pot', why: 'Old workplace pensions are easy to lose: you can’t plan with money you’ve forgotten.', drills: ['Add each pension, ISA and savings account on Wealth', 'Look up lost pensions with the government’s Pension Tracing Service'] },
      { id: 'gather-charges', title: 'Know what each costs', why: 'A charge of 1% a year against 0.3% is a large sum over twenty years.', drills: ['Type in each pot’s fund and platform charge', 'Check the lagging pots on Wealth'] },
      { id: 'gather-cash', title: 'Cash for the unexpected', why: 'A few months’ spending in cash keeps you from selling investments at a bad time.', drills: ['Add your cash savings', 'Aim for three to six months of spending'] },
    ],
  },
  {
    id: 'allowances',
    title: 'Use what the tax system gives',
    summary: 'The ISA allowance, pension tax relief and the traps around £100,000.',
    skills: [
      { id: 'allowances-isa', title: 'Use your ISA allowance', why: '£20,000 a year each grows and comes out free of tax.', drills: ['Check what’s left on Tax before 5 April', 'Bed and ISA what sits outside one'] },
      { id: 'allowances-pension', title: 'Get the pension tax relief', why: 'Relief at your highest rate, and salary sacrifice saves National Insurance too.', drills: ['Check your exact tax position on Tax', 'Ask your employer about salary sacrifice'] },
      { id: 'allowances-consolidate', title: 'Bring costly pots together', why: 'Fewer pots on lower charges are easier to run and cheaper to hold.', drills: ['See what moving a lagging pot would add by retirement', 'Check for exit fees or guarantees before you move one'] },
    ],
  },
  {
    id: 'plan',
    title: 'A plan to 100',
    summary: 'Every year ahead, tested against the things that could go wrong.',
    skills: [
      { id: 'plan-base', title: 'Build your base plan', why: 'Your family, incomes, spending and goals, year by year, show whether the money lasts.', drills: ['Fill in Details on Plan', 'Put your goals on the timeline'] },
      { id: 'plan-whatifs', title: 'Test the what-ifs', why: 'Retiring early or a crash in your first year are the risks that matter most.', drills: ['Try Retire at 57 and a 30% crash', 'Compare it side by side with your base plan'] },
      { id: 'plan-drawdown', title: 'Choose your drawdown order', why: 'Which pot pays first can change the tax you pay over a retirement.', drills: ['Compare orders on Drawdown', 'Save the one that costs least'] },
    ],
  },
];

/** Where they are now: each answer points at a level. */
export const ASSESSMENT: { id: string; question: string; answers: { label: string; level: string }[] }[] = [
  {
    id: 'pots',
    question: 'Do you know where every pension and ISA is?',
    answers: [
      { label: 'Not really, there are a few old ones', level: 'gather' },
      { label: 'Yes, and what each one costs', level: 'allowances' },
      { label: 'Yes, they’re all in order', level: 'plan' },
    ],
  },
  {
    id: 'planned',
    question: 'Do you have a plan for when you stop working?',
    answers: [
      { label: 'Not yet', level: 'gather' },
      { label: 'A rough idea', level: 'allowances' },
      { label: 'A spreadsheet I keep up', level: 'plan' },
    ],
  },
];

/** Notes anyone can open, in the method's order. */
export const LIBRARY: { id: string; title: string; kind: 'video' | 'drill' | 'note'; body: string; url?: string }[] = [
  { id: 'welcome', title: 'How Clearing works', kind: 'note', body: 'Gather your pots on Wealth, build your plan on Plan, and test the what-ifs. Every number is in today’s money, and the decisions stay yours.' },
  { id: 'today-money', title: 'Why everything is in today’s money', kind: 'note', body: 'The plan takes inflation out, so £40,000 in 2050 means what £40,000 buys today.' },
  { id: 'not-advice', title: 'What Clearing is, and isn’t', kind: 'note', body: 'Clearing is a planning tool, not financial advice. When you want advice, book a session with a regulated planner.' },
];

export const levelById = (id?: string | null) => LEVELS.find((l) => l.id === id) ?? null;
export const allSkills = () => LEVELS.flatMap((l) => l.skills.map((s) => ({ ...s, levelId: l.id })));
export const skillById = (id?: string | null) => allSkills().find((s) => s.id === id) ?? null;

/** The level the answers point at: the furthest one any answer reaches by majority, earliest level on a tie. */
export function assess(answers: Record<string, string>): string {
  const votes = new Map<string, number>();
  for (const q of ASSESSMENT) {
    const level = q.answers.find((a) => a.label === answers[q.id])?.level;
    if (level) votes.set(level, (votes.get(level) ?? 0) + 1);
  }
  let best = LEVELS[0].id;
  let most = 0;
  for (const l of LEVELS) if ((votes.get(l.id) ?? 0) > most) [best, most] = [l.id, votes.get(l.id)!];
  return best;
}

/**
 * Where someone is now: their current level is the first, from where they
 * started, that still has skills left; next is up to three skills to work on.
 */
export function pathFor(startLevel: string | null | undefined, done: Set<string>) {
  const startIndex = Math.max(0, LEVELS.findIndex((l) => l.id === startLevel));
  const current = LEVELS.slice(startIndex).find((l) => l.skills.some((s) => !done.has(s.id))) ?? null;
  const next = current ? LEVELS.slice(startIndex).flatMap((l) => l.skills).filter((s) => !done.has(s.id)).slice(0, 3) : [];
  const total = LEVELS.slice(startIndex).flatMap((l) => l.skills).length;
  const finished = LEVELS.slice(startIndex).flatMap((l) => l.skills).filter((s) => done.has(s.id)).length;
  return { current, next, total, finished };
}

export const FEEL: Record<1 | 2 | 3, string> = { 1: 'Too hard', 2: 'About right', 3: 'Too easy' };

// ---------------------------------------------------------------------------
// Onboarding: a new member's first open (docs/ONBOARDING.md), drawn by
// src/app/onboarding.tsx from these steps with the engine in
// src/lib/onboarding.ts. Naz's shape: the opening over a photo, the key value
// as a question; straight questions one to a screen; what they're here for,
// which shapes the rest; why it works; the week they can give; and the end:
// where they start, and the way in. Replace the words with the app's own
// (docs/ONBOARDING.md says how; an app with programs ends on one building).
// ---------------------------------------------------------------------------

/** No "what are you here for" step (the owner took it out): everyone is here for the plan. */
export const wantsTraining = (_a: Answers) => true;

export const HOUSEHOLD: StepOption[] = [
  { id: 'me', label: 'Just me' },
  { id: 'partner', label: 'Me and my partner' },
];
export const AGE_BANDS: StepOption[] = [
  { id: '30', label: 'Under 35' },
  { id: '40', label: '35 to 44' },
  { id: '50', label: '45 to 54' },
  { id: '60', label: '55 to 64' },
  { id: '67', label: '65 or over' },
];
export const RETIRE_AGES: StepOption[] = [
  { id: '57', label: 'At 57', line: 'The earliest most pensions can be taken, from 2028' },
  { id: '60', label: 'At 60' },
  { id: '65', label: 'At 65' },
  { id: '67', label: 'At 67', line: 'The state pension age' },
  { id: 'unsure', label: 'I’m not sure yet', line: 'We’ll start at 65, and you can test others' },
];

/** Why it works: the three steps of the method, each in a sentence. */
export function whyRowsFor(_a: Answers): WhyRow[] {
  return [
    { id: 'pots', icon: 'layers', title: 'Every pot in one place', line: 'What each is worth, what it’s grown and what it costs, with the ones lagging behind.' },
    { id: 'years', icon: 'calendar', title: 'Every year ahead', line: 'Income, spending and tax, year by year to 100, in today’s money.' },
    { id: 'whatifs', icon: 'git-branch', title: 'Every what-if', line: 'Retire at 57, a crash, a career break: each tested against your base plan.' },
  ];
}

const OPENING_PHOTO = (() => {
  const p = firstShown(APP.heroPhoto);
  return p ? { url: p.url, credit: creditLine(p), credited: p } : undefined;
})();

/** The answers to the assessment's questions, as `assess` reads them. */
const assessmentOf = (a: Answers): Record<string, string> => Object.fromEntries(ASSESSMENT.filter((q) => typeof a[q.id] === 'string').map((q) => [q.id, a[q.id] as string]));

/** The level the answers start a member at (the first, before they're answered). */
const startingLevel = (a: Answers) => levelById(assess(assessmentOf(a))) ?? LEVELS[0];

/** "About 2 hours a week", "About 90 minutes a week". */
export function weekTime(minutes: number): string {
  if (minutes < 105) return `About ${Math.round(minutes / 15) * 15} minutes a week`;
  const hours = Math.round(minutes / 30) / 2;
  return `About ${hours} hour${hours === 1 ? '' : 's'} a week`;
}

const labelOf = (options: StepOption[], id: unknown) => options.find((o) => o.id === id)?.label;

export const ONBOARDING: Onboarding = {
  hello: {
    lines: ['What if you could see every pot, and every year ahead, on one page?', 'Your ISAs and pensions together, feeding a plan to 100 you can test.', `${APP.name} does the sums a planner would, and the decisions stay yours.`],
    photo: OPENING_PHOTO,
  },
  steps: [
    { id: 'hello', kind: 'hello', title: 'Welcome' },
    { id: 'household', kind: 'choice', title: 'Who’s in your plan?', line: 'A partner’s pensions, allowances and state pension count too.', options: HOUSEHOLD },
    { id: 'age', kind: 'choice', title: 'How old are you?', line: 'The plan runs year by year from here to 100.', options: AGE_BANDS },
    { id: 'retire', kind: 'choice', title: 'When would you like to stop working?', line: 'Your base plan. You can test other ages as what-ifs.', options: RETIRE_AGES },
    {
      id: 'assets',
      kind: 'amounts',
      title: 'What do you have?',
      line: 'Rough totals are fine. Fill in what you hold and leave the rest: you can connect your bank or import a file next.',
      amounts: STARTING_ASSETS,
    },
    { id: 'ready', kind: 'ready', title: 'Your plan' },
  ],
  why: (a) => ({ rows: whyRowsFor(a), footnote: 'Every number is in today’s money. Clearing is a planning tool, not financial advice.' }),
  ready(a) {
    const level = startingLevel(a);
    const held = holdingsFromAnswer(a.assets);
    const owed = held.filter((h) => h.kind === 'mortgage' || h.kind === 'debt').reduce((s, h) => s + h.balance, 0);
    const worth = held.reduce((s, h) => s + h.balance, 0) - 2 * owed;
    return {
      photo: OPENING_PHOTO,
      title: held.length ? `${money(worth)} to start from` : 'Your plan, ready to fill in',
      line: held.length ? 'Your net worth from what you told us. Connect your bank or import a file to make it exact.' : level.summary,
      facts: [labelOf(HOUSEHOLD, a.household) ?? 'Just you, for now', `Stopping work: ${(labelOf(RETIRE_AGES, a.retire) ?? 'at 65').replace(/^At /, 'at ')}`, ...(held.length ? [`${held.length} ${held.length === 1 ? 'thing' : 'things'} you hold`] : [])],
      upTo: pathFor(level.id, new Set()).next.map((s) => `${s.title}: ${s.why}`),
      action: 'Build my plan',
      actionSignedOut: 'Create an account to build it',
    };
  },
  signUpLine: () => 'Your plan is built from your answers as soon as you’re in.',
  landing: () => null,
  profile(a) {
    const assessment = assessmentOf(a);
    return {
      ...(Object.keys(assessment).length ? { level: assess(assessment), assessment } : {}),
      ...(typeof a.goal === 'string' && a.goal.trim() ? { goal: a.goal.trim().slice(0, 200) } : {}),
    };
  },
};

/** How a member left onboarding, in words for the dashboard (`how` on their record). */
export const HOW_THEY_LEFT: Record<string, string> = {
  build: 'Started',
  later: 'Skipped to look around',
  account: 'Signed in to an account they had',
  '/library': 'Went to the library',
};
