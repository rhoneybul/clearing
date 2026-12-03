/**
 * The providers members hold pots with, for the Wealth list and the pot form.
 * Live sync (Connect) is off until an aggregator is chosen and its key set:
 * until then a tap is counted (`provider_connect_tapped`) and the balance is
 * typed in. Never a provider's own logo: their name only.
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

/** A pot's name in a list: cash by its own label, the rest by provider and kind ("AJ Bell SIPP"). */
export const potName = (p: { kind: string; label: string; provider: string }) => (p.kind === 'cash' ? p.label : `${p.provider} ${kindLabel(p.kind)}`);

export const kindLabel = (k: string) => POT_KINDS.find((x) => x.id === k)?.label ?? k;
