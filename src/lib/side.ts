
/**
 * The app and the dashboard are two logins. A web page
 * under /admin is the dashboard's: it keeps its own session, apart from the
 * app's in the same browser, and names its side on every request to /api
 * (SIDE_HEADER, read by api/_lib/access.ts). Every other page, and the iOS and
 * Android apps, are the app's, where signing in makes a member's account.
 * Going between the two is a full page load, so each starts with its own login
 * (openSide in src/lib/openSide.ts). Plain TS, tested in Node.
 */
export type Side = 'app' | 'dashboard';

export const DASHBOARD_PATH = '/admin';
/** Read by api/_lib/access.ts. */
export const SIDE_HEADER = 'x-app-side';

export const sideOfPath = (path: string): Side => (path === DASHBOARD_PATH || path.startsWith(`${DASHBOARD_PATH}/`) ? 'dashboard' : 'app');

/** This page's side: the dashboard only in a browser, at /admin (the apps have no address bar, so are always the app). */
export const pageSide = (): Side => (typeof document !== 'undefined' && typeof window !== 'undefined' ? sideOfPath(window.location.pathname) : 'app');

/** Where each side keeps its session in the browser, so signing in to one never signs in to the other. */
export const sessionKey = (side: Side) => (side === 'dashboard' ? 'dashboard-auth' : undefined);

/**
 * The session's storage key, left out where the side has none so Supabase uses its own
 * (`sb-<ref>-auth-token`). An explicit `storageKey: undefined` overrides that default, and
 * the iOS app then saves the session under a null key: "Invalid key - must be a string".
 */
export const storageKeyOf = (side: Side): { storageKey?: string } => {
  const key = sessionKey(side);
  return key ? { storageKey: key } : {};
};

/** The header naming the dashboard's side; the app sends none. */
export const sideHeaders = (side: Side): Record<string, string> => (side === 'dashboard' ? { [SIDE_HEADER]: side } : {});
