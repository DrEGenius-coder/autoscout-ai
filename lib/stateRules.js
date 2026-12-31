/**
 * Exact U.S. State Auto Sales Tax / TAVT, Dealer Doc-Fee Statutory Caps,
 * and Trade-In Sales Tax Credit Rules ($0 API cost).
 *
 * Used across OTD valuation, live search, TCO/Trade-In break-even, and the Buyer's Order Quote Auditor.
 */

const STATE_AUTO_RULES = {
  AL: { name: 'Alabama', tax_rate: 0.0425, tax_label: 'Auto Sales Tax', doc_fee_cap: null, typical_doc_fee: 599, trade_in_credit: true },
  AK: { name: 'Alaska', tax_rate: 0.0, tax_label: 'No State Auto Sales Tax', doc_fee_cap: null, typical_doc_fee: 299, trade_in_credit: false },
  AZ: { name: 'Arizona', tax_rate: 0.081, tax_label: 'Transaction Privilege Tax', doc_fee_cap: null, typical_doc_fee: 499, trade_in_credit: true },
  AR: { name: 'Arkansas', tax_rate: 0.065, tax_label: 'Auto Sales Tax', doc_fee_cap: 129, typical_doc_fee: 129, trade_in_credit: true },
  CA: { name: 'California', tax_rate: 0.085, tax_label: 'Auto Sales Tax', doc_fee_cap: 85, typical_doc_fee: 85, trade_in_credit: false },
  CO: { name: 'Colorado', tax_rate: 0.075, tax_label: 'Auto Sales Tax', doc_fee_cap: null, typical_doc_fee: 699, trade_in_credit: true },
  CT: { name: 'Connecticut', tax_rate: 0.0635, tax_label: 'Auto Sales Tax', doc_fee_cap: null, typical_doc_fee: 599, trade_in_credit: true },
  DE: { name: 'Delaware', tax_rate: 0.0425, tax_label: 'Doc/Title Fee (4.25%)', doc_fee_cap: null, typical_doc_fee: 499, trade_in_credit: true },
  DC: { name: 'District of Columbia', tax_rate: 0.065, tax_label: 'Excise Tax', doc_fee_cap: null, typical_doc_fee: 599, trade_in_credit: false },
  FL: { name: 'Florida', tax_rate: 0.065, tax_label: 'Auto Sales Tax', doc_fee_cap: null, typical_doc_fee: 999, trade_in_credit: true },
  GA: { name: 'Georgia', tax_rate: 0.07, tax_label: 'GA TAVT (Title Ad Valorem Tax)', doc_fee_cap: null, typical_doc_fee: 799, trade_in_credit: true },
  HI: { name: 'Hawaii', tax_rate: 0.045, tax_label: 'General Excise Tax', doc_fee_cap: null, typical_doc_fee: 395, trade_in_credit: false },
  ID: { name: 'Idaho', tax_rate: 0.06, tax_label: 'Auto Sales Tax', doc_fee_cap: null, typical_doc_fee: 399, trade_in_credit: true },
  IL: { name: 'Illinois', tax_rate: 0.0825, tax_label: 'Auto Sales Tax', doc_fee_cap: 358, typical_doc_fee: 358, trade_in_credit: true },
  IN: { name: 'Indiana', tax_rate: 0.07, tax_label: 'Auto Sales Tax', doc_fee_cap: 235, typical_doc_fee: 235, trade_in_credit: true },
  IA: { name: 'Iowa', tax_rate: 0.05, tax_label: 'Fee for New Registration', doc_fee_cap: 180, typical_doc_fee: 180, trade_in_credit: true },
  KS: { name: 'Kansas', tax_rate: 0.085, tax_label: 'Auto Sales Tax', doc_fee_cap: null, typical_doc_fee: 499, trade_in_credit: true },
  KY: { name: 'Kentucky', tax_rate: 0.06, tax_label: 'Motor Vehicle Usage Tax', doc_fee_cap: null, typical_doc_fee: 599, trade_in_credit: true },
  LA: { name: 'Louisiana', tax_rate: 0.09, tax_label: 'Auto Sales Tax', doc_fee_cap: 425, typical_doc_fee: 425, trade_in_credit: true },
  ME: { name: 'Maine', tax_rate: 0.055, tax_label: 'Auto Sales Tax', doc_fee_cap: null, typical_doc_fee: 499, trade_in_credit: true },
  MD: { name: 'Maryland', tax_rate: 0.06, tax_label: 'Excise Tax', doc_fee_cap: 800, typical_doc_fee: 500, trade_in_credit: true },
  MA: { name: 'Massachusetts', tax_rate: 0.0625, tax_label: 'Auto Sales Tax', doc_fee_cap: null, typical_doc_fee: 499, trade_in_credit: true },
  MI: { name: 'Michigan', tax_rate: 0.06, tax_label: 'Auto Sales Tax', doc_fee_cap: 260, typical_doc_fee: 260, trade_in_credit: true },
  MN: { name: 'Minnesota', tax_rate: 0.06875, tax_label: 'Motor Vehicle Sales Tax', doc_fee_cap: 275, typical_doc_fee: 275, trade_in_credit: true },
  MS: { name: 'Mississippi', tax_rate: 0.05, tax_label: 'Auto Sales Tax', doc_fee_cap: null, typical_doc_fee: 425, trade_in_credit: true },
  MO: { name: 'Missouri', tax_rate: 0.075, tax_label: 'Auto Sales Tax', doc_fee_cap: 604, typical_doc_fee: 499, trade_in_credit: true },
  MT: { name: 'Montana', tax_rate: 0.0, tax_label: 'No State Auto Sales Tax', doc_fee_cap: null, typical_doc_fee: 299, trade_in_credit: false },
  NE: { name: 'Nebraska', tax_rate: 0.07, tax_label: 'Auto Sales Tax', doc_fee_cap: null, typical_doc_fee: 399, trade_in_credit: true },
  NV: { name: 'Nevada', tax_rate: 0.0825, tax_label: 'Auto Sales Tax', doc_fee_cap: null, typical_doc_fee: 499, trade_in_credit: true },
  NH: { name: 'New Hampshire', tax_rate: 0.0, tax_label: 'No State Auto Sales Tax', doc_fee_cap: null, typical_doc_fee: 495, trade_in_credit: false },
  NJ: { name: 'New Jersey', tax_rate: 0.06625, tax_label: 'Auto Sales Tax', doc_fee_cap: null, typical_doc_fee: 699, trade_in_credit: true },
  NM: { name: 'New Mexico', tax_rate: 0.04, tax_label: 'Motor Vehicle Excise Tax', doc_fee_cap: null, typical_doc_fee: 399, trade_in_credit: true },
  NY: { name: 'New York', tax_rate: 0.085, tax_label: 'Auto Sales Tax', doc_fee_cap: 175, typical_doc_fee: 175, trade_in_credit: true },
  NC: { name: 'North Carolina', tax_rate: 0.03, tax_label: 'Highway Use Tax (3%)', doc_fee_cap: null, typical_doc_fee: 699, trade_in_credit: true },
  ND: { name: 'North Dakota', tax_rate: 0.05, tax_label: 'Motor Vehicle Excise Tax', doc_fee_cap: null, typical_doc_fee: 299, trade_in_credit: true },
  OH: { name: 'Ohio', tax_rate: 0.0725, tax_label: 'Auto Sales Tax', doc_fee_cap: 387, typical_doc_fee: 250, trade_in_credit: true },
  OK: { name: 'Oklahoma', tax_rate: 0.045, tax_label: 'Motor Vehicle Excise Tax', doc_fee_cap: null, typical_doc_fee: 499, trade_in_credit: false },
  OR: { name: 'Oregon', tax_rate: 0.0, tax_label: 'No State Auto Sales Tax (0.5% privilege)', doc_fee_cap: 250, typical_doc_fee: 200, trade_in_credit: false },
  PA: { name: 'Pennsylvania', tax_rate: 0.065, tax_label: 'Auto Sales Tax', doc_fee_cap: 464, typical_doc_fee: 464, trade_in_credit: true },
  RI: { name: 'Rhode Island', tax_rate: 0.07, tax_label: 'Auto Sales Tax', doc_fee_cap: 400, typical_doc_fee: 399, trade_in_credit: true },
  SC: { name: 'South Carolina', tax_rate: 0.05, tax_label: 'IMF ($500 State Cap!)', doc_fee_cap: null, typical_doc_fee: 599, trade_in_credit: true, tax_cap_dollars: 500 },
  SD: { name: 'South Dakota', tax_rate: 0.04, tax_label: 'Motor Vehicle Excise Tax', doc_fee_cap: null, typical_doc_fee: 299, trade_in_credit: true },
  TN: { name: 'Tennessee', tax_rate: 0.075, tax_label: 'Auto Sales Tax', doc_fee_cap: null, typical_doc_fee: 699, trade_in_credit: true },
  TX: { name: 'Texas', tax_rate: 0.0625, tax_label: 'Motor Vehicle Sales Tax', doc_fee_cap: 225, typical_doc_fee: 225, trade_in_credit: true },
  UT: { name: 'Utah', tax_rate: 0.0725, tax_label: 'Auto Sales Tax', doc_fee_cap: null, typical_doc_fee: 499, trade_in_credit: true },
  VT: { name: 'Vermont', tax_rate: 0.06, tax_label: 'Purchase & Use Tax', doc_fee_cap: null, typical_doc_fee: 399, trade_in_credit: true },
  VA: { name: 'Virginia', tax_rate: 0.0415, tax_label: 'Motor Vehicle Sales Tax', doc_fee_cap: null, typical_doc_fee: 799, trade_in_credit: false },
  WA: { name: 'Washington', tax_rate: 0.095, tax_label: 'Auto Sales Tax', doc_fee_cap: 200, typical_doc_fee: 200, trade_in_credit: true },
  WV: { name: 'West Virginia', tax_rate: 0.06, tax_label: 'Privilege Tax', doc_fee_cap: 175, typical_doc_fee: 175, trade_in_credit: true },
  WI: { name: 'Wisconsin', tax_rate: 0.055, tax_label: 'Auto Sales Tax', doc_fee_cap: null, typical_doc_fee: 399, trade_in_credit: true },
  WY: { name: 'Wyoming', tax_rate: 0.055, tax_label: 'Auto Sales Tax', doc_fee_cap: null, typical_doc_fee: 299, trade_in_credit: true },
};

const DEFAULT_RULE = {
  code: '',
  name: 'United States',
  tax_rate: 0.0725,
  tax_label: 'Est. Auto Sales Tax',
  doc_fee_cap: null,
  typical_doc_fee: 499,
  trade_in_credit: true,
  tax_cap_dollars: null,
};

/** Extract 2-letter US state code from strings like "Atlanta, GA (30306)", "GA", or "Austin, TX". */
export function extractStateCode(input = '') {
  const s = String(input || '').trim().toUpperCase();
  if (!s) return '';
  if (STATE_AUTO_RULES[s]) return s;
  const commaMatch = s.match(/,\s*([A-Z]{2})\b/);
  if (commaMatch && STATE_AUTO_RULES[commaMatch[1]]) return commaMatch[1];
  const wordMatches = s.match(/\b([A-Z]{2})\b/g) || [];
  for (const w of wordMatches) {
    if (STATE_AUTO_RULES[w]) return w;
  }
  return '';
}

/** Return exact state auto tax, doc fee cap, and trade-in tax credit rules. */
export function getStateAutoRules(stateOrLocation = '') {
  const code = extractStateCode(stateOrLocation);
  if (!code || !STATE_AUTO_RULES[code]) return { ...DEFAULT_RULE };
  return {
    code,
    tax_cap_dollars: null,
    ...STATE_AUTO_RULES[code],
  };
}

/**
 * Calculate the exact dealer trade-in offer required to break even with a standalone cash offer
 * (e.g., Carvana / CarMax) after factoring in the buyer's state Trade-In Sales Tax Credit.
 */
export function calculateTradeInBreakEven({ cashOffer = 0, stateOrLocation = '', taxRateOverride = null } = {}) {
  const cash = Math.max(0, Number(cashOffer || 0));
  const rules = getStateAutoRules(stateOrLocation);
  const taxRate = taxRateOverride !== null && taxRateOverride !== undefined ? Number(taxRateOverride) : rules.tax_rate;

  if (cash <= 0) {
    return {
      cash_offer: 0,
      state_code: rules.code,
      state_name: rules.name,
      tax_rate: taxRate,
      trade_in_credit: rules.trade_in_credit,
      dealer_breakeven_offer: 0,
      tax_credit_value: 0,
      summary: 'Enter a baseline cash offer (from Carvana or CarMax) to compute your exact dealer trade-in floor.',
    };
  }

  if (!rules.trade_in_credit || taxRate <= 0) {
    return {
      cash_offer: cash,
      state_code: rules.code,
      state_name: rules.name,
      tax_rate: taxRate,
      trade_in_credit: false,
      dealer_breakeven_offer: Math.round(cash),
      tax_credit_value: 0,
      summary: `${rules.name} does not offer a trade-in sales tax credit — only trade in at the dealer if they beat $${cash.toLocaleString()} directly.`,
    };
  }

  // Solve: dealerOffer * (1 + taxRate) = cashOffer  =>  dealerOffer = cashOffer / (1 + taxRate)
  const breakEven = Math.round(cash / (1 + taxRate));
  const taxSavings = Math.round(cash - breakEven);
  return {
    cash_offer: Math.round(cash),
    state_code: rules.code,
    state_name: rules.name,
    tax_rate: taxRate,
    trade_in_credit: true,
    dealer_breakeven_offer: breakEven,
    tax_credit_value: taxSavings,
    summary: `In ${rules.name} (${(taxRate * 100).toFixed(2)}% ${rules.tax_label}), a dealer trade-in of $${breakEven.toLocaleString()} + $${taxSavings.toLocaleString()} tax credit equals selling outright for $${Math.round(cash).toLocaleString()}. Walk away from any dealer trade-in below $${breakEven.toLocaleString()}!`,
  };
}
