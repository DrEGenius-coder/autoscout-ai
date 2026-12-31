/** Fair market valuation, OTD fee breakdown, red-flag detection, and deal scoring. */

import { lookupCatalogEntry } from './catalog.js';

const RED_FLAG_PATTERNS = [
  [
    /\b(salvage|rebuilt|flood|lemon|branded title|total loss)\b/i,
    'critical',
    'Branded or salvage title mentioned — resale value drops 25–40% and insurers/lenders often refuse coverage.',
  ],
  [
    /\b(as[- ]?is|no test drives?|cash only|must tow|mechanic special)\b/i,
    'high',
    "Restrictive sale terms ('as-is' / cash only / no test drive) — walk away unless priced for major repairs.",
  ],
  [
    /\b(ac just needs|easy fix|minor leak|sensor light|check engine|cel on|simple recharge)\b/i,
    'high',
    "Seller downplays a mechanical defect ('easy fix' / CEL) — often hides a $1,000–$3,500 repair.",
  ],
  [
    /\b(fleet|rental|commercial use|rideshare|uber|lyft)\b/i,
    'medium',
    'Prior rental/fleet/commercial usage — verify maintenance records and drivetrain/suspension wear.',
  ],
  [
    /\b(nitrogen|vin etch|paint protection|lojack|appearance package|dealer prep|reconditioning fee|market adjustment)\b/i,
    'medium',
    'Mandatory dealer add-ons or junk fees mentioned — negotiate to remove 100% of these from OTD price.',
  ],
  [
    /\b(wire transfer|gift card|deployed overseas|shipping company|escrow service)\b/i,
    'critical',
    'Classic online auto-scam phrasing — never wire money before inspecting the car and title in person.',
  ],
];

export function estimateFairValue({
  year,
  make,
  model,
  mileage,
  title_status = 'clean',
  accidents = 0,
  trim = '',
}) {
  const currentYear = 2026;
  const age = Math.max(1, currentYear - Number(year));
  const entry = lookupCatalogEntry(make, model);

  let baseMsrp = entry ? entry.typical_msrp_new : 32000;
  const depRate = entry ? entry.annual_depreciation : 0.11;

  const trimL = String(trim || '').toLowerCase();
  if (/(hybrid|limited|touring|xse|ex-l|platinum|awd|gt)/.test(trimL)) {
    baseMsrp = Math.round(baseMsrp * 1.1);
  } else if (/(^lx\b|^le\b|base|\bs\b)/.test(trimL)) {
    baseMsrp = Math.round(baseMsrp * 0.96);
  }

  const depFactor = 0.88 * (1 - depRate) ** Math.max(0, age - 1);
  const baseVal = baseMsrp * Math.max(0.22, depFactor);

  const expectedMileage = age * 12000;
  const mileageDelta = Number(mileage) - expectedMileage;
  const mileAdj = Math.max(-baseVal * 0.28, Math.min(baseVal * 0.14, -mileageDelta * 0.11));
  let val = baseVal + mileAdj;

  const tStatus = String(title_status || 'clean').trim().toLowerCase();
  if (['salvage', 'rebuilt', 'flood', 'lemon', 'branded'].includes(tStatus)) val *= 0.68;
  else if (tStatus && tStatus !== 'clean') val *= 0.85;

  if (Number(accidents) >= 2) val *= 0.84;
  else if (Number(accidents) === 1) val *= 0.92;

  const fairMid = Math.max(3500, Math.round(val / 100) * 100);
  return {
    fair_value_low: Math.round((fairMid * 0.94) / 100) * 100,
    fair_value_mid: fairMid,
    fair_value_high: Math.round((fairMid * 1.06) / 100) * 100,
    expected_mileage: expectedMileage,
    mileage_delta: mileageDelta,
    catalog_matched: Boolean(entry),
  };
}

export function analyzeListing({
  year,
  make,
  model,
  asking_price,
  mileage,
  trim = '',
  title_status = 'clean',
  accidents = 0,
  owners = 1,
  seller_type = 'dealer',
  days_on_lot = 21,
  doc_fee = 499,
  addons_fee = 0,
  tax_rate = 0.0825,
  listing_text = '',
  recall_count = 0,
}) {
  const ask = Number(asking_price);
  const miles = Number(mileage);
  const val = estimateFairValue({ year, make, model, mileage: miles, title_status, accidents, trim });
  const fairMid = val.fair_value_mid;
  const entry = lookupCatalogEntry(make, model);

  const isDealer = String(seller_type || 'dealer').toLowerCase() === 'dealer';
  const regTitleEst = isDealer ? 385 : 285;
  const effectiveDoc = isDealer ? Math.max(0, Number(doc_fee || 0)) : 0;
  const effectiveAddons = Math.max(0, Number(addons_fee || 0));
  const salesTax = Math.round((ask + effectiveAddons) * Number(tax_rate || 0.0825));
  const estimatedOtd = ask + effectiveDoc + effectiveAddons + regTitleEst + salesTax;

  const fairDoc = isDealer ? Math.min(effectiveDoc, 250) : 0;
  const targetOtd = Math.round(val.fair_value_low * (1 + Number(tax_rate || 0.0825))) + fairDoc + regTitleEst;

  const red_flags = [];
  let score = 78;

  const priceDiff = ask - fairMid;
  const pricePct = (priceDiff / Math.max(1, fairMid)) * 100;
  if (pricePct <= -8) score += 14;
  else if (pricePct <= -3) score += 8;
  else if (pricePct <= 4) score += 2;
  else if (pricePct <= 10) {
    score -= 9;
    red_flags.push({
      severity: 'medium',
      title: 'Above Fair Market Value',
      detail: `Asking price is $${priceDiff.toLocaleString()} (${pricePct.toFixed(1)}%) above estimated fair midpoint ($${fairMid.toLocaleString()}).`,
    });
  } else {
    score -= 18;
    red_flags.push({
      severity: 'high',
      title: 'Significantly Overpriced',
      detail: `Asking price is $${priceDiff.toLocaleString()} (${pricePct.toFixed(1)}%) above fair midpoint ($${fairMid.toLocaleString()}). Strong counter-offer required.`,
    });
  }

  if (pricePct < -28) {
    red_flags.push({
      severity: 'high',
      title: 'Suspiciously Below Market',
      detail: 'Price is >28% below market — verify clean title, odometer accuracy, and hidden frame/flood damage.',
    });
  }

  const tStatus = String(title_status || 'clean').trim().toLowerCase();
  if (tStatus !== 'clean') {
    score -= 28;
    red_flags.push({
      severity: 'critical',
      title: `Non-Clean Title (${tStatus})`,
      detail: 'Branded titles hurt resale, financing eligibility, and comprehensive insurance coverage.',
    });
  }

  if (Number(accidents) >= 2) {
    score -= 18;
    red_flags.push({
      severity: 'high',
      title: `Multiple Reported Accidents (${accidents})`,
      detail: 'Demand frame-measurement report and an independent pre-purchase inspection (PPI).',
    });
  } else if (Number(accidents) === 1) {
    score -= 7;
    red_flags.push({
      severity: 'medium',
      title: '1 Reported Accident',
      detail: 'Verify minor cosmetic vs structural/airbag deployment and negotiate a $1,000–$1,800 discount.',
    });
  }

  if (Number(owners) >= 4) {
    score -= 6;
    red_flags.push({
      severity: 'medium',
      title: `High Owner Turnover (${owners} owners)`,
      detail: 'Frequent ownership changes can signal recurring unresolved mechanical issues.',
    });
  }

  if (effectiveDoc > 500) {
    score -= 5;
    red_flags.push({
      severity: 'medium',
      title: `High Dealer Doc Fee ($${effectiveDoc.toLocaleString()})`,
      detail: 'Doc fee exceeds $500; offset it with an equivalent reduction in the vehicle selling price.',
    });
  }

  if (effectiveAddons > 0) {
    score -= Math.min(10, 4 + Math.floor(effectiveAddons / 500));
    red_flags.push({
      severity: 'high',
      title: `Removable Dealer Add-Ons ($${effectiveAddons.toLocaleString()})`,
      detail: 'Paint protection, VIN etching, nitrogen, and dealer prep fees are pure margin — demand $0.',
    });
  }

  if (entry) {
    if (entry.avoid_years.includes(Number(year))) {
      score -= 14;
      red_flags.push({
        severity: 'high',
        title: `Caution Model Year (${year} ${make} ${model})`,
        detail: `Known model-year reliability pitfall. ${entry.known_notes}`,
      });
    }
    if (entry.reliability_score >= 90) score += 6;
  }

  if (val.mileage_delta > 25000) {
    score -= 7;
    red_flags.push({
      severity: 'medium',
      title: 'High Mileage for Model Year',
      detail: `${miles.toLocaleString()} mi is ${val.mileage_delta.toLocaleString()} mi above average for a ${year}. Verify major interval maintenance.`,
    });
  }

  if (Number(recall_count) > 0) {
    score -= Math.min(8, Number(recall_count) * 2);
    red_flags.push({
      severity: 'medium',
      title: `${recall_count} NHTSA Safety Recall(s) on Model Year`,
      detail: 'Require proof of completed free dealer recall remedies before signing.',
    });
  }

  if (listing_text) {
    for (const [pattern, severity, detail] of RED_FLAG_PATTERNS) {
      if (pattern.test(listing_text)) {
        score -= severity === 'critical' ? 20 : severity === 'high' ? 10 : 4;
        red_flags.push({ severity, title: 'Listing Text Warning', detail });
      }
    }
  }

  const negotiation_leverage = [];
  if (Number(days_on_lot) >= 45) {
    negotiation_leverage.push(`Car has sat ${days_on_lot} days on the lot — dealer floorplan interest gives strong discount leverage.`);
  } else if (Number(days_on_lot) >= 25) {
    negotiation_leverage.push(`Aging inventory (${days_on_lot} days on lot) gives room for a 5–8% OTD concession.`);
  }
  if (effectiveAddons > 0) negotiation_leverage.push(`Strip $${effectiveAddons.toLocaleString()} in dealer add-ons immediately.`);
  if (priceDiff > 500) negotiation_leverage.push(`Cite fair market midpoint of $${fairMid.toLocaleString()} ($${priceDiff.toLocaleString()} below ask).`);

  const deal_score = Math.max(10, Math.min(99, Math.round(score)));
  let verdict = 'Poor Value — Proceed with Caution';
  if (tStatus !== 'clean' || deal_score < 45) verdict = 'High Risk — Walk Away or Inspect Deeply';
  else if (deal_score >= 84) verdict = 'Great Deal';
  else if (deal_score >= 70) verdict = 'Fair Deal — Negotiate Fees';
  else if (deal_score >= 56) verdict = 'Overpriced — Counter Aggressively';

  return {
    deal_score,
    verdict,
    asking_price: ask,
    fair_value_low: val.fair_value_low,
    fair_value_mid: fairMid,
    fair_value_high: val.fair_value_high,
    price_vs_fair_mid: priceDiff,
    price_vs_fair_pct: Number(pricePct.toFixed(1)),
    otd_breakdown: {
      vehicle_price: ask,
      doc_fee: effectiveDoc,
      addons_fee: effectiveAddons,
      sales_tax: salesTax,
      registration_title_est: regTitleEst,
      estimated_otd: estimatedOtd,
      target_otd: targetOtd,
      potential_savings: Math.max(0, estimatedOtd - targetOtd),
    },
    red_flags,
    negotiation_leverage,
    model_notes: entry ? entry.known_notes : '',
  };
}
