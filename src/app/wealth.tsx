import { Redirect, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { StatTile } from '@/components/board';
import { PageLoader } from '@/components/logo-loader';
import { Button, Card, Display, Note, Row, Rows, Screen, Section, Small } from '@/components/ui';
import { track } from '@/lib/analytics';
import { WEB_ONLY_LINE, canModel } from '@/lib/canModel';
import { adults, money, pct, shortMoney } from '@/lib/finance/plan';
import { PROVIDERS, kindLabel } from '@/lib/finance/providers';
import { cash, costOfInvesting, fiProgress, growthThisTaxYear, invested, lagging, netWorth, savingsRate, sourceLine, yearGrowth } from '@/lib/finance/wealth';
import { useStore } from '@/lib/store';
import { C, S } from '@/lib/theme';
import { usePlans } from '@/lib/usePlan';

/**
 * Wealth: the household's money like a business's numbers. Six tiles, then
 * every pot as a row with what it's worth, how it's grown and where the
 * number came from; the lagging pots marked. Pots are added and updated on
 * the web; the apps show them.
 */
export default function Wealth() {
  const { ready, me } = useStore();
  const { base } = usePlans();
  const [connect, setConnect] = useState<string | null>(null);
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

  return (
    <Screen>
      <Display>Wealth</Display>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        <StatTile label="Net worth" value={shortMoney(netWorth(p))} line="Pots and home, less the mortgage" />
        <StatTile label="Invested" value={shortMoney(invested(p))} line={`${shortMoney(cash(p))} in cash`} />
        <StatTile label="This tax year" value={`${growth.pounds >= 0 ? '+' : ''}${shortMoney(growth.pounds)}`} line={`${pct(growth.share, 1)} since 6 April`} />
        <StatTile label="Savings rate" value={rate === null ? '–' : pct(rate)} line="Of take-home pay" />
        <StatTile label="To independence" value={fi === null ? '–' : pct(fi)} line="25 years of spending" />
        <StatTile label="Cost of investing" value={cost === null ? '–' : `${(cost * 100).toFixed(2)}%`} line="A year, every charge" valueStyle={cost !== null && cost >= 0.006 ? { color: C.short } : undefined} />
      </View>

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
                  title={`${pot.provider} ${kindLabel(pot.kind)}`}
                  line={`${who}${money(pot.balance)}${g === null ? '' : `, ${g >= 0 ? '+' : ''}${pct(g, 1)} in a year`}${lag.has(pot.id) ? ', lagging' : ''}\n${sourceLine(pot, now)}`}
                  onPress={() => router.push(`/pot?id=${pot.id}`)}
                />
              );
            })}
          </Rows>
        ) : null}
        {canModel ? <Button icon="plus" kind="secondary" label="Add a pot" onPress={() => router.push('/pot?id=new')} /> : <Small>{WEB_ONLY_LINE}</Small>}
      </Section>

      <Section title="Connect a provider" line="Live balances straight from your provider are coming. For now, type each balance in: it takes a minute a month.">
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
