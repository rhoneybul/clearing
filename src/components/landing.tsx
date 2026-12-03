import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';

import { CreditLink, PhotoCard, Sink, TopShade } from '@/components/board';
import { ConsentBanner } from '@/components/consent';
import { Lockup } from '@/components/logo-loader';
import { Button, Card, Photo, Row, Rows } from '@/components/ui';
import { storedConsent, track } from '@/lib/analytics';
import { APP, isCoaching } from '@/lib/brand';
import type { Consent } from '@/lib/consent';
import { deepShade, heroScreen, landingGoals, landingWays, priceLine, proofScreens, railScreens, type ProofScreen, type StoreButton } from '@/lib/landing';
import { useStore } from '@/lib/store';
import { C, F, GUTTER, R, S, T } from '@/lib/theme';

const PAGE_W = 1080;
const HERO_PHONE_W = 300;
/** How far the hero's phone hangs below the photo, into the words under it. */
const HERO_PHONE_SINK = 120;
/** The accent's deep shade: the Why band's ground, white words on it (4.5:1 and up, as the accent already is on white). */
const DEEP = deepShade(C.accent);

/**
 * The public landing page, a good one from the first deploy, built on Naz's
 * landing page and Etapa's website in the house style: a full-bleed photo
 * (`APP.heroPhoto`) sinking into the canvas with the promise in Space
 * Grotesk at display size and one clear way in (a pill to each store once
 * the apps are in one, the web app a quiet link), and on a laptop the app
 * itself in a phone beside it; the app's real screens in phone frames;
 * how it works in three big numbered steps; the catalogue's photos; why,
 * on a band in the accent's deep shade; the last call over a second photo
 * with the price once payments are on; and a footer with who runs it. It
 * sells rather than informs (Nov 2026: no boxed photo, no rows of
 * icon cards), as the app builder's prototype landing does. Naz's cookie banner asks
 * about counting while analytics is on. Every word comes from
 * src/lib/brand.ts or the app's own data (src/lib/landing.ts). Shown on the
 * web to anyone signed out; the iOS and Android apps go straight to sign-in.
 */
export function Landing() {
  const { width, height } = useWindowDimensions();
  const { integrations } = useStore();
  const wide = width >= 768;
  const gutter = wide ? 40 : GUTTER;
  const heroHeight = Math.max(440, Math.min(height * 0.72, 720));
  const ways = landingWays(APP.stores, isCoaching());
  const price = priceLine(integrations.billing);
  const goals = landingGoals();
  const proof = proofScreens(APP.screens);
  const heroPhone = wide ? heroScreen(proof) : undefined;
  const rail = railScreens(proof, heroPhone);
  const pageRight = Math.max(gutter, (width - PAGE_W) / 2 + gutter);
  const endPhoto = goals[1]?.photo ?? goals[0]?.photo ?? APP.heroPhoto;

  const [consent, setConsentState] = useState<Consent | 'pending' | null>(null);
  const [asking, setAsking] = useState(false);
  const [room, setRoom] = useState(0);
  const counts = !!integrations.posthog;
  useEffect(() => {
    if (!counts) return;
    storedConsent().then((c) => {
      setConsentState(c);
      setAsking(c === 'pending');
    });
  }, [counts]);

  const page = { width: '100%', maxWidth: PAGE_W, alignSelf: 'center', paddingHorizontal: gutter } as const;
  const go = (href: string) => router.push(href as any);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ minHeight: '100%', paddingBottom: asking ? room : 0 }}>
        <View>
          <Photo uri={APP.heroPhoto?.url} ratio={width / heroHeight} radius={0} icon="image" iconHigh label={APP.heroPhoto?.caption}>
            <TopShade />
            <Sink to={C.bg} from={0.4} />
            <View style={{ position: 'absolute', top: 0, left: 0, right: 0, paddingTop: S.lg }}>
              <View style={{ ...page, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Lockup color={APP.heroPhoto ? C.onPhoto : C.ink} />
                <FooterLink label="Sign in" onPress={() => go('/sign-in')} color={APP.heroPhoto ? C.onPhoto : C.ink} />
              </View>
            </View>
          </Photo>
          <View style={{ marginTop: wide ? -150 : -104, ...page }}>
            <Text accessibilityRole="header" aria-level={1} style={[wide ? T.heroWide : T.hero, { maxWidth: heroPhone ? PAGE_W - 2 * gutter - HERO_PHONE_W - 64 : 820 }]}>
              {APP.tagline}
            </Text>
          </View>
        </View>

        <View style={page}>
          <View style={{ paddingTop: S.lg, gap: S.xl, maxWidth: heroPhone ? 560 : 640 }}>
            <Text style={T.bodyLarge}>{APP.description}</Text>
            <Ways ways={ways} wide={wide} />
            {APP.heroPhoto ? <CreditLink photo={APP.heroPhoto} /> : null}
          </View>

          {rail.length ? <Block title="Inside the app" line={`What you get the day you sign up to ${APP.name}.`} /> : null}
        </View>
        {rail.length ? <ProofRail proof={rail} wide={wide} gutter={gutter} /> : null}

        <View style={page}>
          <Block title="How it works" />
          <View style={{ flexDirection: wide ? 'row' : 'column', gap: wide ? S.xxxl : S.xxl }}>
            {APP.steps.slice(0, 3).map((step, i) => (
              <View key={step.title} style={{ flex: wide ? 1 : undefined, gap: S.sm }}>
                <Text style={T.statLarge}>{i + 1}</Text>
                <Text style={T.h3}>{step.title}</Text>
                <Text style={T.body}>{step.body}</Text>
              </View>
            ))}
          </View>
        </View>

        {goals.length ? (
          <>
            <View style={page}>
              <Block title="What you train for" />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: S.md, paddingHorizontal: Math.max(gutter, (width - PAGE_W) / 2 + gutter) }}>
              {goals.map((g) => (
                <PhotoCard key={g.id} uri={g.photo?.url} ratio={4 / 5} title={g.title} line={g.line} credit={g.photo} compact style={{ width: wide ? 300 : 248 }} to={C.surface} />
              ))}
            </ScrollView>
          </>
        ) : null}

        <View style={{ marginTop: wide ? 112 : 72, backgroundColor: DEEP, paddingVertical: wide ? 112 : 64 }}>
          <View style={page}>
            <Text accessibilityRole="header" aria-level={2} style={[wide ? T.heroWide : T.hero, { color: C.onPhoto, maxWidth: 760 }]}>
              Why {APP.name}
            </Text>
            <View style={{ flexDirection: wide ? 'row' : 'column', gap: wide ? S.xxxl : S.xxl, marginTop: wide ? 56 : S.xxxl }}>
              {APP.features.map((f) => (
                <View key={f.title} style={{ flex: wide ? 1 : undefined, gap: S.sm }}>
                  <Text style={[T.display, { color: C.onPhoto }]}>{f.title}</Text>
                  <Text style={[T.body, { color: C.onPhotoMid }]}>{f.body}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>

        <View>
          {endPhoto ? (
            <Photo uri={endPhoto.url} ratio={width / (wide ? 560 : 360)} radius={0} icon="image" iconHigh label={endPhoto.caption}>
              <Sink to={C.bg} from={0.3} />
            </Photo>
          ) : null}
          <View style={{ ...page, marginTop: endPhoto ? (wide ? -150 : -104) : wide ? 112 : 72 }}>
            <View style={{ gap: S.lg, maxWidth: 640 }}>
              <Text accessibilityRole="header" aria-level={2} style={[wide ? T.heroWide : T.hero]}>
                Start with {APP.name}
              </Text>
              {price ? <Text style={T.bodyLarge}>{price}</Text> : null}
              <Ways ways={ways} wide={wide} />
              {endPhoto ? <CreditLink photo={endPhoto} /> : null}
            </View>
          </View>
        </View>

        <View style={page}>
          <Footer onCookies={counts ? () => setAsking(true) : undefined} />
        </View>
        {/* Last, so it is drawn over the photo's foot and the words under it. */}
        {heroPhone ? (
          <View style={{ position: 'absolute', right: pageRight, top: heroHeight + HERO_PHONE_SINK - Math.round(HERO_PHONE_W * 2.05) }}>
            <ProofPhone proof={heroPhone} width={HERO_PHONE_W} />
          </View>
        ) : null}
      </ScrollView>
      {counts && asking && consent !== null ? (
        <ConsentBanner
          now={consent}
          onLayout={(e) => setRoom(e.nativeEvent.layout.height)}
          onAnswer={(c) => {
            setConsentState(c);
            setAsking(false);
          }}
        />
      ) : null}
    </View>
  );
}

/** A section's heading, Naz's: Space Grotesk over one line of DM Sans. */
function Block({ title, line }: { title: string; line?: string }) {
  const wide = useWindowDimensions().width >= 768;
  return (
    <View style={{ paddingTop: wide ? 88 : 56, paddingBottom: S.lg, gap: S.sm }}>
      <Text accessibilityRole="header" aria-level={2} style={wide ? T.hero : T.display}>
        {title}
      </Text>
      {line ? <Text style={[T.body, { maxWidth: 560 }]}>{line}</Text> : null}
    </View>
  );
}

/** The way in: a pill to each store, the web app a quiet link; or the one ink pill and sign-in. */
function Ways({ ways, wide }: { ways: ReturnType<typeof landingWays>; wide: boolean }) {
  return (
    <View style={{ gap: S.sm, maxWidth: wide ? 420 : undefined }}>
      {ways.stores.map((s, i) => (
        <StorePill key={s.store} store={s} primary={i === 0} />
      ))}
      {ways.primary ? (
        <Button
          label={ways.primary.label}
          onPress={() => {
            track('landing_way_tapped', { way: 'web' });
            router.push(ways.primary!.href as any);
          }}
        />
      ) : null}
      <Pressable
        onPress={() => {
          track('landing_way_tapped', { way: ways.stores.length ? 'web' : 'sign-in' });
          router.push(ways.quiet.href as any);
        }} accessibilityRole="link" style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
        <Text style={{ fontFamily: F.medium, fontSize: 14, color: C.inkMid, textDecorationLine: 'underline' }}>{ways.quiet.label}</Text>
      </Pressable>
    </View>
  );
}

/** A store's pill, as the stores' badges word it (Naz's): the first ink, the second raised. The stores' own marks, which Feather doesn't draw. */
function StorePill({ store, primary }: { store: StoreButton; primary: boolean }) {
  const ink = primary ? C.onInk : C.ink;
  return (
    <Pressable
      onPress={() => {
        track('landing_way_tapped', { way: store.store });
        Linking.openURL(store.url);
      }}
      accessibilityRole="link"
      accessibilityLabel={store.label}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: S.md, height: 56, paddingLeft: S.xl, paddingRight: S.xxl, borderRadius: R.pill, backgroundColor: primary ? C.ink : C.surface, borderWidth: primary ? 0 : 1, borderColor: C.line, opacity: pressed ? 0.8 : 1 })}>
      <MaterialCommunityIcons name={store.icon} size={26} color={ink} />
      <View>
        <Text style={{ fontFamily: F.displayMedium, fontSize: 12, lineHeight: 14, color: ink, opacity: 0.8 }}>{store.lead}</Text>
        <Text style={{ fontFamily: F.display, fontSize: 18, lineHeight: 22, color: ink }}>{store.name}</Text>
      </View>
    </Pressable>
  );
}

/** Inside the app: each screen in a phone frame, a rail on a phone, three across on a laptop. */
function ProofRail({ proof, wide, gutter }: { proof: ProofScreen[]; wide: boolean; gutter: number }) {
  const { width } = useWindowDimensions();
  const frameW = wide ? 300 : 264;
  const items = proof.map((p) => (
    <View key={p.title} style={{ width: frameW, gap: S.md }}>
      <ProofPhone proof={p} width={frameW} />
      <View style={{ gap: 2 }}>
        <Text style={T.title}>{p.title}</Text>
        <Text style={T.small}>{p.line}</Text>
      </View>
    </View>
  ));
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: wide ? S.xxl : S.lg, paddingHorizontal: Math.max(gutter, (width - PAGE_W) / 2 + gutter) }}>
      {items}
    </ScrollView>
  );
}

/** One of the app's screens in its phone: a real screenshot. */
function ProofPhone({ proof, width }: { proof: ProofScreen; width: number }) {
  return (
    <PhoneFrame width={width} label={`${proof.title}: ${proof.line}`}>
      <Image source={{ uri: `/landing/${proof.file}` }} resizeMode="cover" style={{ width: '100%', height: '100%' }} />
    </PhoneFrame>
  );
}

/** A phone's outline round a screen: ink at 10pt, 40pt corners, the canvas inside. */
function PhoneFrame({ width, label, children }: { width: number; label: string; children: React.ReactNode }) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width, height: Math.round(width * 2.05), borderRadius: 40, borderWidth: 10, borderColor: C.raised, backgroundColor: C.bg, overflow: 'hidden' }}>
      <View pointerEvents="none" style={{ flex: 1 }}>
        {children}
      </View>
    </View>
  );
}

/** The footer: who runs it and their registered details, the legal pages, the credits and the cookie settings. */
function Footer({ onCookies }: { onCookies?: () => void }) {
  return (
    <View style={{ marginTop: S.xxxl * 2, paddingVertical: S.xl, borderTopWidth: 1, borderColor: C.line, gap: S.sm }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: S.xl }}>
        <FooterLink label="Privacy" onPress={() => router.push('/privacy')} />
        <FooterLink label="Terms" onPress={() => router.push('/terms')} />
        <FooterLink label="Photo credits" onPress={() => router.push('/credits' as any)} />
        <FooterLink label={APP.supportEmail} onPress={() => Linking.openURL(`mailto:${APP.supportEmail}`)} />
        {onCookies ? <FooterLink label="Cookie settings" onPress={onCookies} /> : null}
      </View>
      <Text style={T.small}>
        © {new Date().getFullYear()} {APP.operator}
        {APP.registration ? `, ${APP.registration}` : ''}
      </Text>
    </View>
  );
}

function FooterLink({ label, onPress, color = C.inkMid }: { label: string; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
      <Text style={{ fontFamily: F.semibold, fontSize: 14, color }}>{label}</Text>
    </Pressable>
  );
}
