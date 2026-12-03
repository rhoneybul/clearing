import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { AButton, AH1, AInput, AMuted, AText, Panel } from '@/components/admin';
import { BrandMark } from '@/components/brand-mark';
import { Lockup } from '@/components/logo-loader';
import { APP, hasCoach } from '@/lib/brand';
import { openSide } from '@/lib/openSide';
import { useStore } from '@/lib/store';
import { A, S } from '@/lib/theme';

/**
 * The dashboard's own login, apart from the app's: Google
 * or an email and password, open to the team's emails (OWNER_EMAIL) and, where
 * the app has coaches, a coach with the coach code. Signing in here never signs
 * anyone in to the app, nor the other way round (src/lib/side.ts).
 */
export function DashboardSignIn() {
  const { backend, who, integrations, signIn, signUp, signInWith, finishProfile, signOut } = useStore();
  // A login with no account here finishes as a coach, where the app has coaches; otherwise it isn't the team's.
  const needsProfile = !!who && 'needsProfile' in who && hasCoach();
  const notTeam = (!!who && 'notTeam' in who) || (!!who && 'needsProfile' in who && !hasCoach());
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [coachCode, setCoachCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function run(step: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await step();
    } catch (e: any) {
      setError(e?.message ?? 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }
  const go = () =>
    run(async () => {
      if (needsProfile) return finishProfile({ name, coachCode });
      if (mode === 'in') return signIn(email.trim(), password);
      if ((await signUp(email.trim(), password, { name })) === 'confirm-email') {
        setNotice('Check your email for a link to confirm it, then sign in.');
        setMode('in');
      }
    });

  return (
    <ScrollView style={{ flex: 1, backgroundColor: A.bg }} contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: S.xl }}>
      <Panel style={{ width: '100%', maxWidth: 400, gap: S.lg }}>
        <Lockup color={A.text} />
        <View style={{ gap: S.xs }}>
          <AH1>{needsProfile ? 'Finish setting up' : `${APP.name} dashboard`}</AH1>
          <AText>{needsProfile ? 'You need the coach code to see your members here.' : 'For the team. Members sign in to the app.'}</AText>
        </View>
        {notTeam ? <AText style={{ color: A.danger }}>That login isn’t on the team, so it can’t open the dashboard.</AText> : null}
        {notice ? <AText>{notice}</AText> : null}
        {backend?.mode === 'local' ? <AMuted>Demo mode: everything stays on this device, and any password works.</AMuted> : null}
        {needsProfile ? (
          <>
            <AInput label="Your name" value={name} onChangeText={setName} autoComplete="name" />
            <AInput label="Coach code" value={coachCode} onChangeText={setCoachCode} autoCapitalize="none" />
          </>
        ) : (
          <>
            {integrations.google ? <AButton label="Continue with Google" kind="secondary" mark={<BrandMark brand="google" size={18} />} onPress={() => run(() => signInWith('google'))} /> : null}
            <AInput label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
            <AInput label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'up' ? 'new-password' : 'current-password'} />
          </>
        )}
        {error ? <AText style={{ color: A.danger }}>{error}</AText> : null}
        <AButton label={needsProfile ? 'Finish' : mode === 'up' ? 'Create login' : 'Sign in'} onPress={go} busy={busy} />
        {who ? (
          <AButton label="Use another login" kind="secondary" onPress={() => run(signOut)} />
        ) : (
          <AButton label={mode === 'up' ? 'I already have a login' : 'Make a login with my email'} kind="secondary" onPress={() => setMode(mode === 'up' ? 'in' : 'up')} />
        )}
        <AButton label={`Go to the ${APP.name} app`} kind="secondary" onPress={() => openSide('app')} />
      </Panel>
    </ScrollView>
  );
}
