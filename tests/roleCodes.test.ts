/**
 * The coaches' sign-up code and the team's emails (api/_lib/access.ts): on
 * Vercel (production, and previews on its database) there is no default
 * code, so the one printed in the template opens nothing there.
 * Plain Node, no database.
 */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

import { adminEmails, coachCode, isAdmin, requireCoachCode, sideOf } from '../api/_lib/access';

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
});

test('unset in production, no coach can sign up by code', () => {
  process.env.VERCEL_ENV = 'production';
  delete process.env.COACH_CODE;
  assert.throws(() => requireCoachCode('coach-me'), /coach code/);
});

test('the team is OWNER_EMAIL, several comma-separated, and only once confirmed', () => {
  process.env.OWNER_EMAIL = ' Owner@Example.com, coach@example.com ,';
  assert.deepEqual(adminEmails(), ['owner@example.com', 'coach@example.com']);
  assert.equal(isAdmin({ id: '1', email: 'owner@example.com', confirmed: true }), true);
  assert.equal(isAdmin({ id: '1', email: 'owner@example.com', confirmed: false }), false);
  assert.equal(isAdmin({ id: '2', email: 'member@example.com', confirmed: true }), false);
  delete process.env.OWNER_EMAIL;
  assert.equal(isAdmin({ id: '1', email: 'owner@example.com', confirmed: true }), false);
});

test('a request is the dashboard’s only when it says so', () => {
  assert.equal(sideOf(new Request('http://x', { headers: { 'x-app-side': 'dashboard' } })), 'dashboard');
  assert.equal(sideOf(new Request('http://x')), 'app');
  assert.equal(sideOf(new Request('http://x', { headers: { 'x-app-side': 'owner' } })), 'app');
});

test('set in production, the code set works', () => {
  process.env.VERCEL_ENV = 'production';
  process.env.COACH_CODE = 'Long-Random-Code';
  assert.doesNotThrow(() => requireCoachCode('long-random-code'));
  assert.throws(() => requireCoachCode('coach-me'));
});

test('a preview, on production’s database, takes no default either', () => {
  process.env.VERCEL_ENV = 'preview';
  delete process.env.COACH_CODE;
  assert.throws(() => requireCoachCode('coach-me'));
});

test('local dev keeps the defaults', () => {
  delete process.env.VERCEL_ENV;
  delete process.env.COACH_CODE;
  assert.equal(coachCode(), 'coach-me');
});
