/** The PostHog feature flags the API reads (api/_lib/flags.ts, docs/FLAGS.md): parsing, the half-minute cache, keeping the last answer. Plain Node: npm test. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FLAGS, allOff, createFlags, enabledKeys, flagStateFrom } from '../api/_lib/flags';
import { flagOn } from '../src/lib/flags';

/** The test's own flags: the template ships with none. */
const keys = { newHome: 'new-home', maintenance: 'maintenance' } as const;
const OFF = { newHome: false, maintenance: false };

const answer = (flags: Record<string, unknown>, extra = {}) => ({ ok: true, status: 200, json: async (): Promise<unknown> => ({ flags, ...extra }) });
const on = (key: string) => ({ key, enabled: true, variant: null, reason: { code: 'condition_match' } });
const off = (key: string) => ({ key, enabled: false });

function fake(responses: (ReturnType<typeof answer> | { ok: boolean; status: number; json(): Promise<unknown> } | Error)[]) {
  const asked: { url: string; body: any }[] = [];
  const fetchImpl = async (url: string, init: RequestInit) => {
    asked.push({ url, body: JSON.parse(String(init.body)) });
    const next = responses.shift() ?? responses[responses.length - 1];
    if (next instanceof Error) throw next;
    return next;
  };
  return { asked, fetchImpl };
}

test('the template ships with no flags, and so never asks PostHog', async () => {
  assert.deepEqual(FLAGS, {});
  const { asked, fetchImpl } = fake([answer({})]);
  assert.deepEqual(await createFlags({ env: { POSTHOG_KEY: 'k' }, fetchImpl }).current(), {});
  assert.equal(asked.length, 0);
});

test('only the flags PostHog has enabled are on; anything else is off', () => {
  const got = enabledKeys({ flags: { 'new-home': on('new-home'), maintenance: off('maintenance'), other: on('other'), odd: { enabled: 'yes' } } });
  assert.deepEqual([...got].sort(), ['new-home', 'other']);
  assert.deepEqual(flagStateFrom(keys, got), { newHome: true, maintenance: false });
  assert.deepEqual(flagStateFrom(keys, enabledKeys(null)), OFF);
  assert.deepEqual(flagStateFrom(keys, enabledKeys({ flags: 'nonsense' })), OFF);
  assert.deepEqual(allOff(keys), OFF);
});

test('with no POSTHOG_KEY every flag is off, and PostHog is never asked', async () => {
  const { asked, fetchImpl } = fake([answer({ 'new-home': on('new-home') })]);
  assert.deepEqual(await createFlags({ keys, env: {}, fetchImpl }).current(), OFF);
  assert.equal(asked.length, 0);
});

test('asks /flags?v=2 on the host given (US by default) as one distinct id', async () => {
  const us = fake([answer({ 'new-home': on('new-home') })]);
  assert.equal((await createFlags({ keys, env: { POSTHOG_KEY: 'phc_x' }, fetchImpl: us.fetchImpl, distinctId: 'app:api' }).current()).newHome, true);
  assert.equal(us.asked[0].url, 'https://us.i.posthog.com/flags?v=2');
  assert.deepEqual(us.asked[0].body, { api_key: 'phc_x', distinct_id: 'app:api' });
  const eu = fake([answer({})]);
  await createFlags({ keys, env: { POSTHOG_KEY: 'phc_x', POSTHOG_HOST: 'https://eu.i.posthog.com/' }, fetchImpl: eu.fetchImpl }).current();
  assert.equal(eu.asked[0].url, 'https://eu.i.posthog.com/flags?v=2');
});

test('the answer is kept for 30 seconds, then asked again', async () => {
  let t = 1_000_000;
  const { asked, fetchImpl } = fake([answer({ maintenance: on('maintenance') }), answer({})]);
  const flags = createFlags({ keys, env: { POSTHOG_KEY: 'k' }, fetchImpl, now: () => t });
  assert.equal((await flags.current()).maintenance, true);
  t += 29_000;
  assert.equal((await flags.current()).maintenance, true);
  assert.equal(asked.length, 1, 'still fresh');
  t += 2_000;
  assert.equal((await flags.current()).maintenance, false, 'switched off in PostHog');
  assert.equal(asked.length, 2);
});

test('two asks at once share one request', async () => {
  const { asked, fetchImpl } = fake([answer({ 'new-home': on('new-home') })]);
  const flags = createFlags({ keys, env: { POSTHOG_KEY: 'k' }, fetchImpl });
  const [a, b] = await Promise.all([flags.current(), flags.current()]);
  assert.equal(a.newHome && b.newHome, true);
  assert.equal(asked.length, 1);
});

test('PostHog out of reach, failing or incomplete keeps the last answer; with none, every flag is off', async () => {
  let t = 0;
  const errors: unknown[] = [];
  const { fetchImpl } = fake([new Error('network down'), answer({ 'new-home': on('new-home') }), { ok: false, status: 500, json: async () => ({}) }, answer({}, { errorsWhileComputingFlags: true })]);
  const flags = createFlags({ keys, env: { POSTHOG_KEY: 'k' }, fetchImpl, now: () => t, onError: (e) => errors.push(e) });
  assert.deepEqual(await flags.current(), OFF, 'nothing known yet');
  t += 31_000;
  assert.equal((await flags.current()).newHome, true);
  t += 31_000;
  assert.equal((await flags.current()).newHome, true, 'a 500 keeps the last answer');
  t += 31_000;
  assert.equal((await flags.current()).newHome, true, 'an incomplete answer keeps the last one');
  assert.equal(errors.length, 3);
});

test('the app reads a flag as off until the server says it is on', () => {
  assert.equal(flagOn({ flags: {} }, 'newHome'), false);
  assert.equal(flagOn({ flags: { newHome: true } }, 'newHome'), true);
  assert.equal(flagOn({ flags: { newHome: false } }, 'newHome'), false);
});
