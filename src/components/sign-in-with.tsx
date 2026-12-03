import { Platform, View } from 'react-native';
import { useState } from 'react';

import { BrandMark } from '@/components/brand-mark';
import { Button, Small } from '@/components/ui';
import { APP } from '@/lib/brand';
import { nativeSignInModules } from '@/lib/nativeSignIn';
import { reportCaught } from '@/lib/sentry';
import { signInMethods } from '@/lib/signInWith';
import { useStore } from '@/lib/store';
import { C, S } from '@/lib/theme';

/** Both marks at one size, so the two buttons read as a pair. */
const MARK = 20;

/**
 * Sign in with Apple, then Continue with Google (with Google's G), over the email form
 * (docs/SIGN-IN.md), drawn alike: the kit's outlined button with each brand's mark at one
 * size (Apple's HIG allows an outlined button with the Apple logo). Each only where it works
 * on this platform and build, from what /api/health says is on. Nothing shows when neither does.
 */
export function SignInWith({ onSignedIn, onError }: { onSignedIn: () => void; onError: (message: string | null) => void }) {
  const { integrations, signInWith } = useStore();
  const [busy, setBusy] = useState<'apple' | 'google' | null>(null);
  const methods = signInMethods({ platform: Platform.OS, integrations, google: APP.google, native: nativeSignInModules() });
  if (!methods.length) return null;

  async function go(provider: 'apple' | 'google') {
    if (busy) return;
    setBusy(provider);
    onError(null);
    try {
      const outcome = await signInWith(provider);
      if (outcome === 'signed-in') onSignedIn();
    } catch (e: any) {
      reportCaught(e, `sign-in-with-${provider}`);
      onError(e?.message ?? `${provider === 'apple' ? 'Apple' : 'Google'} sign-in didn’t work. Try again.`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={{ gap: S.md }}>
      {methods.map((m) => (
        <Button
          key={m}
          label={m === 'apple' ? 'Continue with Apple' : 'Continue with Google'}
          kind="secondary"
          mark={<BrandMark brand={m} size={MARK} color={m === 'apple' ? C.ink : undefined} />}
          busy={busy === m}
          onPress={() => go(m)}
        />
      ))}
      <Small style={{ textAlign: 'center' }}>or with your email</Small>
    </View>
  );
}
