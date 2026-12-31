/** Fair market valuation, OTD fee breakdown, red-flag detection, and deal scoring. */

import { lookupCatalogEntry } from './catalog.js';
import { getStateAutoRules } from './stateRules.js';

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
    /\b(wire transfer|gift card|deployed overseas|shipping company|escrow service|zelle deposit|cashapp deposit|venmo deposit|hold deposit|ebay motors protection)\b/i,
    'critical',
    'Classic private-party auto scam phrasing — never send a deposit, wire, Zelle, or gift card before inspecting the car and title in person.',
  ],
  [
    /\b(no title|lost title|bill of sale only|missing title|open title|selling for (?:my )?(?:uncle|cousin|brother|sister|friend|neighbor))\b/i,
    'critical',
    'High risk of title-jumping / curbstoning — always require a clean physical title matching the seller’s government photo ID.',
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

export function isNoHaggleSeller(dealerName = '', source = '') {
  return /\b(carvana|carmax|echopark|driveway)\b/i.test(`${dealerName} ${source}`);
}

const OEM_FRANCHISE_BRANDS_RE =
  /\b(toyota|honda|mazda|subaru|nissan|ford|chevrolet|chevy|volkswagen|\bvw\b|hyundai|kia|bmw|audi|lexus|acura|porsche|genesis|mercedes|volvo|infiniti|cadillac|buick|gmc|chrysler|dodge|jeep|ram|mini|lincoln|mitsubishi|jaguar|land rover)\b/i;

const TOP_REPUTATION_GROUPS_RE =
  /\b(sewell|hendrick|jim ellis|penske|park place|nalley|hennessy|sonic|autonation|lithi|asbury|classic|rick case|walser|bergstrom|ken garff)\b/i;

const LOW_TRUST_LOT_RE =
  /\b(buy here pay here|bhph|ez credit|easy credit|bad credit|no credit|cash cars|auto liquidators|wholesale direct|discount auto|budget auto|repo|salvage|rebuild)\b/i;

/**
 * Evaluate dealership/seller reputation & trust (preferring strong-reputation franchise dealers
 * and transparent no-extra-fee sellers over poor-rated or high-risk lots).
 */
export function evaluateDealerReputation({
  dealer_name = '',
  source = '',
  seller_type = 'dealer',
  make = '',
  no_extra_dealer_fees = false,
  dealer_rating = null,
  dealer_review_count = 0,
  location = '',
} = {}) {
  const name = String(dealer_name || '').trim();
  const isPrivate = String(seller_type || '').toLowerCase() === 'private' || /private/i.test(`${source} ${name}`);
  const isNoHaggle = isNoHaggleSeller(name, source);
  const ratingNum = dealer_rating !== null && dealer_rating !== undefined && Number(dealer_rating) > 0
    ? Number(dealer_rating)
    : null;
  const reviewsNum = Number(dealer_review_count || 0);

  const googleReviewsUrl =
    !isPrivate && name && !/^local listing/i.test(name)
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${location} reviews`.trim())}`
      : '';

  if (isPrivate) {
    return {
      reputation_score: 72,
      score_delta: 0,
      tier: 'private_party',
      badge: 'Private Party · $0 Dealer Fees',
      note: 'Private owner — saves $500–$1,500 in dealer fees; always verify ID matches title, run VIN check, and do a PPI.',
      rating: null,
      review_count: 0,
      google_reviews_url: '',
      warning: null,
    };
  }

  let repScore = 68;
  let scoreDelta = 0;
  let badge = 'Independent Dealer · Check Reviews';
  let tier = 'standard';
  let warning = null;
  const reasons = [];

  if (isNoHaggle) {
    repScore = 76;
    badge = 'National No-Haggle Retailer';
    tier = 'national';
    reasons.push('Transparent fixed pricing with 7-day return window.');
  } else if (LOW_TRUST_LOT_RE.test(name)) {
    repScore = 36;
    scoreDelta -= 11;
    badge = 'Caution · High-Risk Lot';
    tier = 'poor';
    warning = {
      severity: 'high',
      title: 'Low-Trust / High-Risk Dealer Lot',
      detail: `${name} matches high-risk independent/BHPH lot patterns — verify Google reviews carefully and insist on an independent PPI.`,
    };
  } else {
    const isFranchise = OEM_FRANCHISE_BRANDS_RE.test(name);
    const isTopGroup = TOP_REPUTATION_GROUPS_RE.test(name);
    const sameBrandFranchise =
      Boolean(make) &&
      new RegExp(`\\b${String(make).replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'i').test(name);

    if (isFranchise) {
      repScore += 14;
      scoreDelta += 4;
      tier = 'strong';
      badge = sameBrandFranchise ? 'OEM Franchise · Same Brand' : 'Franchise Dealer · High Trust';
      reasons.push('OEM franchise store subject to factory CSI reputation standards.');
    }
    if (sameBrandFranchise) {
      repScore += 5;
      scoreDelta += 2;
      reasons.push(`Factory-trained ${make} technicians & in-house recall remedies.`);
    }
    if (isTopGroup) {
      repScore += 5;
      scoreDelta += 2;
      reasons.push('Established major dealer group with strong customer service track record.');
    }
  }

  if (no_extra_dealer_fees) {
    repScore += 7;
    scoreDelta += 4;
    reasons.push('Verified no extra hidden dealer fees.');
    if (tier !== 'poor') badge = 'High Trust · No Extra Fees';
  }

  // Live verified star rating (from Google / Schema AggregateRating when available)
  if (ratingNum !== null) {
    if (ratingNum >= 4.6) {
      repScore = Math.max(repScore, 92);
      scoreDelta += 6;
      tier = 'strong';
      badge = `${ratingNum.toFixed(1)}★ Top-Rated Dealer`;
      reasons.push(`Verified ${ratingNum.toFixed(1)}★ rating${reviewsNum ? ` (${reviewsNum.toLocaleString()} reviews)` : ''}.`);
    } else if (ratingNum >= 4.2) {
      repScore = Math.max(repScore, 82);
      scoreDelta += 2;
      tier = 'strong';
      badge = `${ratingNum.toFixed(1)}★ Well-Rated`;
    } else if (ratingNum >= 3.6) {
      repScore = Math.min(repScore, 58);
      scoreDelta -= 4;
      tier = 'mixed';
      badge = `${ratingNum.toFixed(1)}★ Mixed Reviews`;
    } else {
      repScore = Math.min(repScore, 34);
      scoreDelta -= 12;
      tier = 'poor';
      badge = `${ratingNum.toFixed(1)}★ Poor Reviews`;
      warning = {
        severity: 'high',
        title: `Poor Dealer Reputation (${ratingNum.toFixed(1)}★)`,
        detail: `${name} has a low customer rating (${ratingNum.toFixed(1)}★) — prefer higher-rated competing dealerships.`,
      };
    }
  }

  return {
    reputation_score: Math.max(15, Math.min(99, Math.round(repScore))),
    score_delta: Math.max(-14, Math.min(10, scoreDelta)),
    tier,
    badge,
    note: reasons.join(' ') || 'Check Google reviews for hidden-fee complaints before visiting.',
    rating: ratingNum,
    review_count: reviewsNum,
    google_reviews_url: googleReviewsUrl,
    warning,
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
  dealer_name = '',
  source = '',
  location = '',
  state_code = '',
  market_comp_mid = null,
  no_haggle = false,
  no_extra_dealer_fees = false,
  dealer_rating = null,
  dealer_review_count = 0,
  days_on_lot = 21,
  doc_fee = null,
  addons_fee = 0,
  tax_rate = null,
  listing_text = '',
  recall_count = 0,
}) {
  const ask = Number(asking_price);
  const miles = Number(mileage);
  const stateRules = getStateAutoRules(state_code || location);
  const val = estimateFairValue({ year, make, model, mileage: miles, title_status, accidents, trim });

  // Live Local Market-Comp Calibration: blend 65% real local comp median + 35% catalog curve
  // so rare/top trims (e.g. Golf GTI Autobahn) are priced to today's actual market instead of lowballing!
  const hasComp = Number.isFinite(Number(market_comp_mid)) && Number(market_comp_mid) >= 3500;
  const fairMid = hasComp
    ? Math.round((Number(market_comp_mid) * 0.65 + val.fair_value_mid * 0.35) / 100) * 100
    : val.fair_value_mid;
  const fairLow = Math.round((fairMid * 0.94) / 100) * 100;
  const fairHigh = Math.round((fairMid * 1.06) / 100) * 100;
  const entry = lookupCatalogEntry(make, model);

  const isNoHaggle = Boolean(no_haggle) || isNoHaggleSeller(dealer_name, source);
  const isPrivate = String(seller_type || 'dealer').toLowerCase() === 'private';
  const isDealer = !isPrivate;
  const effectiveTaxRate =
    tax_rate !== null && tax_rate !== undefined && Number.isFinite(Number(tax_rate))
      ? Number(tax_rate)
      : stateRules.tax_rate;
  const regTitleEst = isDealer ? 385 : 285;
  const rawDoc = doc_fee !== null && doc_fee !== undefined ? Number(doc_fee) : stateRules.typical_doc_fee;
  const effectiveDoc = isNoHaggle || isPrivate ? 0 : Math.max(0, rawDoc);
  const effectiveAddons = isNoHaggle || isPrivate ? 0 : Math.max(0, Number(addons_fee || 0));
  const rawTax = Math.round((ask + effectiveAddons) * effectiveTaxRate);
  const salesTax = stateRules.tax_cap_dollars ? Math.min(rawTax, stateRules.tax_cap_dollars) : rawTax;
  const estimatedOtd = ask + effectiveDoc + effectiveAddons + regTitleEst + salesTax;

  const fairDoc = isDealer
    ? stateRules.doc_fee_cap
      ? Math.min(effectiveDoc, stateRules.doc_fee_cap)
      : Math.min(effectiveDoc, 250)
    : 0;

  // No-haggle retailers (Carvana / CarMax) do not negotiate: Target OTD == Fixed OTD.
  // For negotiable dealers, anchor to live-calibrated fairLow while clamping realistic 4%-11% spread
  // so dealers engage instead of ghosting unrealistic lowballs.
  const rawTargetTax = Math.round(fairLow * effectiveTaxRate);
  const targetTax = stateRules.tax_cap_dollars ? Math.min(rawTargetTax, stateRules.tax_cap_dollars) : rawTargetTax;
  const rawTargetOtd = fairLow + targetTax + fairDoc + regTitleEst;
  const targetOtd = isNoHaggle
    ? estimatedOtd
    : hasComp
    ? Math.max(Math.round(estimatedOtd * 0.89), Math.min(Math.round(estimatedOtd * 0.96), rawTargetOtd))
    : rawTargetOtd;

  const dealerReputation = evaluateDealerReputation({
    dealer_name,
    source,
    seller_type,
    make,
    no_extra_dealer_fees,
    dealer_rating,
    dealer_review_count,
    location,
  });

  const red_flags = [];
  let score = 78 + dealerReputation.score_delta;
  if (dealerReputation.warning) {
    red_flags.push(dealerReputation.warning);
  }
  if (isDealer && !isNoHaggle && stateRules.doc_fee_cap && effectiveDoc > stateRules.doc_fee_cap) {
    score -= 6;
    red_flags.push({
      severity: 'high',
      title: `Doc Fee Exceeds ${stateRules.name} Statutory Cap ($${stateRules.doc_fee_cap})`,
      detail: `Charged $${effectiveDoc.toLocaleString()}, but ${stateRules.name} legally caps dealer doc fees at $${stateRules.doc_fee_cap}. Demand immediate correction.`,
    });
  }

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
      detail: `Asking price is $${priceDiff.toLocaleString()} (${pricePct.toFixed(1)}%) above fair midpoint ($${fairMid.toLocaleString()}). ${
        isNoHaggle
          ? 'Because this retailer is non-negotiable, you can beat this price at local dealers.'
          : 'Strong counter-offer required.'
      }`,
    });
  }

  // No-Haggle Reality Adjustment (Carvana / CarMax):
  // Since traditional dealers drop ~5-8% via Reverse-Bid while Carvana won't budge $1,
  // penalize no-haggle premiums more strictly, while rewarding rare below-market fixed prices
  // for $0 junk fees + 7-day return protection.
  if (isNoHaggle) {
    if (pricePct > 6) score -= 10;
    else if (pricePct > 0) score -= 6;
    else if (pricePct <= -2) score += 3;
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
      detail: isNoHaggle
        ? 'Reported accident on a fixed-price vehicle — verify structural history during the 7-day return window.'
        : 'Verify minor cosmetic vs structural/airbag deployment and negotiate a $1,000–$1,800 discount.',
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
  if (isNoHaggle) {
    negotiation_leverage.push(
      `Fixed-price retailer ($0 negotiation, $0 doc fees, 7-day return) — use this $${estimatedOtd.toLocaleString()} OTD as a written benchmark ceiling to force local dealers lower.`
    );
  } else {
    if (Number(days_on_lot) >= 45) {
      negotiation_leverage.push(`Car has sat ${days_on_lot} days on the lot — dealer floorplan interest gives strong discount leverage.`);
    } else if (Number(days_on_lot) >= 25) {
      negotiation_leverage.push(`Aging inventory (${days_on_lot} days on lot) gives room for a 5–8% OTD concession.`);
    }
    if (effectiveAddons > 0) negotiation_leverage.push(`Strip $${effectiveAddons.toLocaleString()} in dealer add-ons immediately.`);
    if (priceDiff > 500) negotiation_leverage.push(`Cite fair market midpoint of $${fairMid.toLocaleString()} ($${priceDiff.toLocaleString()} below ask).`);
  }

  const deal_score = Math.max(10, Math.min(99, Math.round(score)));
  let verdict = isNoHaggle ? 'Overpriced Fixed Price — Skip' : 'Poor Value — Proceed with Caution';
  if (tStatus !== 'clean' || deal_score < 45) {
    verdict = 'High Risk — Walk Away or Inspect Deeply';
  } else if (isNoHaggle) {
    if (deal_score >= 84) verdict = 'Great No-Haggle Price (7-Day Return)';
    else if (deal_score >= 70) verdict = 'Fair Fixed Price · Use as Dealer Anchor';
    else if (deal_score >= 56) verdict = 'No-Haggle Premium · Better Negotiating';
  } else {
    if (deal_score >= 84) verdict = 'Great Deal';
    else if (deal_score >= 70) verdict = 'Fair Deal — Negotiate Fees';
    else if (deal_score >= 56) verdict = 'Overpriced — Counter Aggressively';
  }

  return {
    deal_score,
    verdict,
    is_no_haggle: isNoHaggle,
    is_private_party: isPrivate,
    market_calibrated: hasComp,
    state_rules: stateRules,
    dealer_reputation: dealerReputation,
    asking_price: ask,
    fair_value_low: fairLow,
    fair_value_mid: fairMid,
    fair_value_high: fairHigh,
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
