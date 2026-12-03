import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

import { addressProblem, healthProblem } from '../scripts/check-backend.mjs';
import { demoAllowedFor } from '../src/lib/demoMode';

// Nothing is ever published in demo mode: the publish workflow checks app.json's apiUrl before it builds.

test('demo mode only while developing or on this machine', () => {
  assert.equal(demoAllowedFor({ dev: true, web: false }), true);
  assert.equal(demoAllowedFor({ dev: false, web: true, hostname: 'localhost' }), true);
  assert.equal(demoAllowedFor({ dev: false, web: true, hostname: '127.0.0.1' }), true);
  assert.equal(demoAllowedFor({ dev: false, web: false }), false, 'a store build');
  assert.equal(demoAllowedFor({ dev: false, web: true, hostname: 'app.example.com' }), false, 'the live site');
});

test("the apps' address must be a live https site", () => {
  assert.match(String(addressProblem(undefined)), /no expo.extra.apiUrl/);
  assert.match(String(addressProblem('http://app.example')), /isn't https/);
  assert.match(String(addressProblem('https://localhost:8081')), /this machine/);
  assert.match(String(addressProblem('https://192.168.1.4:8081')), /this machine/);
  assert.equal(addressProblem('https://app.example.com'), null);
});

test("a server without a database or sign-in stops the build", () => {
  const url = 'https://app.example.com';
  assert.match(String(healthProblem(url, null)), /didn't answer/);
  assert.match(String(healthProblem(url, { db: 'none', auth: null })), /no database/);
  assert.match(String(healthProblem(url, { db: 'ok', auth: null })), /no sign-in/);
  assert.equal(healthProblem(url, { db: 'ok', auth: { url: 'https://x.supabase.co', key: 'sb_publishable_x' } }), null);
});

test('the Expo workflow checks the server before every build', () => {
  const yml = fs.readFileSync('.eas/workflows/publish.yml', 'utf8');
  assert.match(yml, /check_backend:[\s\S]*run: node scripts\/check-backend\.mjs/);
  const builds = yml.match(/build_(ios|android):\n(?:    .*\n)+/g) ?? [];
  assert.equal(builds.length, 2);
  for (const b of builds) assert.match(b, /needs: \[check_backend\]/);
});
