import { Redirect, router } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { PhotoCard, StatTile } from '@/components/board';
import { Meter } from '@/components/chart';
import { PageLoader } from '@/components/logo-loader';
import { Body, Card, Chip, Heading, Row, Rows, Screen, Section, Small, Title } from '@/components/ui';
import { APP } from '@/lib/brand';
import { nextThings } from '@/lib/finance/allowances';
import { money, pct, shortMoney } from '@/lib/finance/plan';
import { PHOTOS } from '@/lib/finance/photos';
import { lastsToAge, project, successRate } from '@/lib/finance/project';
import { planFromAnswers } from '@/lib/finance/start';
import { daysToTaxYearEnd } from '@/lib/finance/tax';
import { fiNumber, fiProgress, growthThisTaxYear, invested, lagging, netWorth } from '@/lib/finance/wealth';
import { whatIfName } from '@/lib/finance/whatif';
import { greeting } from '@/lib/home';
import { asksAtOpen } from '@/lib/onboarding';
import { useStore } from '@/lib/store';
import { C, S, T } from '@/lib/theme';
import { usePlans } from '@/lib/usePlan';

/**
 * Home: the answer first. How likely the plan is to last, progress to
 * financial independence, the pots lagging behind, the next things worth
 * doing before 5 April, and the what-ifs they've saved. Read-only here and in
 * the apps; changes are made on Wealth, Plan and Tax.
 */
export default function Home() {
  const { ready, me, savePlan } = useStore();
  const { base, whatIfs } = usePlans();
  const making = useRef(false);
  // A member with no plan yet gets one from their onboarding answers, once.
  useEffect(() => {
    if (!ready || !me || me.role !== 'member' || base || making.current) return;
    if (asksAtOpen({ role: me.role, record: me.onboarding, hasProgram: false, deviceSeen: true })) return;
    making.current = true;
    savePlan({ name: 'Base plan', kind: 'base', data: planFromAnswers(me.onboarding?.answers ?? {}, me.name) }).finally(() => (making.current = false));
  }, [ready, me, base, savePlan]);

  if (!ready) return <PageLoader />;
  if (!me) return <Redirect href="/" />;
  if (asksAtOpen({ role: me.role, record: me.onboarding, hasProgram: !!base, deviceSeen: true })) return <Redirect href="/onboarding" />;
  if (!base) return <PageLoader />;
  return <Board />;
}

function Board() {
  const me = useStore().me!;
  const { base, whatIfs } = usePlans();
  const now = useMemo(() => new Date(), []);
  const plan = base!.data;
  const proj = useMemo(() => project(plan, { today: now }), [plan, now]);
  const success = useMemo(() => (plan.pots.length || plan.incomes.length ? successRate(plan, 200, { today: now }) : null), [plan, now]);
  const fi = fiProgress(plan);
  const lag = lagging(plan, now);
  const things = nextThings(plan, now);
  const growth = growthThisTaxYear(plan, now);
  const days = daysToTaxYearEnd(now);
  const empty = !plan.pots.length;

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: S.md }}>
        <Title style={{ flex: 1 }}>{greeting(now, me.name)}</Title>
        <Pressable onPress={() => router.push('/account')} accessibilityRole="button" accessibilityLabel="Your account" hitSlop={6}>
          <Avatar name={me.name} photoPath={me.photoPath} size={56} />
        </Pressable>
      </View>

      {empty ? (
        <PhotoCard uri={PHOTOS.path.url} credit={PHOTOS.path} ratio={4 / 3} title="Start with your pots" line="Add each pension, ISA and savings account. The plan builds from them." icon="layers" onPress={() => router.push('/wealth')} label="Add your pots" badge={{ text: 'First step', live: true }} />
      ) : (
        <Card style={{ gap: S.md }}>
          <Text style={T.label}>Your base plan lasts to {plan.assumptions.planToAge} in</Text>
          <Text style={[T.statLarge, { color: success === null ? C.ink : success < 0.75 ? C.short : success >= 0.85 ? C.accent : C.ink }]} accessibilityLabel={success === null ? '' : `${Math.round(success * 100)} percent likely to last`}>
            {success === null ? '–' : pct(success)}
          </Text>
          <Body>
            {proj.firstShortfall
              ? `of the markets we tested. On steady growth it runs short in ${proj.firstShortfall.year}, when you’re ${lastsToAge(plan, proj)}: try a what-if to close the gap.`
              : 'of the markets we tested it against, good years and bad.'}
          </Body>
          <Small>Today’s money. A planning estimate, not advice.</Small>
        </Card>
      )}

      {!empty && !plan.expenses.length ? (
        <Card onPress={() => router.push('/plan')} label="Add your spending" style={{ gap: S.sm }}>
          <Heading>Add what you spend</Heading>
          <Body>Without your spending and income, the plan can only say what your pots grow to. Add them on Plan, under Details.</Body>
        </Card>
      ) : null}

      <GoalCard />

      {fi !== null ? (
        <Card style={{ gap: S.md }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Heading>Financial independence</Heading>
            <Text style={T.title}>{pct(fi)}</Text>
          </View>
          <Meter share={fi} label="Progress to financial independence" />
          <Small>
            {shortMoney(invested(plan))} of {shortMoney(fiNumber(plan))}: 25 years of your living spending.
          </Small>
        </Card>
      ) : null}

      {lag.length ? (
        <Card style={{ gap: S.sm }} onPress={() => router.push(`/pot?id=${lag[0].pot.id}`)} label={`Lagging: ${lag[0].pot.provider}`}>
          <Heading style={{ color: C.short }}>{lag.length === 1 ? `${lag[0].pot.provider} is lagging` : `${lag.length} pots are lagging`}</Heading>
          <Body>
            {lag[0].why === 'growth'
              ? `It grew ${pct(lag[0].growth, 1)} in the last year, against ${pct(lag[0].average, 1)} across your other pots.`
              : `Its charge of ${lag[0].pot.feePct}% a year is high: see what moving it would add.`}
          </Body>
        </Card>
      ) : null}

      {things.length ? (
        <Section title="Before 5 April" line={`${days} days left in this tax year.`}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
            {things.map((t) => (
              <Chip key={t.id} label={t.label} role="button" onPress={() => router.push(t.href as never)} />
            ))}
          </View>
        </Section>
      ) : null}

      {!empty ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
          <StatTile label="Net worth" value={shortMoney(netWorth(plan))} />
          <StatTile label="This tax year" value={`${growth.pounds >= 0 ? '+' : ''}${shortMoney(growth.pounds)}`} line={`${pct(growth.share, 1)} since 6 April`} />
        </View>
      ) : null}

      <Section title="Your what-ifs" line={whatIfs.length ? undefined : 'Retire at 57, a crash, a career break: test one against your base plan.'}>
        <Rows>
          {whatIfs.slice(0, 4).map((w) => {
            const p = project(w.data, { today: now });
            return <Row key={w.id} icon="git-branch" title={w.name || whatIfName(w.changes)} line={p.firstShortfall ? `Runs short in ${p.firstShortfall.year}` : `Lasts to ${w.data.assumptions.planToAge}`} onPress={() => router.push(`/plan?id=${w.id}`)} />;
          })}
          <Row icon="plus" title="Try a what-if" line="On Plan" onPress={() => router.push('/plan?view=whatif')} />
        </Rows>
      </Section>

      <Section title="More">
        <Rows>
          <Row icon="shuffle" title="Drawdown order" line={`Lifetime tax ${money(proj.lifetimeTax)} on your current order`} onPress={() => router.push('/drawdown')} />
          <Row icon="percent" title="Tax and allowances" line="What’s left this year, and your exact position" onPress={() => router.push('/tax')} />
          <Row icon="message-circle" title={`Ask your ${APP.ownerWord}`} line="A UK financial planner" onPress={() => router.push('/coach')} />
        </Rows>
      </Section>
    </Screen>
  );
}

/** What they're working towards, as a photo card: the goal they gave in onboarding, and when the first of them stops work. */
function GoalCard() {
  const { base } = usePlans();
  const me = useStore().me!;
  const plan = base!.data;
  const first = [...plan.people.filter((x) => !x.child)].sort((a, b) => a.born + a.retireAge - (b.born + b.retireAge))[0];
  if (!first) return null;
  const photo = PHOTOS.retire;
  const goal = plan.goal ?? me.goal;
  return (
    <PhotoCard
      uri={photo.url}
      credit={photo}
      ratio={16 / 9}
      title={`Stopping work in ${first.born + first.retireAge}`}
      line={goal && !/^retire-/.test(goal) ? goal : `${first.name} at ${first.retireAge}. Test another age on Plan.`}
      icon="sun"
      onPress={() => router.push('/plan')}
      label="Your plan"
    />
  );
}
