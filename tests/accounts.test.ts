/** Accounts into a plan (src/lib/finance/accounts.ts) and Open Banking's reading of a bank (api/_lib/openbanking.ts). Plain Node. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import fs from 'node:fs';

import { amountFrom, holdingsFromAnswer, holdingsFromLines, importLine, keepingLive, kindFrom, parseHoldings, unlinked, withHoldings } from '../src/lib/finance/accounts';
import { BANKS, bankOf } from '../src/lib/finance/banks';
import { linesFromReply, readStatements } from '../api/_lib/statements';
import { emptyPlan } from '../src/lib/finance/plan';
import { planFromAnswers } from '../src/lib/finance/start';
import { netWorth } from '../src/lib/finance/wealth';
import { holdingsAt } from '../api/_lib/openbanking';
import { safeReturn } from '../api/connect';
import { holdingOf, linkedIn, needsConsent, plaidHoldings, PlaidError } from '../api/_lib/plaid';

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

test('an account below nothing is owed, wherever it’s from', () => {
  const p = parseHoldings('Name,Type,Balance\nCurrent account,Cash,-52.44');
  assert.equal(p.holdings[0].kind, 'debt');
  const read = holdingsFromLines([{ name: 'Overdrawn', type: 'Current account', amount: -10 }]);
  assert.equal(read.holdings[0].kind, 'debt');
});

test('CSV: European money in a semicolon file, a line break inside quotes, headers with units', () => {
  assert.deepEqual(parseHoldings('Name;Type;Balance\nISA;ISA;1.234,56').holdings.map((h) => h.balance), [1234.56]);
  assert.deepEqual(parseHoldings('Name,Balance (£)\n"Joint\naccount",100').holdings.map((h) => [h.label, h.balance]), [['Joint account', 100]]);
  assert.equal(parseHoldings('Account name,Value GBP\nISA,5').holdings[0].kind, 'isa');
});

test('an account that goes overdrawn moves from pot to debt, never counted twice', () => {
  const plan = emptyPlan(TODAY, ['Rob'], [40]);
  const inCredit = withHoldings(plan, [{ ref: 'tl:a1', label: 'Current', provider: 'Lloyds', kind: 'cash', balance: 500 }], 'live', TODAY);
  const overdrawn = withHoldings(inCredit, [{ ref: 'tl:a1', label: 'Current', provider: 'Lloyds', kind: 'debt', balance: 80 }], 'live', TODAY);
  assert.equal(overdrawn.pots.length, 0);
  assert.equal(netWorth(overdrawn), -80);
  assert.equal(withHoldings(overdrawn, [{ ref: 'tl:a1', label: 'Current', provider: 'Lloyds', kind: 'cash', balance: 20 }], 'live', TODAY).debts?.length, 0);
});

test('a save from a copy older than a bank sync keeps the sync’s balances; unlinking hands them back', () => {
  const plan = emptyPlan(TODAY, ['Rob'], [40]);
  const loaded = withHoldings(plan, [{ ref: 'tl:a1', label: 'Current', provider: 'Lloyds', kind: 'cash', balance: 500 }], 'live', TODAY);
  const synced = withHoldings(loaded, [{ ref: 'tl:a1', label: 'Current', provider: 'Lloyds', kind: 'cash', balance: 900 }, { ref: 'tl:a2', label: 'Saver', provider: 'Lloyds', kind: 'cash', balance: 50 }], 'live', new Date('2026-12-04T09:00:00Z'));
  const edited = { ...loaded, pots: loaded.pots.map((x) => ({ ...x, label: 'Bills' })) };
  const saved = keepingLive(synced, edited);
  assert.deepEqual(saved.pots.map((x) => [x.label, x.balance]), [['Bills', 900], ['Saver', 50]]);
  const handed = unlinked(saved, ['tl:a1', 'tl:a2']);
  assert.ok(handed.pots.every((x) => x.source === 'manual'));
  assert.equal(keepingLive(handed, { ...handed, pots: [] }).pots.length, 0, 'once unlinked, the member can remove them');
});

test('which bank an account is with, from its provider or name', () => {
  assert.equal(bankOf('Lloyds'), 'lloyds');
  assert.equal(bankOf('', 'Bank of Scotland Classic'), 'bos');
  assert.equal(bankOf('Royal Bank of Scotland'), 'rbs');
  assert.equal(bankOf('otherwise'), null);
  assert.equal(bankOf('', 'Kroo Current Account'), null);
  for (const b of BANKS) assert.ok(fs.existsSync(`assets/banks/${b.id}.png`), `${b.id} has its mark`);
});

test('a statement read by AI: the JSON in its reply, loosely', () => {
  const lines = linesFromReply('Here you go:\n{"accounts":[{"name":"S&S ISA","type":"Stocks and Shares ISA","provider":"Vanguard","balance":45019},{"name":"Card","type":"Credit card","balance":-52.44},{"name":"bad"}]}');
  assert.equal(lines.length, 2);
  assert.deepEqual(holdingsFromLines(lines).holdings.map((h) => h.kind), ['isa', 'debt']);
  assert.deepEqual(linesFromReply('no json here'), []);
});

test('reading sends the files and the instructions to Claude, and reads its answer', async () => {
  let sent: any;
  const fake = { beta: { messages: { create: async (req: any) => ((sent = req), { stop_reason: 'end_turn', content: [{ type: 'text', text: '{"accounts":[{"name":"Nest","type":"Workplace pension","balance":12000}]}' }] }) } } } as any;
  const lines = await readStatements([{ mediaType: 'application/pdf', data: 'JVBERi0=' }], '', fake);
  assert.equal(sent.messages[0].content[0].type, 'document');
  assert.equal(lines[0].name, 'Nest');
});

test('Plaid’s accounts as holdings: cards, loans and overdrafts owed, investments by kind, other currencies left out', async () => {
  const accounts = [
    { account_id: 'a', name: 'Club Lloyds', type: 'depository', subtype: 'checking', balances: { current: 1347.06, iso_currency_code: 'GBP' } },
    { account_id: 'b', name: 'Platinum', type: 'credit', subtype: 'credit card', balances: { current: 52.44, iso_currency_code: 'GBP' } },
    { account_id: 'c', name: 'Home loan', type: 'loan', subtype: 'mortgage', balances: { current: 250000, iso_currency_code: 'GBP' } },
    { account_id: 'd', name: 'Stocks and Shares ISA', type: 'investment', subtype: 'isa', balances: { current: 45019, iso_currency_code: 'GBP' } },
    { account_id: 'e', name: 'Euro account', type: 'depository', balances: { current: 900, iso_currency_code: 'EUR' } },
    { account_id: 'f', name: 'Overdrawn', type: 'depository', balances: { current: -20, iso_currency_code: 'GBP' } },
  ];
  const fake = (async () => new Response(JSON.stringify({ accounts }), { status: 200 })) as unknown as typeof fetch;
  const hs = await plaidHoldings('token', 'Lloyds', fake);
  assert.deepEqual(
    hs.map((h) => [h.ref, h.label, h.kind, h.balance]),
    [
      ['pl:a', 'Club Lloyds', 'cash', 1347.06],
      ['pl:b', 'Lloyds Platinum', 'debt', 52.44],
      ['pl:c', 'Lloyds Home loan', 'mortgage', 250000],
      ['pl:d', 'Lloyds Stocks and Shares ISA', 'isa', 45019],
      ['pl:f', 'Lloyds Overdrawn', 'debt', 20],
    ],
  );
  assert.equal(holdingOf({ account_id: 'x', type: 'other', balances: { current: 5 } }, ''), null);
});

test('a Plaid Link session: the bank linked, or nothing when the member left', async () => {
  const answer = (body: unknown) => (async () => new Response(JSON.stringify(body), { status: 200 })) as unknown as typeof fetch;
  assert.deepEqual(await linkedIn('link', answer({ link_sessions: [{ results: { item_add_results: [{ public_token: 'pub', institution: { name: 'Monzo' } }] } }] })), { publicToken: 'pub', bank: 'Monzo' });
  assert.equal(await linkedIn('link', answer({ link_sessions: [{ results: { item_add_results: [] } }] })), null);
  const failing = (async () => new Response(JSON.stringify({ error_code: 'ITEM_LOGIN_REQUIRED' }), { status: 400 })) as unknown as typeof fetch;
  await assert.rejects(plaidHoldings('t', '', failing), (e) => needsConsent(e) && e instanceof PlaidError);
});
