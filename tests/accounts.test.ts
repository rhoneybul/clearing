/** Accounts into a plan (src/lib/finance/accounts.ts) and Open Banking's reading of a bank (api/_lib/openbanking.ts). Plain Node. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { amountFrom, holdingsFromAnswer, importLine, kindFrom, parseHoldings, withHoldings } from '../src/lib/finance/accounts';
import { emptyPlan } from '../src/lib/finance/plan';
import { planFromAnswers } from '../src/lib/finance/start';
import { netWorth } from '../src/lib/finance/wealth';
import { holdingsAt } from '../api/_lib/openbanking';
import { safeReturn } from '../api/connect';

const TODAY = new Date('2026-12-03T09:00:00Z');

test('what kind of thing an account is, in other apps’ words', () => {
  assert.equal(kindFrom('S&S ISA', 'Equity'), 'isa');
  assert.equal(kindFrom('Personal', 'Transaction Account'), 'cash');
  assert.equal(kindFrom('Lloyds', 'Mortgage'), 'mortgage');
  assert.equal(kindFrom('Amex', 'Credit card'), 'debt');
  assert.equal(kindFrom('Lifetime ISA'), 'lisa');
  assert.equal(kindFrom('AJ Bell SIPP'), 'sipp');
  assert.equal(kindFrom('Nest'), 'workplace');
  assert.equal(kindFrom('Trading 212', 'Investment'), 'gia');
  assert.equal(kindFrom('Something'), null);
});

test('amounts as statements write them', () => {
  assert.equal(amountFrom('£45,019.00'), 45019);
  assert.equal(amountFrom('-52.44'), -52.44);
  assert.equal(amountFrom('(1,200)'), -1200);
  assert.equal(amountFrom('1.2k'), 1200);
  assert.equal(amountFrom('n/a'), null);
});

test('a CSV export with a header, in any order, leaving out accounts at nothing', () => {
  const csv =
    'Type,Name,Balance,Provider\nEquity,S&S ISA,"£45,019.00",Vanguard\nTransaction Account,Joint Account,163.41,Monzo\nTransaction Account,USD Account,0,Wise\nMortgage,Home loan,-481619,Lloyds\nCredit card,Card,-52.44,Amex';
  const p = parseHoldings(csv);
  assert.deepEqual(
    p.holdings.map((h) => [h.label, h.kind, h.balance]),
    [
      ['S&S ISA', 'isa', 45019],
      ['Joint Account', 'cash', 163.41],
      ['Home loan', 'mortgage', 481619],
      ['Card', 'debt', 52.44],
    ],
  );
  assert.equal(p.skipped, 1);
  assert.equal(p.holdings[0].provider, 'Vanguard');
});

test('rows pasted from a sheet, with no header', () => {
  const p = parseHoldings('AJ Bell SIPP\t84200\nRainy day\t2000');
  assert.deepEqual(
    p.holdings.map((h) => h.kind),
    ['sipp', 'cash'],
  );
  assert.deepEqual(p.guessed, ['Rainy day']);
});

test('importing the same list again updates the pots rather than adding them', () => {
  const plan = emptyPlan(TODAY, ['Rob'], [40]);
  const first = withHoldings(plan, parseHoldings('Name,Balance\nVanguard ISA,40000\nCard,-100').holdings, 'manual', TODAY);
  assert.equal(first.pots.length, 1);
  assert.equal(first.debts?.length, 1);
  const edited = {
    ...first,
    pots: first.pots.map((x) => ({ ...x, feePct: 0.2, label: 'My ISA' })),
  };
  const holdings = parseHoldings('Name,Balance\nVanguard ISA,45000').holdings;
  assert.equal(importLine(edited, holdings), 'Updated 1 account.');
  const second = withHoldings(edited, holdings, 'manual', new Date('2027-01-05T09:00:00Z'));
  assert.equal(second.pots.length, 1);
  assert.equal(second.pots[0].balance, 45000);
  assert.equal(second.pots[0].feePct, 0.2, 'what they typed about a pot stays');
  assert.equal(second.pots[0].label, 'My ISA');
  assert.equal(second.pots[0].history.length, 2);
});

test('net worth takes off cards and loans as well as the mortgage', () => {
  const p = withHoldings(emptyPlan(TODAY, ['Rob'], [40]), parseHoldings('Name,Type,Balance\nISA,ISA,50000\nHouse,Property,400000\nMortgage,Mortgage,300000\nCard,Credit card,1000').holdings, 'manual', TODAY);
  assert.equal(netWorth(p), 50000 + 400000 - 300000 - 1000);
});

test('onboarding’s amounts become the first plan; analytics hears none of them', () => {
  const held = holdingsFromAnswer({
    cash: 5000,
    isa: 45019,
    workplace: 0,
    mortgage: 250000,
    home: 400000,
  });
  assert.deepEqual(
    held.map((h) => h.kind),
    ['cash', 'isa', 'home', 'mortgage'],
  );
  const p = planFromAnswers(
    {
      household: 'me',
      age: '40',
      retire: '60',
      assets: { cash: 5000, isa: 45019, mortgage: 250000, home: 400000 },
    },
    'Rob Smith',
    TODAY,
  );
  assert.equal(p.pots.length, 2);
  assert.equal(p.home.value, 400000);
  assert.equal(p.home.mortgage, 250000);
  assert.equal(netWorth(p), 5000 + 45019 + 400000 - 250000);
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

test('a bank read through Open Banking: accounts as cash, a card as owed, a bank with no cards is fine', async () => {
  const fake = (async (url: string) => {
    const u = String(url);
    if (u.endsWith('/data/v1/accounts'))
      return json({
        results: [
          {
            account_id: 'a1',
            account_type: 'TRANSACTION',
            display_name: 'Current account',
            provider: { display_name: 'Lloyds' },
          },
        ],
      });
    if (u.endsWith('/data/v1/cards'))
      return json({
        results: [
          {
            account_id: 'c1',
            display_name: 'Platinum',
            provider: { display_name: 'Lloyds' },
          },
        ],
      });
    if (u.includes('/accounts/a1/balance')) return json({ results: [{ current: 1347.06 }] });
    if (u.includes('/cards/c1/balance')) return json({ results: [{ current: 52.44 }] });
    return json({}, 404);
  }) as typeof fetch;
  const { holdings, bank } = await holdingsAt('token', fake);
  assert.equal(bank, 'Lloyds');
  assert.deepEqual(
    holdings.map((h) => [h.ref, h.label, h.kind, h.balance]),
    [
      ['tl:a1', 'Lloyds Current account', 'cash', 1347.06],
      ['tl:c1', 'Lloyds Platinum', 'debt', 52.44],
    ],
  );
  const noCards = (async (url: string) => (String(url).endsWith('/cards') ? json({ error: 'not supported' }, 501) : fake(url))) as typeof fetch;
  assert.equal((await holdingsAt('token', noCards)).holdings.length, 1);
});

test('after a bank, the member goes back only to the site or the app', () => {
  const site = 'https://clearing.fohm.io';
  assert.equal(safeReturn(site, '/wealth'), `${site}/wealth`);
  assert.equal(safeReturn(site, 'clearing://wealth'), 'clearing://wealth');
  assert.equal(safeReturn(site, 'https://evil.example/x'), `${site}/wealth`);
  assert.equal(safeReturn(site, '//evil.example'), `${site}/wealth`);
});
