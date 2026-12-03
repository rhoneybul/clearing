import { Redirect, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { PageLoader } from '@/components/logo-loader';
import { Body, Button, Card, Display, Heading, IconButton, Note, Row, Rows, Screen, Section, Small, TextLink } from '@/components/ui';
import { track } from '@/lib/analytics';
import { WEB_ONLY_LINE, canModel } from '@/lib/canModel';
import { move, runOrder, compareOrders, withOrder } from '@/lib/finance/drawdown';
import { money, shortMoney } from '@/lib/finance/plan';
import { potName } from '@/lib/finance/providers';
import { useStore } from '@/lib/store';
import { C, S, T } from '@/lib/theme';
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
      <Card style={{ gap: S.md }}>
        {[
          { label: 'Your order', r: yours },
          { label: 'Pensions first', r: compared.pensionsFirst },
          { label: 'ISAs first', r: compared.isasFirst },
        ].map(({ label, r }) => (
          <View key={label} style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }} accessible accessibilityLabel={`${label}: ${money(r.lifetimeTax)} lifetime tax${r.lastsAll ? '' : ', runs short'}`}>
            <Text style={T.lead}>{label}</Text>
            <Text style={[T.statValue, { color: r.lifetimeTax === best ? C.accent : r.lastsAll ? C.ink : C.short }]}>{shortMoney(r.lifetimeTax)}</Text>
          </View>
        ))}
        <Small>{yours.lifetimeTax === best ? `Lifetime tax. Yours costs least${[compared.pensionsFirst, compared.isasFirst].some((r) => r.lifetimeTax === best) ? ', level with the cheapest of the others' : ' of the three'}.` : `Lifetime tax. Yours costs ${shortMoney(yours.lifetimeTax - best)} more than the cheapest.`}</Small>
      </Card>
      <Section title="The order" line={canModel ? 'Move a pot up to take from it sooner.' : undefined}>
        <Rows>
          {mine.map((id, i) => {
            const pot = p.pots.find((x) => x.id === id);
            if (!pot) return null;
            return (
              <Row
                key={id}
                title={`${i + 1}. ${potName(pot)}`}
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
