/**
 * The providers members hold pots with, for the Wealth list and the pot form.
 * Banks and cards connect through Open Banking (api/connect.ts, off until its
 * keys are set); investment platforms and pensions have no open API in the UK
 * yet, so their balances come from a file (src/app/import.tsx) or are typed.
 * A tap on a platform with no way in is counted (`provider_connect_tapped`).
 * Never a provider's own logo: their name only.
 */
export const PROVIDERS = [
  { id: 'aj-bell', name: 'AJ Bell' },
  { id: 'vanguard', name: 'Vanguard UK' },
  { id: 'hl', name: 'Hargreaves Lansdown' },
  { id: 'interactive-investor', name: 'interactive investor' },
  { id: 'fidelity', name: 'Fidelity' },
  { id: 'aviva', name: 'Aviva' },
  { id: 'nest', name: 'Nest' },
  { id: 'legal-general', name: 'Legal & General' },
  { id: 'scottish-widows', name: 'Scottish Widows' },
  { id: 'royal-london', name: 'Royal London' },
] as const;

export const POT_KINDS = [
  { id: 'sipp', label: 'SIPP' },
  { id: 'workplace', label: 'Workplace pension' },
  { id: 'isa', label: 'Stocks and Shares ISA' },
  { id: 'lisa', label: 'Lifetime ISA' },
  { id: 'gia', label: 'General account' },
  { id: 'cash', label: 'Cash' },
] as const;

/** A pot's name in a list: cash, and a pot from an account, by its own label; the rest by provider and kind ("AJ Bell SIPP"). */
export const potName = (p: { kind: string; label: string; provider: string; ref?: string }) => (p.kind === 'cash' || p.ref || !p.provider.trim() ? p.label : `${p.provider} ${kindLabel(p.kind)}`);

export const kindLabel = (k: string) => POT_KINDS.find((x) => x.id === k)?.label ?? k;
