/**
 * UK income tax, National Insurance and the allowances, for the 2025/26 tax
 * year (England, Wales and Northern Ireland bands). Every figure is HMRC's,
 * sourced in research/uk-tax.json. Plain functions, tested in tests/tax.test.ts.
 *
 * The planner projects in today's money, so it holds these bands level in
 * real terms: an honest simplification while the thresholds are frozen to
 * April 2028 (said on the Plan page under Assumptions).
 */

export const TAX_YEAR = '2025/26';

export const RULES = {
  personalAllowance: 12_570,
  /** The allowance falls by £1 for every £2 of adjusted net income over this. */
  taperFrom: 100_000,
  basicBand: 37_700,
  additionalFrom: 125_140,
  rates: { basic: 0.2, higher: 0.4, additional: 0.45 },
  ni: { primary: 12_570, upper: 50_270, main: 0.08, upperRate: 0.02 },
  dividend: { allowance: 500, basic: 0.0875, higher: 0.3375, additional: 0.3935 },
  savings: { startingBand: 5_000, allowanceBasic: 1_000, allowanceHigher: 500 },
  isaAllowance: 20_000,
  lisaAllowance: 4_000,
  pensionAnnualAllowance: 60_000,
  mpaa: 10_000,
  cgtExempt: 3_000,
  lumpSumAllowance: 268_275,
  statePensionWeekly: 230.25,
  statePensionAge: 67,
  minimumPensionAge: 57,
  nilRateBand: 325_000,
  residenceNilRateBand: 175_000,
} as const;

export const statePensionYearly = (weekly: number = RULES.statePensionWeekly) => Math.round(weekly * 52 * 100) / 100;

/** The detail behind one person's tax for a year. */
export interface IncomeDetail {
  salary: number;
  bonus: number;
  /** Given up for an employer pension contribution: out of pay before tax and NI. */
  salarySacrifice: number;
  /** Personal contributions to a relief-at-source pension (a SIPP): gross figure. They widen the basic band. */
  pensionContributions: number;
  dividends: number;
  savingsInterest: number;
  rental: number;
  /** State pension, the taxable part of pension withdrawals, and any other taxable income: no NI on it. */
  pensionIncome: number;
}

export const NO_INCOME: IncomeDetail = { salary: 0, bonus: 0, salarySacrifice: 0, pensionContributions: 0, dividends: 0, savingsInterest: 0, rental: 0, pensionIncome: 0 };

export interface TaxResult {
  incomeTax: number;
  nationalInsurance: number;
  dividendTax: number;
  total: number;
  /** Adjusted net income, which sets the allowance. */
  adjustedNetIncome: number;
  personalAllowance: number;
  /** In the band where the allowance is lost: £100,000 to £125,140. */
  inTrap: boolean;
  /** The highest rate the last pound of earnings pays, income tax and NI together. */
  marginalRate: number;
  takeHome: number;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const round = (n: number) => Math.round(n * 100) / 100;

export function personalAllowanceFor(adjustedNetIncome: number): number {
  const lost = Math.max(0, adjustedNetIncome - RULES.taperFrom) / 2;
  return Math.max(0, RULES.personalAllowance - lost);
}

/** Tax on a slice of income stacked on top of `below`, through bands set by the allowance and the widened basic band. */
function sliced(amount: number, below: number, pa: number, basicTop: number, rates: { basic: number; higher: number; additional: number }, zeroUpTo = pa) {
  let tax = 0;
  const edges: [number, number][] = [
    [zeroUpTo, 0],
    [basicTop, rates.basic],
    [RULES.additionalFrom, rates.higher],
    [Infinity, rates.additional],
  ];
  let from = below;
  const to = below + amount;
  let lo = 0;
  for (const [hi, rate] of edges) {
    const a = Math.max(from, lo);
    const b = Math.min(to, hi);
    if (b > a) tax += (b - a) * rate;
    lo = hi;
  }
  return tax;
}

/** One person's exact tax for 2025/26 from their income in detail. */
export function taxFor(d: Partial<IncomeDetail>): TaxResult {
  const x = { ...NO_INCOME, ...d };
  const pay = Math.max(0, x.salary + x.bonus - x.salarySacrifice);
  const nonSavings = pay + x.rental + x.pensionIncome;
  const total = nonSavings + x.savingsInterest + x.dividends;
  const adjustedNetIncome = Math.max(0, total - x.pensionContributions);
  const pa = personalAllowanceFor(adjustedNetIncome);
  // Relief at source: the basic band widens by the gross contribution.
  const basicTop = pa + RULES.basicBand + x.pensionContributions;
  const rates = RULES.rates;

  // Non-savings income first.
  const nonSavingsTax = sliced(nonSavings, 0, pa, basicTop, rates);

  // Savings: the starting rate band, then the personal savings allowance, then the bands.
  const startingBand = clamp(RULES.savings.startingBand - Math.max(0, nonSavings - pa), 0, RULES.savings.startingBand);
  const higherRate = total > basicTop;
  const additionalRate = total > RULES.additionalFrom;
  const psa = additionalRate ? 0 : higherRate ? RULES.savings.allowanceHigher : RULES.savings.allowanceBasic;
  const freeSavings = Math.min(x.savingsInterest, (nonSavings < pa ? pa - nonSavings : 0) + startingBand + psa);
  const savingsTax = sliced(x.savingsInterest - freeSavings, nonSavings + freeSavings, pa, basicTop, rates);

  // Dividends last, after the dividend allowance.
  const freeDividends = Math.min(x.dividends, RULES.dividend.allowance);
  const below = nonSavings + x.savingsInterest + freeDividends;
  const dividendTax = sliced(x.dividends - freeDividends, below, pa, basicTop, RULES.dividend);

  const ni = RULES.ni;
  const nationalInsurance = clamp(pay, ni.primary, ni.upper) - ni.primary > 0 ? (clamp(pay, ni.primary, ni.upper) - ni.primary) * ni.main + Math.max(0, pay - ni.upper) * ni.upperRate : 0;

  const incomeTax = round(nonSavingsTax + savingsTax);
  const inTrap = adjustedNetIncome > RULES.taperFrom && adjustedNetIncome < RULES.additionalFrom;
  const marginalRate = marginalOn(pay, adjustedNetIncome, basicTop);
  const sum = round(incomeTax + nationalInsurance + dividendTax);
  return {
    incomeTax,
    nationalInsurance: round(nationalInsurance),
    dividendTax: round(dividendTax),
    total: sum,
    adjustedNetIncome,
    personalAllowance: pa,
    inTrap,
    marginalRate,
    takeHome: round(total - sum - x.pensionContributions),
  };
}

function marginalOn(pay: number, ani: number, basicTop: number): number {
  const ni = pay <= RULES.ni.primary ? 0 : pay <= RULES.ni.upper ? RULES.ni.main : RULES.ni.upperRate;
  if (ani > RULES.taperFrom && ani < RULES.additionalFrom) return RULES.rates.higher * 1.5 + ni;
  const rate = ani >= RULES.additionalFrom ? RULES.rates.additional : ani > basicTop ? RULES.rates.higher : ani > personalAllowanceFor(ani) ? RULES.rates.basic : 0;
  return rate + ni;
}

/** Income tax alone on taxable income with no NI (a year in retirement): state pension and pension withdrawals. */
export const retirementTax = (taxable: number, other: Partial<IncomeDetail> = {}) => taxFor({ ...other, pensionIncome: taxable }).total;

/**
 * The way out of the trap: how much to sacrifice into a pension to bring
 * adjusted net income back to £100,000, and what it saves this year in tax
 * and NI. Null when they're not in the trap.
 */
export function trapFix(d: Partial<IncomeDetail>): { sacrifice: number; saves: number } | null {
  const now = taxFor(d);
  if (!now.inTrap) return null;
  const sacrifice = Math.ceil(now.adjustedNetIncome - RULES.taperFrom);
  const after = taxFor({ ...d, salarySacrifice: (d.salarySacrifice ?? 0) + sacrifice });
  return { sacrifice, saves: Math.round(now.total - after.total) };
}

/** Days until the end of the tax year (5 April), counting today. */
export function daysToTaxYearEnd(today: Date = new Date()): number {
  const y = today.getMonth() > 3 || (today.getMonth() === 3 && today.getDate() > 5) ? today.getFullYear() + 1 : today.getFullYear();
  const end = Date.UTC(y, 3, 5);
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((end - now) / 86_400_000);
}

/** The start of the tax year a date falls in (6 April). */
export function taxYearStart(today: Date = new Date()): Date {
  const y = today.getMonth() > 3 || (today.getMonth() === 3 && today.getDate() >= 6) ? today.getFullYear() : today.getFullYear() - 1;
  return new Date(Date.UTC(y, 3, 6));
}

/** Inheritance tax on an estate passed on to children, with both nil-rate bands (a couple can pass on unused bands: `transferred`). */
export function inheritanceTax(estate: number, homeToChildren: boolean, transferred = false): number {
  const bands = (RULES.nilRateBand + (homeToChildren ? RULES.residenceNilRateBand : 0)) * (transferred ? 2 : 1);
  return Math.max(0, (estate - bands) * 0.4);
}
