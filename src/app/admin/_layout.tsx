import { Redirect, Slot } from 'expo-router';

import { AdminShell } from '@/components/admin';
import { DashboardSignIn } from '@/components/dashboard-sign-in';
import { PageLoader } from '@/components/logo-loader';
import { needsYou } from '@/lib/activity';
import { isWeb } from '@/lib/config';
import { useStore } from '@/lib/store';
import { A } from '@/lib/theme';

/** Its own login (DashboardSignIn): the team and coaches get in (a coach sees only their own members; the server decides). A few pages, kept simple on purpose (AGENTS.md): People with what needs you on top, the Overview's numbers, Activity, and the owner's Settings. */
export default function AdminLayout() {
  const { ready, me, db, signOut } = useStore();
  // The dashboard is on the web only; the iOS and Android apps are the app's login.
  if (!isWeb) return <Redirect href="/" />;
  if (!ready) return <PageLoader ground={A.bg} color={A.text} />;
  if (!me || (me.role !== 'owner' && me.role !== 'coach')) return <DashboardSignIn />;
  const waiting = needsYou(db).length;
  return (
    <AdminShell
      user={me}
      onSignOut={() => void signOut()}
      items={[
        { href: '/admin', label: 'People', icon: 'people-outline', badge: waiting, match: ['/admin/people'] },
        { href: '/admin/overview', label: 'Overview', icon: 'stats-chart-outline' },
        { href: '/admin/activity', label: 'Activity', icon: 'pulse-outline' },
        ...(me.role === 'owner' ? [{ href: '/admin/settings', label: 'Settings', icon: 'settings-outline' as const }] : []),
      ]}>
      <Slot />
    </AdminShell>
  );
}
