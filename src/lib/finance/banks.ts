/**
 * The UK banks and card providers Clearing shows a mark for (assets/banks/,
 * drawn by scripts/bank-logos.mjs), and which one an account is with, read
 * from its provider or name ("Lloyds", "Lloyds mortgage", "Bank of Scotland").
 * Pensions and platforms have no mark: their name only. Plain data, tested in Node.
 */
export const BANKS = [
  { id: 'barclays', name: 'Barclays', words: ['barclays', 'barclaycard'] },
  { id: 'hsbc', name: 'HSBC', words: ['hsbc'] },
  { id: 'lloyds', name: 'Lloyds', words: ['lloyds'] },
  { id: 'natwest', name: 'NatWest', words: ['natwest', 'nat west'] },
  { id: 'nationwide', name: 'Nationwide', words: ['nationwide'] },
  { id: 'santander', name: 'Santander', words: ['santander'] },
  { id: 'halifax', name: 'Halifax', words: ['halifax'] },
  { id: 'monzo', name: 'Monzo', words: ['monzo'] },
  { id: 'starling', name: 'Starling', words: ['starling'] },
  { id: 'revolut', name: 'Revolut', words: ['revolut'] },
  { id: 'first-direct', name: 'first direct', words: ['first direct', 'firstdirect'] },
  { id: 'tsb', name: 'TSB', words: ['tsb'] },
  { id: 'rbs', name: 'Royal Bank of Scotland', words: ['royal bank of scotland', 'rbs'] },
  { id: 'bos', name: 'Bank of Scotland', words: ['bank of scotland'] },
  { id: 'chase', name: 'Chase', words: ['chase'] },
  { id: 'amex', name: 'American Express', words: ['american express', 'amex'] },
  { id: 'wise', name: 'Wise', words: ['wise', 'transferwise'] },
  { id: 'n26', name: 'N26', words: ['n26'] },
  { id: 'tesco', name: 'Tesco Bank', words: ['tesco'] },
  { id: 'mbna', name: 'MBNA', words: ['mbna'] },
  { id: 'danske', name: 'Danske Bank', words: ['danske'] },
  { id: 'ulster', name: 'Ulster Bank', words: ['ulster'] },
  { id: 'aib', name: 'AIB', words: ['aib', 'allied irish'] },
  { id: 'boi', name: 'Bank of Ireland', words: ['bank of ireland'] },
] as const;

export type BankId = (typeof BANKS)[number]['id'];

/** The banks shown on Connect your bank, the best known first. */
export const FEATURED_BANKS: BankId[] = ['barclays', 'hsbc', 'lloyds', 'natwest', 'nationwide', 'santander', 'halifax', 'monzo', 'starling', 'revolut', 'first-direct', 'chase'];

/**
 * The bank these words name, if any: whole words only, the longest name
 * first, so "Bank of Scotland" isn't "Scotland" and "Wise" isn't "otherwise".
 */
export function bankOf(...texts: (string | null | undefined)[]): BankId | null {
  const order = BANKS.flatMap((b) => b.words.map((w) => ({ id: b.id, w }))).sort((a, b) => b.w.length - a.w.length);
  for (const t of texts) {
    const s = ` ${(t ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
    if (!s.trim()) continue;
    const hit = order.find((x) => s.includes(` ${x.w} `));
    if (hit) return hit.id;
  }
  return null;
}

export const bankName = (id: BankId) => BANKS.find((b) => b.id === id)!.name;
