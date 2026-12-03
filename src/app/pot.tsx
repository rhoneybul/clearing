import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { Chips } from '@/components/board';
import { PageLoader } from '@/components/logo-loader';
import { Body, Button, Card, Display, ErrorText, Field, Heading, Note, Row, Rows, Screen, Small, TextLink } from '@/components/ui';
import { track } from '@/lib/analytics';
import { WEB_ONLY_LINE, canModel } from '@/lib/canModel';
import { confirmAsync } from '@/lib/confirm';
import { typedAmount, withBalance, withPot, withoutPot } from '@/lib/finance/edit';
import { adults, money, pct, type PotKind } from '@/lib/finance/plan';
import { POT_KINDS, kindLabel } from '@/lib/finance/providers';
import { consolidationGain, lagging, sourceLine, yearGrowth } from '@/lib/finance/wealth';
import { useStore } from '@/lib/store';
import { S } from '@/lib/theme';
import { usePlans } from '@/lib/usePlan';

/** One pot: what it's worth, how it's grown and what it costs; on the web, its balance typed in and its details changed. `?id=new` adds one. */
export default function PotPage() {
  const { ready, me, savePlan } = useStore();
  const { base } = usePlans();
  const { id } = useLocalSearchParams<{ id: string }>();
  const now = useMemo(() => new Date(), []);
  const pot = base?.data.pots.find((x) => x.id === id);
  const people = base ? adults(base.data) : [];
  const [provider, setProvider] = useState(pot?.provider ?? '');
  const [kind, setKind] = useState<PotKind>(pot?.kind ?? 'isa');
  const [personId, setPersonId] = useState(pot?.personId ?? people[0]?.id ?? 'p1');
  const [balance, setBalance] = useState(pot ? String(pot.balance) : '');
  const [contribution, setContribution] = useState(pot ? String(pot.contribution) : '0');
  const [fee, setFee] = useState(pot ? String(pot.feePct) : '0.4');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!ready) return <PageLoader />;
  if (!me) return <Redirect href="/" />;
  if (!base || (!pot && id !== 'new')) return <Redirect href="/wealth" />;
  const p = base.data;

  async function save() {
    const b = typedAmount(balance);
    const c = typedAmount(contribution) ?? 0;
    const f = Number(fee);
    if (!provider.trim()) return setError('Say who the pot is with.');
    if (b === null || b < 0) return setError('Type the balance in pounds.');
    if (!Number.isFinite(f) || f < 0 || f > 5) return setError('The charge is a percentage a year, such as 0.45.');
    setBusy(true);
    setError(null);
    const potId = pot?.id ?? `pot_${Date.now().toString(36)}`;
    const fresh = { id: potId, personId, label: kindLabel(kind), provider: provider.trim().slice(0, 60), kind, balance: pot?.balance ?? b, contribution: c, feePct: f, updatedAt: now.toISOString(), source: 'manual' as const, history: pot?.history ?? [] };
    const data = withBalance(withPot(p, fresh), potId, b, now);
    await savePlan({ id: base!.id, name: base!.name, kind: 'base', data });
    track('pot_balance_updated', { kind });
    setBusy(false);
    router.replace('/wealth');
  }

  const lag = pot ? lagging(p, now).find((l) => l.pot.id === pot.id) : undefined;
  const cheapest = [...p.pots].filter((x) => x.kind !== 'cash' && x.id !== pot?.id).sort((a, b) => a.feePct - b.feePct)[0];
  const owner = people.find((x) => x.id === pot?.personId);
  const years = owner ? Math.max(1, owner.retireAge - (now.getFullYear() - owner.born)) : 20;
  const g = pot ? yearGrowth(pot, now) : null;

  return (
    <Screen>
      <TextLink label="Wealth" icon="arrow-left" arrow={false} onPress={() => router.replace('/wealth')} />
      <Display>{pot ? `${pot.provider} ${kindLabel(pot.kind)}` : 'Add a pot'}</Display>
      {pot ? (
        <Rows>
          <Row title="Worth" line={money(pot.balance)} chevron={false} />
          <Row title="In the last year" line={g === null ? 'Not a year of history yet' : `${g >= 0 ? '+' : ''}${pct(g, 1)}, after what was paid in`} chevron={false} />
          <Row title="Charges" line={`${pot.feePct}% a year`} chevron={false} />
          <Row title="Paid in" line={`${money(pot.contribution)} a year`} chevron={false} />
          <Row title="Where the number came from" line={sourceLine(pot, now)} chevron={false} />
        </Rows>
      ) : null}

      {lag && cheapest ? (
        <Card style={{ gap: S.sm }}>
          <Heading>{lag.why === 'growth' ? 'It’s lagging behind' : 'Its charge is high'}</Heading>
          <Body>
            Moved into your {cheapest.provider} {kindLabel(cheapest.kind)} at {cheapest.feePct}%, it could add about {money(consolidationGain(p, pot!, cheapest, years))} by {owner ? `${owner.name}’s retirement` : 'retirement'}, in today’s money.
          </Body>
          <Small>Check for exit fees and any guarantees (a guaranteed annuity rate, protected tax-free cash) before you move a pension. Your coach can help.</Small>
        </Card>
      ) : null}

      {canModel ? (
        <Card style={{ gap: S.lg }}>
          <Heading>{pot ? 'Update it' : 'The pot'}</Heading>
          <Field label="Balance today (£)" value={balance} onChangeText={setBalance} keyboardType="number-pad" placeholder="48,200" />
          {pot ? null : (
            <>
              <Field label="Who it’s with" value={provider} onChangeText={setProvider} placeholder="AJ Bell" />
              <Chips label="What it is" value={kind} options={POT_KINDS.map((k) => ({ id: k.id, label: k.label }))} onChange={(v) => setKind(v as PotKind)} />
              {people.length > 1 ? <Chips label="Whose it is" value={personId} options={people.map((x) => ({ id: x.id, label: x.name }))} onChange={setPersonId} /> : null}
            </>
          )}
          <Field label="Paid in a year (£, with any employer’s share)" value={contribution} onChangeText={setContribution} keyboardType="number-pad" />
          <Field label="Charges a year (%)" value={fee} onChangeText={setFee} keyboardType="decimal-pad" />
          <ErrorText text={error} />
          <Button label={pot ? 'Save' : 'Add the pot'} busy={busy} onPress={save} />
          {pot ? (
            <TextLink
              tone="muted"
              icon="trash-2"
              label="Remove this pot"
              onPress={async () => {
                if (!(await confirmAsync('Remove this pot from your plan?', 'Remove'))) return;
                await savePlan({ id: base!.id, name: base!.name, kind: 'base', data: withoutPot(p, pot.id) });
                router.replace('/wealth');
              }}
            />
          ) : null}
        </Card>
      ) : (
        <Note icon="monitor">{WEB_ONLY_LINE}</Note>
      )}
      <View style={{ height: S.lg }} />
    </Screen>
  );
}
