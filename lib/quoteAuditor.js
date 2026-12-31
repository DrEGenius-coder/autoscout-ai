/**
 * Buyer's Order / Dealer Quote Line-Item Auditor ($0 API cost).
 *
 * Parses pasted dealer email quotes or pencil-worksheet line items into:
 *  - Vehicle Selling Price
 *  - Legitimate Government Fees (Tax/TAVT, Title, Registration, Tag)
 *  - Dealer Doc / Admin Fee (checked against state statutory caps via lib/stateRules.js)
 *  - 100% Removable Junk Profit Add-Ons (Recon, Prep, LoJack, Nitrogen, VIN Etch, Paint, GAP, Warranty)
 *
 * Audits tax math, calculates the true clean OTD, and drafts a surgical strike-out reply email.
 */

import { getStateAutoRules } from './stateRules.js';

const LINE_RULES = [
  {
    category: 'quoted_total',
    verdict: 'Total',
    re: /\b(out[- ]?the[- ]?door|otd\b|total\s*(?:price|due|balance|cash|delivered|amount)|balance\s*due|grand\s*total|net\s*price)\b/i,
  },
  {
    category: 'vehicle_price',
    verdict: 'Base Price',
    re: /\b(selling\s*price|sale\s*price|vehicle\s*price|internet\s*price|car\s*price|cash\s*price|list\s*price|base\s*price|msrp)\b/i,
  },
  {
    category: 'doc_fee',
    verdict: 'Negotiable / Cap-Checked',
    re: /\b(doc(?:ument(?:ation|ary)?)?\s*fee|dealer\s*(?:admin|service|processing|conveyance)\s*fee|admin(?:istrative)?\s*fee|processing\s*fee|conveyance\s*fee)\b/i,
  },
  {
    category: 'gov_fee',
    verdict: 'Legit Gov Fee',
    re: /\b(sales?\s*tax|tavt|ad\s*valorem|excise\s*tax|highway\s*use\s*tax|use\s*tax|title(?:\s*(?:&|and)\s*(?:tag|reg|license))?|registration|license\s*fee|tag\s*fee|gov(?:ernment)?\s*fee|state\s*fee|dmv|electronic\s*filing|lemon\s*law)\b/i,
  },
  {
    category: 'junk_addon',
    verdict: 'Strike Out ($0)',
    re: /\b(reconditioning|recon\s*fee|dealer\s*prep|inspection\s*fee|certification\s*fee|cpo\s*fee|appearance|protection\s*(?:pkg|package|plan)|paint|ceramic|fabric|interior|permaplate|cilajet|zu?rb|nitrogen|vin\s*etch|theft|lojack|karr|gps|pulse|brake\s*light|tinted?\s*windows?|window\s*tint|wheel\s*locks?|door\s*edge|mud\s*guards?|floor\s*mats?|market\s*adjustment|dealer\s*add|add[- ]?ons?|accessories|gap\b|warranty|service\s*contract|vsc|tire\s*(?:&|and)\s*wheel|maintenance\s*plan)\b/i,
  },
];

function parseMoneyOnLine(line = '') {
  // Prefer dollar-prefixed values, falling back to trailing decimals/comma numbers
  const dollarMatches = [...line.matchAll(/\$\s*([0-9]{1,3}(?:,[0-9]{3})+|[0-9]{2,6})(?:\.([0-9]{2}))?/g)];
  if (dollarMatches.length) {
    const m = dollarMatches[dollarMatches.length - 1];
    return Math.round(Number(`${m[1].replace(/,/g, '')}.${m[2] || '00'}`));
  }
  const plainMatches = [...line.matchAll(/(?:^|[:\s=])([0-9]{1,3}(?:,[0-9]{3})+|[0-9]{2,6})(?:\.([0-9]{2}))?\s*$/g)];
  if (plainMatches.length) {
    const m = plainMatches[plainMatches.length - 1];
    return Math.round(Number(`${m[1].replace(/,/g, '')}.${m[2] || '00'}`));
  }
  return null;
}

function cleanLabel(line = '') {
  return line
    .replace(/\$\s*[0-9,]+(?:\.[0-9]{2})?/g, '')
    .replace(/[:=\-–—]+$/g, '')
    .replace(/^[-•*·\s]+/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 64);
}

/**
 * Audit a pasted dealer buyer's order / email quote line-by-line.
 */
export function auditDealerQuote({
  quoteText = '',
  stateOrLocation = '',
  vehicleLabel = 'vehicle',
  dealerName = 'Sales Team',
  targetOtd = null,
} = {}) {
  const rules = getStateAutoRules(stateOrLocation);
  const rawLines = String(quoteText || '')
    .split(/\r?\n|(?=\s+[•|]\s+)/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 3);

  const items = [];
  let vehiclePrice = 0;
  let quotedTotal = 0;
  let quotedTax = 0;
  let totalGovFees = 0;
  let totalDocFee = 0;
  let totalJunkAddons = 0;

  for (const line of rawLines) {
    const amount = parseMoneyOnLine(line);
    if (amount === null || amount <= 0 || amount > 500000) continue;

    let matchedRule = null;
    for (const rule of LINE_RULES) {
      if (rule.re.test(line)) {
        matchedRule = rule;
        break;
      }
    }

    const label = cleanLabel(line) || 'Line Item';
    let category = matchedRule?.category || 'other_fee';
    let verdict = matchedRule?.verdict || 'Verify';

    // Heuristic: if first big number >= $5,000 has no explicit label, treat as vehicle price
    if (category === 'other_fee' && amount >= 5000 && vehiclePrice === 0) {
      category = 'vehicle_price';
      verdict = 'Base Price';
    } else if (category === 'other_fee' && amount < 5000) {
      category = 'junk_addon';
      verdict = 'Question / Strike Out';
    }

    if (category === 'quoted_total') {
      quotedTotal = Math.max(quotedTotal, amount);
    } else if (category === 'vehicle_price') {
      if (!vehiclePrice || amount > vehiclePrice) vehiclePrice = amount;
    } else if (category === 'gov_fee') {
      totalGovFees += amount;
      if (/\b(tax|tavt|ad\s*valorem|excise)\b/i.test(line)) {
        quotedTax += amount;
      }
    } else if (category === 'doc_fee') {
      totalDocFee += amount;
    } else if (category === 'junk_addon') {
      totalJunkAddons += amount;
    }

    items.push({
      label,
      amount,
      category,
      verdict,
      flagged: category === 'junk_addon' || (category === 'doc_fee' && ((rules.doc_fee_cap && amount > rules.doc_fee_cap) || amount > 499)),
    });
  }

  const computedTotal = vehiclePrice + totalGovFees + totalDocFee + totalJunkAddons;
  const effectiveQuotedOtd = quotedTotal || computedTotal;

  const warnings = [];
  let docExcess = 0;

  if (totalJunkAddons > 0) {
    const junkNames = items.filter((i) => i.category === 'junk_addon').map((i) => `${i.label} ($${i.amount.toLocaleString()})`);
    warnings.push({
      severity: 'high',
      title: `$${totalJunkAddons.toLocaleString()} in Removable Junk Add-Ons Detected`,
      detail: `Strike out: ${junkNames.join(', ')}. These are optional dealer profit centers, not government fees.`,
    });
  }

  if (totalDocFee > 0 && rules.doc_fee_cap && totalDocFee > rules.doc_fee_cap) {
    docExcess = totalDocFee - rules.doc_fee_cap;
    warnings.push({
      severity: 'critical',
      title: `Doc Fee Exceeds ${rules.name} Legal Cap ($${rules.doc_fee_cap})`,
      detail: `Dealer quoted $${totalDocFee.toLocaleString()}, which is $${docExcess.toLocaleString()} above ${rules.name}'s statutory limit of $${rules.doc_fee_cap}.`,
    });
  } else if (totalDocFee > 500) {
    docExcess = Math.max(0, totalDocFee - 350);
    warnings.push({
      severity: 'medium',
      title: `Elevated Dealer Doc Fee ($${totalDocFee.toLocaleString()})`,
      detail: `${rules.name} does not cap doc fees — ask the dealer to offset $${docExcess.toLocaleString()} out of the vehicle selling price.`,
    });
  }

  // Tax math verification (catch dealers overcharging tax or taxing removable add-ons)
  let taxOvercharge = 0;
  if (vehiclePrice > 0 && quotedTax > 0) {
    const rawExpectedTax = Math.round(vehiclePrice * rules.tax_rate);
    const expectedTax = rules.tax_cap_dollars ? Math.min(rawExpectedTax, rules.tax_cap_dollars) : rawExpectedTax;
    if (quotedTax > expectedTax + 150) {
      taxOvercharge = quotedTax - expectedTax;
      warnings.push({
        severity: 'high',
        title: `Possible Tax Overcharge (+$${taxOvercharge.toLocaleString()})`,
        detail: `Quoted tax is $${quotedTax.toLocaleString()}, vs ~$${expectedTax.toLocaleString()} expected on $${vehiclePrice.toLocaleString()} in ${rules.name} (${(rules.tax_rate * 100).toFixed(2)}% ${rules.tax_label}). Dealers often accidentally (or intentionally) tax removable add-ons.`,
      });
    }
  }

  const totalSavingsFound = totalJunkAddons + docExcess + taxOvercharge;
  const cleanOtd = Math.max(
    1000,
    effectiveQuotedOtd > 0 ? effectiveQuotedOtd - totalSavingsFound : 0
  );
  const finalTarget = targetOtd && Number(targetOtd) > 0 ? Math.min(Number(targetOtd), cleanOtd || Number(targetOtd)) : cleanOtd;

  // Build surgical line-by-line strike-out reply email
  const strikeLines = [];
  items
    .filter((i) => i.category === 'junk_addon')
    .forEach((i) => strikeLines.push(`• Remove ${i.label} ($${i.amount.toLocaleString()})`));
  if (docExcess > 0) {
    if (rules.doc_fee_cap) {
      strikeLines.push(`• Correct Doc Fee from $${totalDocFee.toLocaleString()} to ${rules.name}'s $${rules.doc_fee_cap} legal cap`);
    } else {
      strikeLines.push(`• Offset your $${totalDocFee.toLocaleString()} doc fee out of the selling price`);
    }
  }
  if (taxOvercharge > 0) {
    strikeLines.push(`• Recalculate ${rules.tax_label} cleanly on the vehicle selling price only (saves ~$${taxOvercharge.toLocaleString()})`);
  }

  const strikeOutReply =
    strikeLines.length > 0
      ? `Hi ${dealerName},\n\nThank you for sending the itemized breakdown on the ${vehicleLabel}. I reviewed every line item and am ready to sign once we remove the non-government add-ons:\n\n${strikeLines.join('\n')}\n\nWith those items stripped out, that brings us to a clean $${Math.round(finalTarget).toLocaleString()} Out-The-Door (selling price + legitimate ${rules.tax_label} + title/reg only). Email me a revised buyer's order at $${Math.round(finalTarget).toLocaleString()} OTD and I'll lock in my deposit today.`
      : `Hi ${dealerName},\n\nThank you for the clean itemized quote on the ${vehicleLabel}. I'm comparing a few final local OTD quotes right now — if you can sharpen the selling price so we land at $${Math.round(finalTarget || effectiveQuotedOtd).toLocaleString()} OTD, I'm ready to close today.`;

  return {
    items,
    state_rules: rules,
    summary: {
      vehicle_price: vehiclePrice,
      quoted_otd: effectiveQuotedOtd,
      gov_fees: totalGovFees,
      doc_fee: totalDocFee,
      junk_addons: totalJunkAddons,
      tax_overcharge: taxOvercharge,
      doc_excess: docExcess,
      total_savings_found: totalSavingsFound,
      clean_otd: cleanOtd,
    },
    warnings,
    strike_out_reply: strikeOutReply,
  };
}
