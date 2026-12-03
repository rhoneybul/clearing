import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Lockup } from '@/components/logo-loader';
import { SignInWith } from '@/components/sign-in-with';
import { Body, Button, Display, ErrorText, Field, Note, Small, Screen, TextLink } from '@/components/ui';
import { readWaiting } from '@/lib/onboardingKept';
import { reportCaught } from '@/lib/sentry';
import { ONBOARDING } from '@/lib/progression';
import { useStore } from '@/lib/store';
import { S } from '@/lib/theme';

/** Create a member's account or sign in. A login without a profile yet finishes here too. The team's dashboard is its own login, at /admin. */
export default function SignIn() {
  const { backend, who, signIn, signUp, finishProfile } = useStore();
  const params = useLocalSearchParams<{ mode?: string }>();
  const needsProfile = !!who && 'needsProfile' in who;
  const [mode, setMode] = useState<'in' | 'up'>(needsProfile || params.mode === 'up' ? 'up' : 'in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Come from onboarding's end with answers waiting: what starts once they're in.
  const [waitingLine, setWaitingLine] = useState<string | null>(null);
  useEffect(() => {
    if (params.mode !== 'up') return;
    void readWaiting().then((w) => setWaitingLine(w?.start ? (ONBOARDING.signUpLine?.(w.answers) ?? null) : null));
  }, [params.mode]);

  async function go() {
    setBusy(true);
    setError(null);
    try {
      const profile = { name };
      if (needsProfile) await finishProfile(profile);
      else if (mode === 'in') await signIn(email.trim(), password);
      else if ((await signUp(email.trim(), password, profile)) === 'confirm-email') {
        setNotice('Check your email for a link to confirm your account, then sign in.');
        setMode('in');
        return;
      }
      router.replace('/');
    } catch (e: any) {
      reportCaught(e, needsProfile ? 'finish-profile' : mode === 'in' ? 'sign-in' : 'sign-up');
      setError(e?.message ?? 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const creating = needsProfile || mode === 'up';
  return (
    <Screen>
      <View style={{ gap: S.sm, marginTop: S.xl }}>
        <Lockup style={{ marginBottom: S.md }} />
        <Display>{needsProfile ? 'Finish setting up' : creating ? 'Create your account' : 'Sign in'}</Display>
        {creating && waitingLine ? <Body>{waitingLine}</Body> : null}
        {backend?.mode === 'local' ? <Small>Demo mode: everything stays on this device, and any password works.</Small> : null}
      </View>
      {notice ? <Note icon="mail">{notice}</Note> : null}
      {!needsProfile && <SignInWith onSignedIn={() => router.replace('/')} onError={setError} />}
      {!needsProfile && (
        <>
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
          <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete={creating ? 'new-password' : 'current-password'} />
        </>
      )}
      {creating && <Field label="Your name" value={name} onChangeText={setName} autoComplete="name" />}
      <ErrorText text={error} />
      <Button label={needsProfile ? 'Finish' : creating ? 'Create account' : 'Sign in'} onPress={go} busy={busy} />
      {!needsProfile && (
        <TextLink align="center" label={creating ? 'I already have an account' : 'Create an account'} onPress={() => setMode(creating ? 'in' : 'up')} />
      )}
    </Screen>
  );
}
