import { Linking } from 'react-native';

import { apiBase, isWeb } from './config';
import { DASHBOARD_PATH, type Side } from './side';

/** Over to the other side with a full page load, so its own login starts (src/lib/side.ts); from the iOS and Android apps, the dashboard opens in the browser. */
export function openSide(side: Side) {
  const path = side === 'dashboard' ? DASHBOARD_PATH : '/';
  if (isWeb) window.location.assign(path);
  else void Linking.openURL(`${apiBase()}${path}`);
}
