/**
 * Reading accounts from what a member already has: a statement (PDF), a
 * screenshot of a banking or pension app, or text copied from one. Claude
 * reads the accounts and balances out of it (docs/CONNECTIONS.md); the member
 * checks the list before anything is added, and nothing of what they sent is
 * kept. Off until ANTHROPIC_API_KEY is set.
 */
import Anthropic from '@anthropic-ai/sdk';

import type { Line } from '../../src/lib/finance/accounts.js';

export const READ_MODEL = 'claude-opus-5-5';
export const readingConfigured = () => !!process.env.ANTHROPIC_API_KEY;

export const READ_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const;
export type ReadFile = { mediaType: (typeof READ_TYPES)[number]; data: string };
/** About 3 MB of file once decoded: under Vercel's 4.5 MB request limit, with room for the JSON around it. */
export const MAX_BASE64 = 4_000_000;

const INSTRUCTIONS = `List every account in what follows: bank accounts, savings, cards, loans, mortgages, ISAs, pensions, investment accounts, property.
For each, give its name as shown, its type in a few words (for example "Stocks and Shares ISA", "Workplace pension", "Current account", "Credit card", "Mortgage"), the provider (bank or platform) if shown, and its current balance in pounds as a number: negative for anything owed (a card balance, a loan, a mortgage, an overdraft).
Use the latest balance where several are shown. Leave out transactions, and anything that isn't an account.
Answer with JSON only, in this shape and nothing else: {"accounts":[{"name":"","type":"","provider":"","balance":0}]}. If there are none, {"accounts":[]}.`;

/** The JSON in a reply, read loosely: the first {...} block, accounts with a name and a number. */
export function linesFromReply(text: string): Line[] {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return [];
  try {
    const j = JSON.parse(text.slice(start, end + 1)) as { accounts?: unknown };
    if (!Array.isArray(j.accounts)) return [];
    return j.accounts.flatMap((a: any) => (a && typeof a.name === 'string' && typeof a.balance === 'number' ? [{ name: a.name, type: String(a.type ?? ''), provider: String(a.provider ?? ''), amount: a.balance }] : []));
  } catch {
    return [];
  }
}

/** The accounts in these files or this text, as lines for holdingsFromLines. */
export async function readStatements(files: ReadFile[], text: string, client: Pick<Anthropic, 'beta'> = new Anthropic()): Promise<Line[]> {
  const content: Anthropic.Beta.BetaContentBlockParam[] = [
    ...files.map((f): Anthropic.Beta.BetaContentBlockParam =>
      f.mediaType === 'application/pdf' ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: f.data } } : { type: 'image', source: { type: 'base64', media_type: f.mediaType, data: f.data } },
    ),
    ...(text ? [{ type: 'text' as const, text: `Copied from the member's app or statement:\n\n${text}` }] : []),
    { type: 'text', text: INSTRUCTIONS },
  ];
  const response = await client.beta.messages.create({
    model: READ_MODEL,
    max_tokens: 4000,
    system: 'You read financial statements and app screenshots and list the accounts in them, exactly as shown. You never guess a balance.',
    messages: [{ role: 'user', content }],
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
  } as any);
  if (response.stop_reason === 'refusal') return [];
  return linesFromReply(response.content.flatMap((b: any) => (b.type === 'text' ? [b.text] : [])).join('\n'));
}
