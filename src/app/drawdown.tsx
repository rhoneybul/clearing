import { Redirect, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { StatTile } from '@/components/board';
import { PageLoader } from '@/components/logo-loader';
import { Body, Button, Card, Display, Heading, IconButton, Note, Row, Rows, Screen, Section, Small, TextLink } from '@/components/ui';
import { track } from '@/lib/analytics';
import { WEB_ONLY_LINE, canModel } from '@/lib/canModel';
import { move, runOrder, compareOrders, withOrder } from '@/lib/finance/drawdown';
import { money, shortMoney } from '@/lib/finance/plan';
import { kindLabel } from '@/lib/finance/providers';
import { useStore } from '@/lib/store';
import { C, S } from '@/lib/theme';
import { usePlans } from '@/lib/usePlan';

/** Drawdown order: which pot pays first in retirement, and what that order costs in tax over a lifetime against ISAs first and pensions first. */
export default function Drawdown() {
  const { ready, me, savePlan } = useStore();
  const { base } = usePlans();
  const now = useMemo(() => new Date(), []);
  const compared = useMemo(() => (base ? compareOrders(base.data, now) : null), [base, now]);
  const [order, setOrder] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const mine = order ?? compared?.mine.order ?? [];
  const tried = useMemo(() => (base && order ? runOrder(base.data, order, now) : null), [base, order, now]);
  if (!ready) return <PageLoader />;
  if (!me) return <Redirect href="/" />;
  if (!base || !compared) return <Redirect href="/home" />;
  const p = base.data;
  const yours = tried ?? compared.mine;
  const best = Math.min(compared.pensionsFirst.lifetimeTax, compared.isasFirst.lifetimeTax, yours.lifetimeTax);

  return (
    <Screen>
      <TextLink label="Home" icon="arrow-left" arrow={false} onPress={() => router.replace('/home')} />
      <Display>Drawdown order</Display>
      <Body>Which pot pays first once you stop work changes the tax you pay over a retirement. Here is yours against the two usual orders, in today’s money.</Body>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        <StatTile label="Your order" value={shortMoney(yours.lifetimeTax)} line={yours.lastsAll ? 'Lifetime tax' : 'Lifetime tax, runs short'} valueStyle={yours.lifetimeTax === best ? { color: C.accent } : undefined} />
        <StatTile label="Pensions first" value={shortMoney(compared.pensionsFirst.lifetimeTax)} line={compared.pensionsFirst.lastsAll ? 'Lifetime tax' : 'Runs short'} />
        <StatTile label="ISAs first" value={shortMoney(compared.isasFirst.lifetimeTax)} line={compared.isasFirst.lastsAll ? 'Lifetime tax' : 'Runs short'} />
      </View>
      <Section title="The order" line={canModel ? 'Move a pot up to take from it sooner.' : undefined}>
        <Rows>
          {mine.map((id, i) => {
            const pot = p.pots.find((x) => x.id === id);
            if (!pot) return null;
            return (
              <Row
                key={id}
                icon="hash"
                title={`${i + 1}. ${pot.provider} ${kindLabel(pot.kind)}`}
                line={money(pot.balance)}
                chevron={false}
                right={
                  canModel ? (
                    <View style={{ flexDirection: 'row', gap: S.xs }}>
                      <IconButton icon="chevron-up" label={`Take from ${pot.provider} sooner`} onPress={() => setOrder(move(mine, id, -1))} />
                      <IconButton icon="chevron-down" label={`Take from ${pot.provider} later`} onPress={() => setOrder(move(mine, id, 1))} />
                    </View>
                  ) : null
                }
              />
            );
          })}
        </Rows>
      </Section>
      {canModel ? (
        <Button
          label="Save this order"
          disabled={!order}
          busy={busy}
          onPress={async () => {
            setBusy(true);
            await savePlan({ id: base.id, name: base.name, kind: 'base', data: withOrder(p, mine) });
            track('drawdown_order_saved', { cheaper: yours.lifetimeTax < compared.mine.lifetimeTax });
            setOrder(null);
            setBusy(false);
          }}
        />
      ) : (
        <Note icon="monitor">{WEB_ONLY_LINE}</Note>
      )}
      <Card style={{ gap: S.sm }}>
        <Heading>How it’s worked out</Heading>
        <Small>Each year from your first retirement, the gap between income and spending is taken from the pots in this order, each pension withdrawal a quarter tax-free (as your assumptions say), taxed at 2025/26 rates. A planning estimate, not advice.</Small>
      </Card>
    </Screen>
  );
}
