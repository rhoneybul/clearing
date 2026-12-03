/**
 * The app and the dashboard are two logins (src/lib/side.ts): which side a
 * page is on, where its session is kept and what it tells the API.
 * Plain Node, no database.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { SIDE_HEADER as SERVER_HEADER } from '../api/_lib/access';
import { SIDE_HEADER, sessionKey, sideHeaders, sideOfPath, storageKeyOf } from '../src/lib/side';

test('only /admin and the pages under it are the dashboard’s', () => {
  assert.equal(sideOfPath('/admin'), 'dashboard');
  assert.equal(sideOfPath('/admin/people/usr_1'), 'dashboard');
  assert.equal(sideOfPath('/'), 'app');
  assert.equal(sideOfPath('/home'), 'app');
  assert.equal(sideOfPath('/administer'), 'app');
});

test('each side keeps its own session, and only the dashboard names its side', () => {
  assert.notEqual(sessionKey('dashboard'), sessionKey('app'));
  assert.deepEqual(sideHeaders('app'), {});
  assert.deepEqual(sideHeaders('dashboard'), { [SIDE_HEADER]: 'dashboard' });
  assert.equal(SIDE_HEADER, SERVER_HEADER, 'the app and the API agree on the header');
});

test("the app's session keeps Supabase's own key: never an explicit undefined, which iOS saves under a null key", () => {
  assert.deepEqual(storageKeyOf('app'), {});
  assert.ok(!('storageKey' in storageKeyOf('app')));
  assert.deepEqual(storageKeyOf('dashboard'), { storageKey: 'dashboard-auth' });
});
