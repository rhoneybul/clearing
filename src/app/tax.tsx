import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { Chips, Segmented, StatTile } from '@/components/board';
import { Meter } from '@/components/chart';
import { PageLoader } from '@/components/logo-loader';
import { Body, Button, Card, Display, Field, Heading, Note, Screen, Section, Small, TextLink } from '@/components/ui';
import { track } from '@/lib/analytics';
import { WEB_ONLY_LINE, canModel } from '@/lib/canModel';
import { allowanceRows, left } from '@/lib/finance/allowances';
import { typedAmount } from '@/lib/finance/edit';
import { adults, money, pct } from '@/lib/finance/plan';
import { RULES, TAX_YEAR, daysToTaxYearEnd, taxFor, trapFix, type IncomeDetail } from '@/lib/finance/tax';
import { useStore } from '@/lib/store';
import { C, S, T } from '@/lib/theme';
import { usePlans } from '@/lib/usePlan';

type Part = 'allowances' | 'position';

const FIELDS: { id: keyof IncomeDetail; label: string }[] = [
  { id: 'salary', label: 'Salary' },
  { id: 'bonus', label: 'Bonus' },
  { id: 'salarySacrifice', label: 'Salary sacrifice into a pension' },
  { id: 'pensionContributions', label: 'Pension paid in yourself (net)' },
  { id: 'dividends', label: 'Dividends outside an ISA' },
  { id: 'savingsInterest', label: 'Savings interest' },
  { id: 'rental', label: 'Rental profit' },
];

/** Tax: what's left of this year's allowances before 5 April for each adult, and their exact tax position, with the £100,000 trap and how to get out of it. */
export default function Tax() {
  const { ready, me, savePlan } = useStore();
  const { base } = usePlans();
  const params = useLocalSearchParams<{ view?: string }>();
  const [part, setPart] = useState<Part>(params.view === 'position' ? 'position' : 'allowances');
  const people = base ? adults(base.data) : [];
  const [who, setWho] = useState(people[0]?.id ?? 'p1');
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [used, setUsed] = useState<Record<string, string>>({});
  const now = useMemo(() => new Date(), []);
  if (!ready) return <PageLoader />;
  if (!me) return <Redirect href="/" />;
  if (!base) return <Redirect href="/home" />;
  const p = base.data;
  const detail = { ...(p.taxDetail[who] ?? { salary: p.incomes.filter((i) => i.personId === who && i.kind === 'salary').reduce((s, i) => s + i.amount, 0) }) };
  for (const f of FIELDS) if (typed[f.id] !== undefined) detail[f.id] = typedAmount(typed[f.id]) ?? 0;
  const result = taxFor(detail);
  const fix = trapFix(detail);
  const rows = allowanceRows(p, who);

  return (
    <Screen>
      <TextLink label="Home" icon="arrow-left" arrow={false} onPress={() => router.replace('/home')} />
      <Display>Tax</Display>
      <Body>{`${TAX_YEAR}, ${daysToTaxYearEnd(now)} days to 5 April.`}</Body>
      {people.length > 1 ? <Chips label="Whose" hideLabel layout="row" value={who} options={people.map((x) => ({ id: x.id, label: x.name }))} onChange={(v) => (setWho(v), setTyped({}), setUsed({}))} /> : null}
      <Segmented<Part>
        label="Part"
        value={part}
        options={[
          { id: 'allowances', label: 'Allowances' },
          { id: 'position', label: 'Your tax' },
        ]}
        onChange={setPart}
      />
      {part === 'allowances' ? (
        <View style={{ gap: S.md }}>
          {rows.map((r) => (
            <Card key={r.id} style={{ gap: S.sm }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <Heading>{r.label}</Heading>
                <Text style={T.title}>{money(left(r))} left</Text>
              </View>
              <Meter share={r.used / Math.max(1, r.limit + (r.extra ?? 0))} label={`${r.label}: ${money(r.used)} used`} />
              <Small>{`${money(r.used)} used of ${money(r.limit)}${r.extra ? `, plus ${money(r.extra)} carried forward` : ''}. ${r.note ?? ''}`}</Small>
              {canModel ? <Field label="Used so far (£)" value={used[r.id] ?? String(r.used)} onChangeText={(v) => setUsed({ ...used, [r.id]: v })} keyboardType="number-pad" /> : null}
            </Card>
          ))}
          {canModel ? (
            <Button
              kind="secondary"
              label="Save what’s used"
              disabled={!Object.keys(used).length}
              onPress={async () => {
                const patch = Object.fromEntries(Object.entries(used).map(([k, v]) => [k, typedAmount(v) ?? 0]));
                await savePlan({ id: base.id, name: base.name, kind: 'base', data: { ...p, allowances: { ...p.allowances, [who]: { ...p.allowances[who], ...patch } } } });
                setUsed({});
              }}
            />
          ) : (
            <Note icon="monitor">{WEB_ONLY_LINE}</Note>
          )}
        </View>
      ) : (
        <View style={{ gap: S.lg }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
            <StatTile label="Income tax" value={money(result.incomeTax + result.dividendTax)} />
            <StatTile label="National Insurance" value={money(result.nationalInsurance)} />
            <StatTile label="Take-home" value={money(result.takeHome)} />
            <StatTile label="On the next £1" value={pct(result.marginalRate)} valueStyle={result.inTrap ? { color: C.short } : undefined} line={result.inTrap ? 'In the £100,000 trap' : undefined} />
          </View>
          {fix ? (
            <Card style={{ gap: S.sm, borderLeftWidth: 3, borderLeftColor: C.short }}>
              <Heading>You’re in the £100,000 trap</Heading>
              <Body>{`Between £100,000 and £${RULES.additionalFrom.toLocaleString('en-GB')} the personal allowance goes, so each extra pound costs ${pct(result.marginalRate)}. Salary sacrifice of ${money(fix.sacrifice)} into your pension would bring you out and save about ${money(fix.saves)} in tax and National Insurance this year.`}</Body>
              <Small>Ask your employer whether they offer it. It also keeps tax-free childcare, which stops at £100,000.</Small>
            </Card>
          ) : null}
          <Section title="Your income this year" line={canModel ? 'Before tax. Change any number and the tax follows.' : undefined}>
            <Card style={{ gap: S.md }}>
              {FIELDS.map((f) =>
                canModel ? (
                  <Field key={f.id} label={`${f.label} (£)`} value={typed[f.id] ?? String(detail[f.id] ?? 0)} onChangeText={(v) => setTyped({ ...typed, [f.id]: v })} keyboardType="number-pad" />
                ) : (
                  <View key={f.id} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={T.label}>{f.label}</Text>
                    <Text style={T.lead}>{money(detail[f.id] ?? 0)}</Text>
                  </View>
                ),
              )}
              {canModel ? (
                <Button
                  kind="secondary"
                  label="Save my tax position"
                  onPress={async () => {
                    await savePlan({ id: base.id, name: base.name, kind: 'base', data: { ...p, taxDetail: { ...p.taxDetail, [who]: detail } } });
                    track('tax_position_checked', { inTrap: result.inTrap });
                    setTyped({});
                  }}
                />
              ) : null}
            </Card>
          </Section>
          <Small>{`England, Wales and Northern Ireland rates for ${TAX_YEAR}. A planning estimate, not tax advice.`}</Small>
        </View>
      )}
    </Screen>
  );
}
