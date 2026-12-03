import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Body, Button, IconWell, Title } from '@/components/ui';
import { APP } from '@/lib/brand';
import { useStore } from '@/lib/store';
import { C, GUTTER, S } from '@/lib/theme';

/**
 * Over everything when the server couldn't be reached at the start: a
 * published app or site never falls back to demo mode (src/lib/backend.ts),
 * so it says so and offers to try again.
 */
export function Unreachable() {
  const { ready, backend, error, retry } = useStore();
  const insets = useSafeAreaInsets();
  if (!ready || backend || !error) return null;
  return (
    <View
      style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: C.bg, paddingHorizontal: GUTTER, paddingTop: insets.top, paddingBottom: insets.bottom + S.xl, justifyContent: 'center', gap: S.lg }}
      accessibilityViewIsModal
    >
      <IconWell icon="wifi-off" size={48} />
      <Title>{`Can’t reach ${APP.name}`}</Title>
      <Body>{error}</Body>
      <Button label="Try again" icon="refresh-cw" onPress={retry} />
    </View>
  );
}
