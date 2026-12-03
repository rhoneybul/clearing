/** The app's name on the server (emails, the AI assistant). fohm-scaffold writes it; keep it in step with src/lib/brand.ts. */
export const APP_NAME = 'Clearing';
/** The app's accent, for emails. fohm-scaffold writes it; keep it in step with C.accent in src/lib/theme.ts. */
export const ACCENT = '#158475';
/** The iOS and Android app id, for links that open the apps (Tapp). fohm-scaffold writes it; keep it in step with app.json. */
export const BUNDLE_ID = 'io.fohm.clearing';
/** The public site, for links in emails. Vercel sets VERCEL_PROJECT_PRODUCTION_URL; SITE_URL overrides it. */
export const siteUrl = () =>
  (process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '')).replace(/\/$/, '');
