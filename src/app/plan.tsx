import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { Chips, Segmented, StatTile } from '@/components/board';
import { WealthChart } from '@/components/chart';
import { Choice, ChoiceGroup } from '@/components/choice';
import { PageLoader } from '@/components/logo-loader';
import { Body, Button, Card, Display, Field, Heading, IconButton, Note, Row, Rows, Screen, Section, Small, TextLink } from '@/components/ui';
import { track } from '@/lib/analytics';
import { WEB_ONLY_LINE, canModel } from '@/lib/canModel';
import { confirmAsync } from '@/lib/confirm';
import { typedAmount } from '@/lib/finance/edit';
import { adults, derivedEvents, money, pct, shortMoney, type Expense, type PlanDoc } from '@/lib/finance/plan';
import { lastsToAge, project, successRate, type Projection } from '@/lib/finance/project';
import { CHANGES, applyChanges, whatIfName } from '@/lib/finance/whatif';
import { useStore } from '@/lib/store';
import { C, R, S, T } from '@/lib/theme';
import type { Plan } from '@/lib/types';
import { usePlans } from '@/lib/usePlan';

type View3 = 'details' | 'timeline' | 'plan';

/**
 * Plan: the base plan and every what-if, each a whole plan of its own with
 * Details, a Timeline and the Plan (cashflow year by year to 100). A what-if
 * can be put side by side with the base plan, its shortfall years in red.
 * Changing anything (details, events, assumptions) is on the web only; the
 * apps show the plan and say where to change it.
 */
export default function PlanPage() {
  const { ready, me } = useStore();
  const { base, whatIfs } = usePlans();
  const params = useLocalSearchParams<{ id?: string; view?: string }>();
  const [id, setId] = useState<string | undefined>(params.id);
  const [making, setMaking] = useState(params.view === 'whatif');
  useEffect(() => {
    if (params.id) setId(params.id);
    if (params.view === 'whatif') setMaking(true);
  }, [params.id, params.view]);
  if (!ready) return <PageLoader />;
  if (!me) return <Redirect href="/" />;
  if (!base) return <Redirect href="/home" />;
  const current = whatIfs.find((w) => w.id === id) ?? base;

  return (
    <Screen>
      <Display>Plan</Display>
      <Chips
        label="Which plan"
        hideLabel
        layout="row"
        value={making ? 'new' : current.id}
        options={[{ id: base.id, label: 'Base plan' }, ...whatIfs.map((w) => ({ id: w.id, label: w.name || whatIfName(w.changes) })), ...(canModel ? [{ id: 'new', label: 'New what-if' }] : [])]}
        onChange={(v) => {
          if (v === 'new') return setMaking(true);
          setMaking(false);
          setId(v);
        }}
      />
      {making ? <NewWhatIf base={base} onMade={(p) => (setMaking(false), setId(p.id))} onCancel={() => setMaking(false)} /> : <OnePlan plan={current} base={base} key={current.id} />}
    </Screen>
  );
}

function NewWhatIf({ base, onMade, onCancel }: { base: Plan; onMade: (p: Plan) => void; onCancel: () => void }) {
  const { savePlan } = useStore();
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const partner = adults(base.data).length > 1;
  if (!canModel) return <Note icon="monitor">{WEB_ONLY_LINE}</Note>;
  return (
    <View style={{ gap: S.lg }}>
      <Body>A what-if is a copy of your base plan with a change or two. Change it as much as you like: your base plan stays as it is.</Body>
      <ChoiceGroup label="What changes">
        {CHANGES.filter((c) => partner || !c.needsPartner).map((c) => (
          <Choice key={c.id} multi label={c.label} line={c.line} selected={picked.includes(c.id)} onPress={() => setPicked((x) => (x.includes(c.id) ? x.filter((y) => y !== c.id) : [...x, c.id]))} />
        ))}
      </ChoiceGroup>
      <Button
        label={picked.length ? `Make “${whatIfName(picked)}”` : 'Pick a change'}
        disabled={!picked.length}
        busy={busy}
        onPress={async () => {
          setBusy(true);
          const made = await savePlan({ name: whatIfName(picked), kind: 'whatif', basedOn: base.id, changes: picked, data: applyChanges(base.data, picked), saved: true });
          setBusy(false);
          if (made) onMade(made);
        }}
      />
      <TextLink label="Cancel" arrow={false} tone="muted" onPress={onCancel} />
    </View>
  );
}

function OnePlan({ plan, base }: { plan: Plan; base: Plan }) {
  const [view, setView] = useState<View3>('plan');
  const { savePlan, removePlan } = useStore();
  const save = async (data: PlanDoc, part: string) => {
    await savePlan({ id: plan.id, name: plan.name, kind: plan.kind, basedOn: plan.basedOn, changes: plan.changes, data });
    track('plan_updated', { part });
  };
  return (
    <View style={{ gap: S.lg }}>
      <Segmented<View3>
        label="Part of the plan"
        value={view}
        options={[
          { id: 'details', label: 'Details' },
          { id: 'timeline', label: 'Timeline' },
          { id: 'plan', label: 'Plan' },
        ]}
        onChange={setView}
      />
      {view === 'details' ? <Details data={plan.data} save={(d) => save(d, 'details')} /> : null}
      {view === 'timeline' ? <Timeline data={plan.data} save={(d) => save(d, 'timeline')} /> : null}
      {view === 'plan' ? <Cashflow plan={plan} base={base} save={(d) => save(d, 'assumptions')} /> : null}
      {plan.kind === 'whatif' && canModel ? (
        <TextLink
          tone="muted"
          icon="trash-2"
          label="Delete this what-if"
          onPress={async () => {
            if (!(await confirmAsync(`Delete “${plan.name}”?`))) return;
            await removePlan(plan.id);
            router.replace('/plan');
          }}
        />
      ) : null}
    </View>
  );
}

// --- Plan: the cashflow, year by year ---------------------------------------

function Cashflow({ plan, base, save }: { plan: Plan; base: Plan; save: (d: PlanDoc) => Promise<void> }) {
  const now = useMemo(() => new Date(), []);
  const [compare, setCompare] = useState(false);
  const proj = useMemo(() => project(plan.data, { today: now }), [plan.data, now]);
  const baseProj = useMemo(() => (plan.id === base.id ? null : project(base.data, { today: now })), [plan.id, base, now]);
  const success = useMemo(() => successRate(plan.data, 300, { today: now }), [plan.data, now]);
  const baseSuccess = useMemo(() => (compare && plan.id !== base.id ? successRate(base.data, 300, { today: now }) : null), [compare, plan.id, base, now]);
  const marks = derivedEvents(plan.data).filter((e) => e.kind === 'retire').map((e) => ({ year: e.year, label: e.label }));
  const series = [{ label: plan.kind === 'base' ? 'Base plan' : plan.name, rows: proj.rows, colour: C.accent }];
  if (compare && baseProj) series.push({ label: 'Base plan', rows: baseProj.rows, colour: C.inkMid, dashed: true } as never);

  return (
    <View style={{ gap: S.lg }}>
      <Card style={{ gap: S.md }}>
        <WealthChart series={series} marks={marks} />
      </Card>
      {baseProj ? (
        <Button
          kind={compare ? 'primary' : 'secondary'}
          icon="columns"
          label={compare ? 'Comparing with your base plan' : 'Compare with your base plan'}
          onPress={() => {
            if (!compare) track('whatif_compared', { changes: plan.changes.length });
            setCompare(!compare);
          }}
        />
      ) : null}
      {compare && baseProj ? (
        <SideBySide a={{ name: plan.name, proj, success }} b={{ name: 'Base plan', proj: baseProj, success: baseSuccess ?? 0 }} data={plan.data} baseData={base.data} />
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
          <StatTile label="Likely to last" value={pct(success)} line="Of 300 markets tested" valueStyle={success < 0.75 ? { color: C.short } : undefined} />
          <StatTile label="Lasts to" value={String(lastsToAge(plan.data, proj))} line={proj.firstShortfall ? `Short from ${proj.firstShortfall.year}` : 'On steady growth'} valueStyle={proj.firstShortfall ? { color: C.short } : undefined} />
          <StatTile label="Lifetime tax" value={shortMoney(proj.lifetimeTax)} />
          <StatTile label="Left at the end" value={shortMoney(proj.estate)} line="Pots and home" />
        </View>
      )}
      <Years proj={proj} />
      <Assumptions data={plan.data} save={save} />
    </View>
  );
}

function SideBySide({ a, b, data, baseData }: { a: { name: string; proj: Projection; success: number }; b: { name: string; proj: Projection; success: number }; data: PlanDoc; baseData: PlanDoc }) {
  const rows: [string, (x: typeof a, d: PlanDoc) => string, (x: typeof a) => boolean][] = [
    ['Likely to last', (x) => pct(x.success), (x) => x.success < 0.75],
    ['Lasts to', (x, d) => String(lastsToAge(d, x.proj)), (x) => !!x.proj.firstShortfall],
    ['Years short', (x) => String(x.proj.shortfallYears.length), (x) => x.proj.shortfallYears.length > 0],
    ['Lifetime tax', (x) => shortMoney(x.proj.lifetimeTax), () => false],
    ['Left at the end', (x) => shortMoney(x.proj.estate), () => false],
  ];
  return (
    <Card style={{ gap: S.md }}>
      <View style={{ flexDirection: 'row' }}>
        <Text style={[T.label, { flex: 1.2 }]} />
        <Text style={[T.title, { flex: 1 }]} numberOfLines={2}>
          {a.name}
        </Text>
        <Text style={[T.title, { flex: 1, color: C.inkMid }]}>{b.name}</Text>
      </View>
      {rows.map(([label, value, bad]) => (
        <View key={label} style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: C.line, paddingTop: S.sm }}>
          <Text style={[T.label, { flex: 1.2 }]}>{label}</Text>
          <Text style={[T.lead, { flex: 1, color: bad(a) ? C.short : C.ink }]}>{value(a, data)}</Text>
          <Text style={[T.lead, { flex: 1, color: bad(b) ? C.short : C.inkMid }]}>{value(b, baseData)}</Text>
        </View>
      ))}
      {a.proj.shortfallYears.length ? <Small style={{ color: C.short }}>{`Short in ${a.proj.shortfallYears.length === 1 ? a.proj.shortfallYears[0] : `${a.proj.shortfallYears[0]} to ${a.proj.shortfallYears.at(-1)}`}.`}</Small> : null}
    </Card>
  );
}

/** The years as a table, one row each five years and every year that runs short. */
function Years({ proj }: { proj: Projection }) {
  const [all, setAll] = useState(false);
  const rows = proj.rows.filter((r, i) => all || i % 5 === 0 || r.shortfall > 0 || i === proj.rows.length - 1);
  const cell = { flex: 1, textAlign: 'right' as const };
  return (
    <Section title="Year by year" line="Income, spending, what the pots pay and the tax, in today’s money." action={<TextLink label={all ? 'Fewer years' : 'Every year'} arrow={false} onPress={() => setAll(!all)} />}>
      <Card style={{ gap: 0, paddingVertical: S.md }}>
        <View style={{ flexDirection: 'row', paddingBottom: S.sm }}>
          {['Year', 'Income', 'Spend', 'From pots', 'Tax'].map((h, i) => (
            <Text key={h} style={[T.caption, i ? cell : { width: 44 }]}>
              {h}
            </Text>
          ))}
        </View>
        {rows.map((r) => {
          const shortRow = r.shortfall > 0;
          const c = { color: shortRow ? C.short : C.ink };
          return (
            <View key={r.year} style={{ flexDirection: 'row', paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: shortRow ? C.shortSoft : 'transparent', borderRadius: shortRow ? R.xs : 0 }} accessible accessibilityLabel={`${r.year}: income ${money(r.salary + r.statePension + r.otherIncome)}, spending ${money(r.spending)}, from pots ${money(r.drawn)}, tax ${money(r.tax)}${shortRow ? `, short by ${money(r.shortfall)}` : ''}`}>
              <Text style={[T.small, c, { width: 44 }]}>{r.year}</Text>
              <Text style={[T.small, c, cell]}>{shortMoney(r.salary + r.statePension + r.otherIncome)}</Text>
              <Text style={[T.small, c, cell]}>{shortMoney(r.spending)}</Text>
              <Text style={[T.small, c, cell]}>{shortMoney(r.drawn)}</Text>
              <Text style={[T.small, c, cell]}>{shortMoney(r.tax)}</Text>
            </View>
          );
        })}
      </Card>
    </Section>
  );
}

function Assumptions({ data, save }: { data: PlanDoc; save: (d: PlanDoc) => Promise<void> }) {
  const a = data.assumptions;
  const [growth, setGrowth] = useState(String(+(a.growth * 100).toFixed(2)));
  const [inflation, setInflation] = useState(String(+(a.inflation * 100).toFixed(2)));
  const [toAge, setToAge] = useState(String(a.planToAge));
  const [busy, setBusy] = useState(false);
  return (
    <Section title="Assumptions" line="Growth after charges and before inflation; everything shown is in today’s money.">
      {canModel ? (
        <Card style={{ gap: S.lg }}>
          <Field label="Growth a year (%)" value={growth} onChangeText={setGrowth} keyboardType="decimal-pad" />
          <Field label="Inflation a year (%)" value={inflation} onChangeText={setInflation} keyboardType="decimal-pad" />
          <Field label="Plan to age" value={toAge} onChangeText={setToAge} keyboardType="number-pad" />
          <Chips
            label="Taking pensions"
            value={a.ufpls ? 'ufpls' : 'pcls'}
            options={[
              { id: 'ufpls', label: 'A quarter tax-free each time' },
              { id: 'pcls', label: 'Tax-free cash first' },
            ]}
            onChange={(v) => save({ ...data, assumptions: { ...a, ufpls: v === 'ufpls' } })}
          />
          <Button
            kind="secondary"
            label="Save assumptions"
            busy={busy}
            onPress={async () => {
              setBusy(true);
              const g = Number(growth) / 100;
              const i = Number(inflation) / 100;
              const age = Number(toAge);
              await save({ ...data, assumptions: { ...a, growth: Number.isFinite(g) ? Math.min(0.12, Math.max(0, g)) : a.growth, inflation: Number.isFinite(i) ? Math.min(0.1, Math.max(0, i)) : a.inflation, planToAge: age >= 70 && age <= 110 ? age : a.planToAge } });
              setBusy(false);
            }}
          />
        </Card>
      ) : (
        <Rows>
          <Row title="Growth" line={`${pct(a.growth, 1)} a year`} chevron={false} />
          <Row title="Inflation" line={`${pct(a.inflation, 1)} a year`} chevron={false} />
          <Row title="Plan to age" line={String(a.planToAge)} chevron={false} />
        </Rows>
      )}
    </Section>
  );
}

// --- Details: the household, incomes, spending, home ------------------------

function Details({ data, save }: { data: PlanDoc; save: (d: PlanDoc) => Promise<void> }) {
  const [d, setD] = useState<PlanDoc>(data);
  const [busy, setBusy] = useState(false);
  const year = new Date().getFullYear();
  const people = (f: (x: PlanDoc['people'][number]) => PlanDoc['people'][number], id: string) => setD({ ...d, people: d.people.map((x) => (x.id === id ? f(x) : x)) });
  const num = (s: string, fallback: number) => typedAmount(s) ?? fallback;
  if (!canModel) {
    return (
      <View style={{ gap: S.lg }}>
        <Rows>
          {d.people.map((x) => (
            <Row key={x.id} icon={x.child ? 'smile' : 'user'} title={x.name} line={x.child ? `${year - x.born}` : `${year - x.born}, stopping work at ${x.retireAge}, state pension at ${x.statePensionAge}`} chevron={false} />
          ))}
          {d.incomes.map((i) => (
            <Row key={i.id} icon="trending-up" title={`${d.people.find((x) => x.id === i.personId)?.name ?? ''}: ${i.label}`} line={`${money(i.amount)} a year`} chevron={false} />
          ))}
          {d.expenses.map((e) => (
            <Row key={e.id} icon="shopping-bag" title={e.label} line={expenseLine(e)} chevron={false} />
          ))}
        </Rows>
        <Note icon="monitor">{WEB_ONLY_LINE}</Note>
      </View>
    );
  }
  return (
    <View style={{ gap: S.lg }}>
      <Section title="Who’s in it">
        {d.people.map((x) => (
          <Card key={x.id} style={{ gap: S.md }}>
            <Field label="Name" value={x.name} onChangeText={(v) => people((p) => ({ ...p, name: v.slice(0, 40) }), x.id)} />
            <Field label="Age" value={String(year - x.born)} onChangeText={(v) => people((p) => ({ ...p, born: year - num(v, year - p.born) }), x.id)} keyboardType="number-pad" />
            {x.child ? null : (
              <>
                <Field label="Stops work at" value={String(x.retireAge)} onChangeText={(v) => people((p) => ({ ...p, retireAge: num(v, p.retireAge) }), x.id)} keyboardType="number-pad" />
                <Field label="State pension a week (£, from your forecast)" value={String(x.statePensionWeekly)} onChangeText={(v) => people((p) => ({ ...p, statePensionWeekly: num(v, p.statePensionWeekly) }), x.id)} keyboardType="decimal-pad" />
              </>
            )}
            {d.people.length > 1 && x.child ? <TextLink tone="muted" icon="x" label="Remove" arrow={false} onPress={() => setD({ ...d, people: d.people.filter((p) => p.id !== x.id) })} /> : null}
          </Card>
        ))}
        <TextLink label="Add a child" icon="plus" arrow={false} onPress={() => setD({ ...d, people: [...d.people, { id: `c_${Date.now().toString(36)}`, name: 'Child', born: year - 5, sex: 'female', retireAge: 0, statePensionAge: 0, statePensionWeekly: 0, child: true }] })} />
      </Section>

      <Section title="Income" line="Before tax, a year. A salary stops when its earner stops work.">
        {d.incomes.map((i) => (
          <Card key={i.id} style={{ gap: S.md }}>
            <Field label={`${d.people.find((x) => x.id === i.personId)?.name ?? ''}: ${i.label} (£)`} value={String(i.amount)} onChangeText={(v) => setD({ ...d, incomes: d.incomes.map((y) => (y.id === i.id ? { ...y, amount: num(v, y.amount) } : y)) })} keyboardType="number-pad" />
            <TextLink tone="muted" icon="x" label="Remove" arrow={false} onPress={() => setD({ ...d, incomes: d.incomes.filter((y) => y.id !== i.id) })} />
          </Card>
        ))}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
          {adults(d).map((x) => (
            <Button key={x.id} small kind="secondary" icon="plus" label={`${x.name}’s salary`} onPress={() => setD({ ...d, incomes: [...d.incomes, { id: `inc_${Date.now().toString(36)}`, personId: x.id, label: 'Salary', kind: 'salary', amount: 0 }] })} />
          ))}
          <Button small kind="secondary" icon="plus" label="Rental income" onPress={() => setD({ ...d, incomes: [...d.incomes, { id: `inc_${Date.now().toString(36)}`, personId: adults(d)[0].id, label: 'Rental', kind: 'rental', amount: 0 }] })} />
        </View>
      </Section>

      <Section title="Spending" line="A year, in today’s money. Goals and one-offs go on the timeline.">
        {d.expenses.map((e) => (
          <Card key={e.id} style={{ gap: S.md }}>
            <Field label={`${e.label} (£)`} value={String(e.amount)} onChangeText={(v) => setD({ ...d, expenses: d.expenses.map((y) => (y.id === e.id ? { ...y, amount: num(v, y.amount) } : y)) })} keyboardType="number-pad" />
            <Small>{expenseLine(e)}</Small>
            <TextLink tone="muted" icon="x" label="Remove" arrow={false} onPress={() => setD({ ...d, expenses: d.expenses.filter((y) => y.id !== e.id) })} />
          </Card>
        ))}
        <Button small kind="secondary" icon="plus" label="Household spending" onPress={() => setD({ ...d, expenses: [...d.expenses, { id: `exp_${Date.now().toString(36)}`, label: 'Household spending', amount: 0, kind: 'living' }] })} />
      </Section>

      <Section title="Your home">
        <Card style={{ gap: S.md }}>
          <Field label="Worth (£)" value={String(d.home.value)} onChangeText={(v) => setD({ ...d, home: { ...d.home, value: num(v, d.home.value) } })} keyboardType="number-pad" />
          <Field label="Left on the mortgage (£)" value={String(d.home.mortgage)} onChangeText={(v) => setD({ ...d, home: { ...d.home, mortgage: num(v, d.home.mortgage) } })} keyboardType="number-pad" />
          <Field label="Mortgage paid off in (year)" value={d.home.mortgageEndsYear ? String(d.home.mortgageEndsYear) : ''} onChangeText={(v) => setD({ ...d, home: { ...d.home, mortgageEndsYear: typedAmount(v) ?? undefined } })} keyboardType="number-pad" />
        </Card>
      </Section>

      <Button
        label="Save details"
        busy={busy}
        onPress={async () => {
          setBusy(true);
          await save(d);
          setBusy(false);
        }}
      />
    </View>
  );
}

function expenseLine(e: Expense): string {
  const when = e.everyYears ? `every ${e.everyYears} years from ${e.fromYear}` : e.fromYear !== undefined && e.fromYear === e.toYear ? `in ${e.fromYear}` : e.fromYear !== undefined || e.toYear !== undefined ? `${e.fromYear ?? 'now'} to ${e.toYear ?? 'for life'}` : 'every year, for life';
  return `${money(e.amount)} a year, ${when}${e.eventId ? ', moving with its event' : ''}`;
}

// --- Timeline: events, and the costs that move with them --------------------

function Timeline({ data, save }: { data: PlanDoc; save: (d: PlanDoc) => Promise<void> }) {
  const [label, setLabel] = useState('');
  const [when, setWhen] = useState('');
  const [cost, setCost] = useState('');
  const year = new Date().getFullYear();
  const events = [...derivedEvents(data).map((e) => ({ ...e, mine: false })), ...data.events.map((e) => ({ ...e, mine: true, derived: false as const }))].sort((a, b) => a.year - b.year);
  const goals = data.expenses.filter((e) => e.kind === 'goal' && !e.eventId);
  const nudge = (id: string, by: number) => save({ ...data, events: data.events.map((e) => (e.id === id ? { ...e, year: Math.max(year, e.year + by) } : e)) });
  return (
    <View style={{ gap: S.lg }}>
      <Rows>
        {events.map((e) => {
          const linked = data.expenses.filter((x) => x.eventId === e.id);
          return (
            <Row
              key={e.id}
              icon={e.mine ? 'flag' : 'clock'}
              title={`${e.year}: ${e.label}`}
              line={linked.length ? linked.map((x) => `${x.label}, ${money(x.amount)} a year from here`).join('\n') : e.mine ? 'Your event' : 'From your details'}
              chevron={false}
              right={
                e.mine && canModel ? (
                  <View style={{ flexDirection: 'row', gap: S.xs }}>
                    <IconButton icon="chevron-left" label={`Move ${e.label} a year earlier`} onPress={() => nudge(e.id, -1)} />
                    <IconButton icon="chevron-right" label={`Move ${e.label} a year later`} onPress={() => nudge(e.id, 1)} />
                  </View>
                ) : null
              }
            />
          );
        })}
        {goals.map((g) => (
          <Row key={g.id} icon="target" title={`${g.fromYear ?? year}: ${g.label}`} line={expenseLine(g)} chevron={false} />
        ))}
      </Rows>
      {canModel ? (
        <Card style={{ gap: S.md }}>
          <Heading>Add an event</Heading>
          <Field label="What happens" value={label} onChangeText={setLabel} placeholder="Sam starts university" />
          <Field label="Year" value={when} onChangeText={setWhen} keyboardType="number-pad" placeholder={String(year + 5)} />
          <Field label="What it costs a year (£, optional)" value={cost} onChangeText={setCost} keyboardType="number-pad" placeholder="9,000" />
          <Small>A cost on an event moves with it: move the event, and its cost goes too.</Small>
          <Button
            kind="secondary"
            label="Add it"
            disabled={!label.trim() || !(Number(when) >= year)}
            onPress={async () => {
              const id = `evt_${Date.now().toString(36)}`;
              const y = Number(when);
              const amount = typedAmount(cost);
              const extra: Expense[] = amount ? [{ id: `exp_${Date.now().toString(36)}`, label: label.trim().slice(0, 60), amount, kind: 'goal', fromYear: y, toYear: y, eventId: id }] : [];
              await save({ ...data, events: [...data.events, { id, label: label.trim().slice(0, 60), year: y }], expenses: [...data.expenses, ...extra] });
              setLabel('');
              setWhen('');
              setCost('');
            }}
          />
        </Card>
      ) : (
        <Note icon="monitor">{WEB_ONLY_LINE}</Note>
      )}
    </View>
  );
}

