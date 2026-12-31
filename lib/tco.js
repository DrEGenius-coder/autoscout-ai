/** Total Cost of Ownership (TCO) and Auto Loan Financing calculator. */

import { lookupCatalogEntry } from './catalog.js';

function monthlyPayment(principal, annualRatePct, termMonths) {
  if (principal <= 0 || termMonths <= 0) return 0;
  const r = annualRatePct / 100 / 12;
  if (r === 0) return principal / termMonths;
  return (principal * (r * (1 + r) ** termMonths)) / ((1 + r) ** termMonths - 1);
}

export function calculateTcoAndLoan({
  purchase_price = 24500,
  down_payment = 5000,
  trade_in = 0,
  apr = 6.25,
  term_months = 60,
  tax_rate = 0.0825,
  trade_in_tax_credit = true,
  fees = 850,
  annual_miles = 12000,
  mpg = null,
  fuel_type = 'gas',
  fuel_price = 3.55,
  electricity_kwh_price = 0.16,
  annual_insurance = null,
  annual_maintenance = null,
  ownership_years = 5,
  depreciation_rate = null,
  use_model_defaults = false,
  make = '',
  model = '',
} = {}) {
  const entry = make && model ? lookupCatalogEntry(make, model) : null;
  let maint =
    use_model_defaults || annual_maintenance === null || annual_maintenance === undefined || Number(annual_maintenance) === 520
      ? entry?.annual_maintenance ?? 520
      : Number(annual_maintenance);
  let ins =
    use_model_defaults || annual_insurance === null || annual_insurance === undefined || Number(annual_insurance) === 1550
      ? entry?.annual_insurance ?? 1550
      : Number(annual_insurance);
  let depRate =
    use_model_defaults || depreciation_rate === null || depreciation_rate === undefined || Number(depreciation_rate) === 0.1
      ? entry?.annual_depreciation ?? 0.1
      : Number(depreciation_rate);
  let effMpg =
    use_model_defaults || mpg === null || mpg === undefined || Number(mpg) === 32
      ? entry
        ? String(fuel_type).toLowerCase() === 'hybrid'
          ? entry.hybrid_mpg || entry.mpg_combined
          : entry.mpg_combined
        : 32
      : Number(mpg);

  const price = Number(purchase_price);
  const trade = Number(trade_in);
  const down = Number(down_payment);
  const taxable = trade_in_tax_credit ? Math.max(0, price - trade) : Math.max(0, price);
  const salesTax = Math.round(taxable * Number(tax_rate));
  const otdPrice = Math.round(price + salesTax + Number(fees));
  const principal = Math.max(0, otdPrice - down - trade);

  const term = Number(term_months);
  const rate = Number(apr);
  const pmt = monthlyPayment(principal, rate, term);
  const totalInterest = Math.max(0, pmt * term - principal);

  const cuApr = Math.max(3.5, Number((rate - 0.75).toFixed(2)));
  const dealerApr = Number((rate + 1.75).toFixed(2));
  const cuPmt = monthlyPayment(principal, cuApr, term);
  const dealerPmt = monthlyPayment(principal, dealerApr, term);
  const cuInterest = Math.max(0, cuPmt * term - principal);
  const dealerInterest = Math.max(0, dealerPmt * term - principal);

  const miles = Number(annual_miles);
  const years = Number(ownership_years);
  const annualFuel =
    String(fuel_type).toLowerCase() === 'ev'
      ? (miles / 3.4) * Number(electricity_kwh_price)
      : (miles / Math.max(10, effMpg)) * Number(fuel_price);

  const residual = price * (1 - depRate) ** years;
  const totalDep = Math.max(0, price - residual);
  let totalMaint = 0;
  for (let y = 0; y < years; y++) totalMaint += maint * 1.06 ** y;
  const totalIns = ins * years;
  const totalFuel = annualFuel * years;
  const interestInWindow = totalInterest * (Math.min(term, years * 12) / Math.max(1, term));

  const trueTco = totalDep + salesTax + Number(fees) + interestInWindow + totalFuel + totalIns + totalMaint;
  const costPerMile = trueTco / Math.max(1, miles * years);

  return {
    otd_price: otdPrice,
    sales_tax: salesTax,
    loan_principal: principal,
    financing: {
      apr: rate,
      term_months: term,
      monthly_payment: Number(pmt.toFixed(2)),
      total_interest: Number(totalInterest.toFixed(2)),
      total_cost_financed: Number((otdPrice + totalInterest).toFixed(2)),
      scenarios: [
        {
          label: 'Credit Union Pre-Approval',
          apr: cuApr,
          monthly_payment: Number(cuPmt.toFixed(2)),
          total_interest: Number(cuInterest.toFixed(2)),
          savings_vs_dealer: Number((dealerInterest - cuInterest).toFixed(2)),
        },
        {
          label: 'Your Current Rate',
          apr: rate,
          monthly_payment: Number(pmt.toFixed(2)),
          total_interest: Number(totalInterest.toFixed(2)),
          savings_vs_dealer: Number((dealerInterest - totalInterest).toFixed(2)),
        },
        {
          label: 'Typical Dealer Markup (+1.75%)',
          apr: dealerApr,
          monthly_payment: Number(dealerPmt.toFixed(2)),
          total_interest: Number(dealerInterest.toFixed(2)),
          savings_vs_dealer: 0,
        },
      ],
    },
    tco: {
      ownership_years: years,
      estimated_resale_value: Math.round(residual),
      true_total_cost: Math.round(trueTco),
      monthly_true_cost: Math.round(trueTco / (years * 12)),
      cost_per_mile: Number(costPerMile.toFixed(2)),
      breakdown: {
        depreciation: Math.round(totalDep),
        taxes_and_fees: Math.round(salesTax + Number(fees)),
        financing_interest: Math.round(interestInWindow),
        fuel_or_charging: Math.round(totalFuel),
        insurance: Math.round(totalIns),
        maintenance_and_repairs: Math.round(totalMaint),
      },
    },
  };
}
