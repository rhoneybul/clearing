import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Linking, View } from 'react-native';

import { StatTile } from '@/components/board';
import { PageLoader } from '@/components/logo-loader';
import { Button, Card, Display, ErrorText, Note, Row, Rows, Screen, Section, Small } from '@/components/ui';
import { track } from '@/lib/analytics';
import { WEB_ONLY_LINE, canModel } from '@/lib/canModel';
import { isWeb } from '@/lib/config';
import { debtsOf } from '@/lib/finance/accounts';
import { adults, money, pct, shortMoney } from '@/lib/finance/plan';
import { PROVIDERS, potName } from '@/lib/finance/providers';
import { cash, costOfInvesting, fiProgress, growthThisTaxYear, invested, lagging, netWorth, owed, savingsRate, sourceLine, whenLine, yearGrowth } from '@/lib/finance/wealth';
import { useStore } from '@/lib/store';
import { C, S } from '@/lib/theme';
import { usePlans } from '@/lib/usePlan';

/**
 * Wealth: the household's money like a business's numbers. Six tiles, then
 * every pot as a row with what it's worth, how it's grown and where the
 * number came from; the lagging pots marked. Pots are added and updated on
 * the web; the apps show them. Accounts come in three ways, on every
 * platform: Open Banking for banks and cards (docs/CONNECTIONS.md), a file
 * from another app (/import), or typed in. With no pots yet, bringing them
 * in leads the page.
 */
export default function Wealth() {
  const { ready, me, db, integrations, connectBank, syncBanks, removeBank } = useStore();
  const { base } = usePlans();
  const params = useLocalSearchParams<{ bank?: string; imported?: string }>();
  const [connect, setConnect] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const now = useMemo(() => new Date(), []);
  if (!ready) return <PageLoader />;
  if (!me) return <Redirect href="/" />;
  if (!base) return <Redirect href="/home" />;
  const p = base.data;
  const lag = new Set(lagging(p, now).map((l) => l.pot.id));
  const growth = growthThisTaxYear(p, now);
  const rate = savingsRate(p);
  const cost = costOfInvesting(p);
  const fi = fiProgress(p);
  const two = adults(p).length > 1;
  const debts = debtsOf(p);
  const banks = db.connections.filter((c) => c.status !== 'pending');
  const arrived =
    params.bank === 'connected'
      ? 'Your bank is connected: its accounts are below, and they update each time you sync.'
      : params.bank === 'cancelled'
        ? 'Nothing was connected.'
        : params.bank === 'failed' || params.bank === 'expired'
          ? 'Your bank didn’t connect. Try again in a minute.'
          : params.imported || null;
  const run = async (key: string, fn: () => Promise<string | void>) => {
    setBusy(key);
    setError(null);
    try {
      const line = await fn();
      if (line) setSaid(line);
    } catch (e: any) {
      setError(e?.message ?? 'That didn’t work. Try again.');
    }
    setBusy(null);
  };
  const startBank = () =>
    run('connect', async () => {
      const url = await connectBank(isWeb ? '/wealth' : 'clearing://wealth');
      if (isWeb) window.location.assign(url);
      else await Linking.openURL(url);
    });

  const bringIn = (
    <Section title="Bring your accounts in" line="Your bank accounts and cards connect through Open Banking. Pensions and investment platforms don’t offer that in the UK yet: import a file from them or another app, or type each balance in.">
      {arrived ? <Note icon={params.bank === 'connected' || params.imported ? 'check' : 'info'}>{arrived}</Note> : null}
      {said ? <Note icon="check">{said}</Note> : null}
      <ErrorText text={error} />
      {banks.length ? (
        <Rows>
          {banks.map((c) => (
            <Row
              key={c.id}
              icon="link"
              title={c.bank || 'Your bank'}
              line={`${c.accounts} ${c.accounts === 1 ? 'account' : 'accounts'}, ${c.status === 'active' ? `synced ${whenLine(c.lastSyncedAt ?? c.updatedAt, now)}` : c.status === 'expired' ? 'needs reconnecting (consent lasts 90 days)' : 'last sync failed'}`}
              right={<Button small kind="secondary" label="Unlink" busy={busy === c.id} onPress={() => run(c.id, async () => (await removeBank(c.id), 'Unlinked. Its accounts stay, as balances you update.'))} />}
              chevron={false}
            />
          ))}
        </Rows>
      ) : null}
      <View style={{ gap: S.sm }}>
        {integrations.banks ? <Button icon="link" label={banks.length ? 'Connect another bank' : 'Connect your bank'} busy={busy === 'connect'} onPress={startBank} /> : null}
        {integrations.banks && banks.length ? <Button icon="refresh-cw" kind="secondary" label="Sync balances now" busy={busy === 'sync'} onPress={() => run('sync', syncBanks)} /> : null}
        <Button icon="upload" kind="secondary" label="Import from a file" onPress={() => router.push('/import')} />
      </View>
    </Section>
  );

  return (
    <Screen>
      <Display>Wealth</Display>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        <StatTile label="Net worth" value={shortMoney(netWorth(p))} line={owed(p) ? 'Less the mortgage, cards and loans' : 'Pots and home, less the mortgage'} />
        <StatTile label="Invested" value={shortMoney(invested(p))} line={`${shortMoney(cash(p))} in cash`} />
        <StatTile label="This tax year" value={`${growth.pounds >= 0 ? '+' : ''}${shortMoney(growth.pounds)}`} line={`${pct(growth.share, 1)} since 6 April`} />
        <StatTile label="Savings rate" value={rate === null ? '–' : pct(rate)} line="Of take-home pay" />
        <StatTile label="To independence" value={fi === null ? '–' : pct(fi)} line="25 years of spending" />
        <StatTile label="Cost of investing" value={cost === null ? '–' : `${(cost * 100).toFixed(2)}%`} line="A year, every charge" valueStyle={cost !== null && cost >= 0.006 ? { color: C.short } : undefined} />
      </View>

      {p.home.mortgage > 0 && !p.home.value ? (
        <Note icon="home" title="Your home’s value is missing">
          {`Your mortgage is in, so net worth counts the ${shortMoney(p.home.mortgage)} owed but not the home it’s for. ${canModel ? 'Add what it would sell for in Plan, Details.' : 'Add what it would sell for on the web.'}`}
        </Note>
      ) : null}
      {p.home.mortgage > 0 && !p.home.value && canModel ? <Button icon="home" kind="secondary" label="Add your home’s value" onPress={() => router.push('/plan?view=details')} /> : null}

      {p.pots.length ? null : bringIn}

      <Section title="Your pots" line={p.pots.length ? `${p.pots.length} ${p.pots.length === 1 ? 'pot' : 'pots'}, ${money(invested(p) + cash(p))}` : 'Each pension, ISA and savings account, with what it’s worth.'}>
        {p.pots.length ? (
          <Rows>
            {p.pots.map((pot) => {
              const g = yearGrowth(pot, now);
              const who = two ? `${p.people.find((x) => x.id === pot.personId)?.name ?? ''} · ` : '';
              return (
                <Row
                  key={pot.id}
                  icon={pot.kind === 'cash' ? 'credit-card' : pot.kind === 'isa' || pot.kind === 'lisa' ? 'shield' : 'briefcase'}
                  title={potName(pot)}
                  line={`${who}${money(pot.balance)}${g === null ? '' : `, ${g >= 0 ? '+' : ''}${pct(g, 1)} in a year`}${lag.has(pot.id) ? ', lagging' : ''}\n${sourceLine(pot, now)}`}
                  onPress={() => router.push(`/pot?id=${pot.id}`)}
                />
              );
            })}
          </Rows>
        ) : null}
        {canModel ? <Button icon="plus" kind="secondary" label="Add a pot" onPress={() => router.push('/pot?id=new')} /> : <Small>{WEB_ONLY_LINE}</Small>}
      </Section>

      {debts.length ? (
        <Section title="Cards and loans" line={`${money(owed(p))} owed, counted off your net worth`}>
          <Rows>
            {debts.map((d) => (
              <Row key={d.id} icon="minus-circle" title={d.label} line={`${money(d.balance)} owed\n${sourceLine(d, now)}`} chevron={false} />
            ))}
          </Rows>
        </Section>
      ) : null}

      {p.pots.length ? bringIn : null}

      <Section title="Pensions and platforms" line="When a platform opens a live connection, we’ll add it. Tap the ones you hold so we know which to build first.">
        <Card style={{ gap: S.md }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
            {PROVIDERS.map((x) => (
              <Button
                key={x.id}
                small
                kind={connect === x.id ? 'primary' : 'secondary'}
                label={x.name}
                onPress={() => {
                  setConnect(x.id);
                  track('provider_connect_tapped', { provider: x.id });
                }}
              />
            ))}
          </View>
          {connect ? <Note icon="clock">{`We’ve noted you’d like ${PROVIDERS.find((x) => x.id === connect)?.name} connected. Until then, its balance is the one you type in.`}</Note> : null}
        </Card>
      </Section>
    </Screen>
  );
}
