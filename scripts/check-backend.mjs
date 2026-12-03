/**
 * No published app in demo mode (the owner, Nov 2026): the iPhone and Android
 * apps reach the server at app.json's `expo.extra.apiUrl`, and a build whose
 * address doesn't answer with a database and sign-in would open with nothing
 * reaching the server. The Expo workflow runs this before it builds
 * (.eas/workflows/publish.yml), and scripts/release.ts runs its first half
 * (the address alone) before it starts the workflow.
 *
 *   node scripts/check-backend.mjs            the address and its /api/health
 *   node scripts/check-backend.mjs --offline  the address alone
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LOCAL = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\]|[^.]+$)/;

/** What's wrong with the address the apps use, or null. */
export function addressProblem(apiUrl) {
  if (!apiUrl) return 'app.json has no expo.extra.apiUrl: the apps would have no server.';
  let url;
  try {
    url = new URL(apiUrl);
  } catch {
    return `app.json's apiUrl (${apiUrl}) isn't an address.`;
  }
  if (url.protocol !== 'https:') return `app.json's apiUrl (${apiUrl}) isn't https.`;
  if (LOCAL.test(url.hostname)) return `app.json's apiUrl (${apiUrl}) is this machine or its network, not the live site.`;
  return null;
}

/** What's wrong with what /api/health answered, or null. */
export function healthProblem(apiUrl, health) {
  if (!health || typeof health !== 'object') return `${apiUrl}/api/health didn't answer with the app's health: is it the Vercel project's address?`;
  if (health.db !== 'ok') return `${apiUrl}/api/health reports no database (db: ${JSON.stringify(health.db)}): the apps would open in demo mode.`;
  if (!health.auth?.url || !health.auth?.key) return `${apiUrl}/api/health reports no sign-in settings: the apps would open in demo mode.`;
  return null;
}

export const apiUrlOf = (root = process.cwd()) => JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo?.extra?.apiUrl?.replace(/\/$/, '');

async function main() {
  const apiUrl = apiUrlOf();
  const problem = addressProblem(apiUrl) ?? (process.argv.includes('--offline') ? null : healthProblem(apiUrl, await fetch(`${apiUrl}/api/health`).then((r) => r.json()).catch(() => null)));
  if (problem) {
    console.error(`Not building: ${problem}`);
    process.exit(1);
  }
  console.log(`The apps' server: ${apiUrl}${process.argv.includes('--offline') ? '' : ', with its database and sign-in'}.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) void main();
