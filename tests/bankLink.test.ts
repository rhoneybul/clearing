import assert from 'node:assert/strict';
import test from 'node:test';

import { hasUnfinishedLink } from '../src/lib/bankLink';
import type { Connection } from '../src/lib/types';

const now = new Date('2026-12-03T17:30:00.000Z');
const link = (over: Partial<Connection>): Connection => ({ id: 'c', memberId: 'm', provider: 'plaid', status: 'pending', accounts: 0, createdAt: '2026-12-03T17:24:00.000Z', updatedAt: '2026-12-03T17:24:00.000Z', ...over });

test('a Plaid link left pending within the hour is one to finish', () => {
  assert.equal(hasUnfinishedLink([link({})], now), true);
});

test('nothing to finish: linked already, over an hour old, TrueLayer, or none', () => {
  assert.equal(hasUnfinishedLink([link({ status: 'active' })], now), false);
  assert.equal(hasUnfinishedLink([link({ createdAt: '2026-12-03T16:20:00.000Z' })], now), false);
  assert.equal(hasUnfinishedLink([link({ provider: 'truelayer' })], now), false);
  assert.equal(hasUnfinishedLink([], now), false);
});
