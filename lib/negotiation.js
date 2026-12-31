/** Multi-listing comparison, negotiation playbooks, Live Copilot, and Autonomous Multi-Dealer Arena. */

import { calculateTcoAndLoan } from './tco.js';
import { analyzeListing } from './valuation.js';

export const SAMPLE_LISTINGS = [
  {
    vin: '2T3RWRFV4NW123456',
    year: 2022,
    make: 'Toyota',
    model: 'RAV4',
    trim: 'Hybrid XLE AWD',
    asking_price: 28900,
    mileage: 34200,
    title_status: 'clean',
    accidents: 0,
    owners: 1,
    seller_type: 'dealer',
    dealer_name: 'Metro Toyota Pre-Owned',
    dealer_email: 'internet-sales@metrotoyota.example.com',
    dealer_phone: '+18005550141',
    location: 'Local Metro',
    days_on_lot: 44,
    doc_fee: 599,
    addons_fee: 1295,
    listing_url: 'https://www.cars.com/vehicledetail/sample-rav4-hybrid/',
    listing_text: 'One-owner local trade, Toyota Safety Sense 2.0. Includes mandatory $1,295 Apex Appearance & Nitrogen Protection Package.',
  },
  {
    vin: '2HKRT6H80NH543210',
    year: 2022,
    make: 'Honda',
    model: 'CR-V',
    trim: 'Hybrid EX-L AWD',
    asking_price: 27400,
    mileage: 38900,
    title_status: 'clean',
    accidents: 0,
    owners: 1,
    seller_type: 'dealer',
    dealer_name: 'Midtown Honda Certified',
    dealer_email: 'sales@midtownhonda.example.com',
    dealer_phone: '+18005550188',
    location: 'Local Metro',
    days_on_lot: 31,
    doc_fee: 225,
    addons_fee: 495,
    listing_url: 'https://www.autotrader.com/cars-for-sale/sample-crv-hybrid/',
    listing_text: 'Leather, sunroof, full dealer service history, clean Carfax. $495 VIN etching installed.',
  },
  {
    vin: 'JM3KFBCM8P0112233',
    year: 2023,
    make: 'Mazda',
    model: 'CX-5',
    trim: '2.5 S Preferred AWD',
    asking_price: 24300,
    mileage: 26500,
    title_status: 'clean',
    accidents: 0,
    owners: 1,
    seller_type: 'dealer',
    dealer_name: 'Northside Mazda Certified',
    dealer_email: 'desk@northsidemazda.example.com',
    dealer_phone: '+18005550192',
    location: 'Local Metro',
    days_on_lot: 52,
    doc_fee: 450,
    addons_fee: 895,
    listing_url: 'https://www.cargurus.com/Cars/sample-cx5-preferred/',
    listing_text: 'Mazda Certified Pre-Owned, low miles, traditional 6-speed auto. Dealer prep and paint sealant $895.',
  },
];

function extractDollarAmount(text) {
  const matches = [...String(text || '').matchAll(/\$\s*([1-9]\d{0,2}(?:,\d{3})+|\d{4,6})/g)];
  const vals = matches
    .map((m) => Number(m[1].replace(/,/g, '')))
    .filter((v) => v >= 4000 && v <= 150000);
  return vals.length ? vals[vals.length - 1] : null;
}

export function compareShortlist(vehicles = [], profile = {}) {
  if (!vehicles.length) {
    return {
      count: 0,
      vehicles: [],
      best_overall: null,
      lowest_otd: null,
      strongest_leverage_anchor: null,
      summary: 'No vehicles in your shortlist yet. Add 2 or more listings to compare and cross-negotiate.',
    };
  }

  const taxRate = Number(profile.tax_rate ?? 0.0825);
  const annualMiles = Number(profile.annual_miles ?? 12000);
  const downPayment = Number(profile.down_payment ?? 5000);

  const rows = vehicles.map((v) => {
    const recalls = v.nhtsa_data?.recalls?.count || 0;
    const analysis = analyzeListing({
      ...v,
      tax_rate: taxRate,
      recall_count: recalls,
    });
    const combined = `${v.model} ${v.trim || ''}`.toLowerCase();
    const fuelHint = combined.includes('hybrid')
      ? 'hybrid'
      : /(ev|model 3|ioniq|bolt)/.test(combined)
      ? 'ev'
      : 'gas';
    const tco = calculateTcoAndLoan({
      purchase_price: v.asking_price,
      down_payment: downPayment,
      tax_rate: taxRate,
      fees: Number(v.doc_fee || 499) + Number(v.addons_fee || 0) + 385,
      annual_miles: annualMiles,
      fuel_type: fuelHint,
      make: v.make,
      model: v.model,
    });

    let negRoom = 35;
    negRoom += Math.min(30, Math.floor(Number(v.days_on_lot || 21) * 0.55));
    negRoom += Math.min(20, Math.floor(Number(v.addons_fee || 0) / 100));
    if (analysis.price_vs_fair_mid > 0) negRoom += Math.min(15, Math.floor(analysis.price_vs_fair_mid / 250));
    const negotiability = Math.min(98, negRoom);
    const composite = Number((analysis.deal_score - (tco.tco.true_total_cost / 1000) * 0.45 + 18).toFixed(1));

    return {
      id: v.id,
      label: `${v.year} ${v.make} ${v.model} ${v.trim || ''}`.trim(),
      dealer_name: v.dealer_name || 'Private / Unspecified',
      asking_price: Number(v.asking_price),
      estimated_otd: analysis.otd_breakdown.estimated_otd,
      target_otd: analysis.otd_breakdown.target_otd,
      potential_savings: analysis.otd_breakdown.potential_savings,
      fair_value_mid: analysis.fair_value_mid,
      price_vs_fair_mid: analysis.price_vs_fair_mid,
      mileage: Number(v.mileage),
      days_on_lot: Number(v.days_on_lot || 21),
      addons_fee: Number(v.addons_fee || 0),
      doc_fee: Number(v.doc_fee || 499),
      deal_score: analysis.deal_score,
      verdict: analysis.verdict,
      red_flag_count: analysis.red_flags.length,
      recall_count: recalls,
      five_year_tco: tco.tco.true_total_cost,
      monthly_payment: tco.financing.monthly_payment,
      cost_per_mile: tco.tco.cost_per_mile,
      negotiability_score: negotiability,
      composite_score: composite,
    };
  });

  rows.sort((a, b) => b.composite_score - a.composite_score);
  const bestOverall = rows[0];
  const lowestOtd = rows.reduce((a, b) => (a.estimated_otd <= b.estimated_otd ? a : b));
  const strongestLeverage = rows.reduce((a, b) => (a.negotiability_score >= b.negotiability_score ? a : b));

  return {
    count: rows.length,
    vehicles: rows,
    best_overall: bestOverall,
    lowest_otd: lowestOtd,
    strongest_leverage_anchor: strongestLeverage,
    summary: `Best overall value is the ${bestOverall.label} at ${bestOverall.dealer_name} (Deal Score ${bestOverall.deal_score}/100, est. OTD $${bestOverall.estimated_otd.toLocaleString()}, 5-yr TCO $${bestOverall.five_year_tco.toLocaleString()}). Use the ${lowestOtd.label} ($${lowestOtd.estimated_otd.toLocaleString()} OTD) as an anchor to press ${strongestLeverage.dealer_name} (Negotiability ${strongestLeverage.negotiability_score}/100).`,
  };
}

/**
 * Calendar & Dealership Quota Timing Intelligence:
 * Dealers earn retroactive manufacturer stair-step volume bonuses & desk-manager bonuses
 * at Month-End, Quarter-End (Mar/Jun/Sep/Dec), and Year-End (Dec), while paying floorplan
 * interest on used units sitting 45-60+ days.
 */
export function getDealerTimingIntelligence(nowInput = new Date()) {
  const now = nowInput instanceof Date ? nowInput : new Date(nowInput);
  const year = now.getFullYear();
  const month = now.getMonth(); // 0-indexed (11 = Dec)
  const day = now.getDate();
  const dow = now.getDay(); // 0=Sun, 2=Tue, 3=Wed

  const lastDayOfMonth = new Date(year, month + 1, 0).getDate();
  const daysLeftInMonth = Math.max(0, lastDayOfMonth - day);

  const quarterEndMonth = Math.floor(month / 3) * 3 + 2; // 2, 5, 8, 11
  const quarterEndDate = new Date(year, quarterEndMonth + 1, 0);
  const daysLeftInQuarter = Math.max(0, Math.ceil((quarterEndDate - new Date(year, month, day)) / 86400000));

  const yearEndDate = new Date(year, 11, 31);
  const daysLeftInYear = Math.max(0, Math.ceil((yearEndDate - new Date(year, month, day)) / 86400000));

  const isYearEnd = month === 11 && daysLeftInMonth <= 6;
  const isQuarterEnd = daysLeftInQuarter <= 6;
  const isMonthEnd = daysLeftInMonth <= 5;
  const isSlowWeekday = dow === 2 || dow === 3; // Tue/Wed slowest showroom traffic

  let leverageScore = 62;
  let windowLabel = 'Standard Window · Use Multi-Dealer & Aging-Lot Leverage';
  let extraDiscountPct = 0;
  let closingHook =
    'I am pre-approved and ready to close this week with whichever dealership emails the cleanest itemized Out-The-Door number first.';

  if (isYearEnd) {
    leverageScore = 98;
    windowLabel = 'Peak Leverage: Year-End & Q4 Close Sprint';
    extraDiscountPct = 0.02;
    closingHook =
      'I am ready to sign and fund before your year-end / Q4 cutoff if you can meet my written Out-The-Door number with zero add-ons.';
  } else if (isQuarterEnd) {
    leverageScore = 92;
    windowLabel = 'High Leverage: Quarter-End Quota Push';
    extraDiscountPct = 0.015;
    closingHook =
      'I can sign and close before quarter-end if your desk can sharpen the pencil to my target Out-The-Door figure today.';
  } else if (isMonthEnd) {
    leverageScore = 86;
    windowLabel = 'Strong Leverage: Month-End Close Window';
    extraDiscountPct = 0.01;
    closingHook =
      'I am ready to fund and take delivery before month-end close if you match my clean Out-The-Door offer today.';
  } else if (isSlowWeekday) {
    leverageScore = 72;
    windowLabel = 'Mid-Week Edge · Slow Showroom Traffic';
  }

  return {
    leverage_score: leverageScore,
    window_label: windowLabel,
    days_left_in_month: daysLeftInMonth,
    days_left_in_quarter: daysLeftInQuarter,
    days_left_in_year: daysLeftInYear,
    is_month_end: isMonthEnd,
    is_quarter_end: isQuarterEnd,
    is_year_end: isYearEnd,
    is_slow_weekday: isSlowWeekday,
    extra_discount_pct: extraDiscountPct,
    closing_hook: closingHook,
    pro_tips: [
      isMonthEnd || isQuarterEnd
        ? `You are in a prime closing window (${daysLeftInMonth} day${daysLeftInMonth === 1 ? '' : 's'} left in month, ${daysLeftInQuarter} in quarter) — email 3+ internet sales managers simultaneously with a firm sign-by-cutoff OTD deadline.`
        : `${daysLeftInMonth} days until Month-End and ${daysLeftInQuarter} days until Quarter-End — if you aren't in a rush, send initial OTD anchors now and let dealers chase you in the final 4 days of the month.`,
      'Target used cars sitting 45–60+ days on lot: dealers pay monthly floorplan interest and often send unsold units to wholesale auction at day 60–75.',
      'Always lock the written itemized OTD purchase price by email BEFORE stepping onto the lot, mentioning a trade-in, or discussing financing.',
    ],
  };
}

/** Curated playbook of the 8 classic dealership games and exact buyer counter-scripts. */
export const DEALER_GAMES_PLAYBOOK = [
  {
    id: 'come_in_first',
    title: '"Come in and we’ll work out the numbers"',
    category: 'Pre-Visit',
    dealer_motive: 'Once you sit in the showroom for 3 hours, sunk-cost fatigue makes buyers accept $1,500–$3,000 in extra fees.',
    counter_move: 'Never step on the lot without a signed/emailed itemized OTD buyer’s order (selling price + doc + tax + title + $0 add-ons).',
    buildScript: (targetOtd, label) =>
      `I don't negotiate in the showroom — I only come in to test drive, inspect, and sign once we agree on numbers in writing. Please email a full itemized Out-The-Door buyer's order for the ${label}. If it lands at ${targetOtd} OTD with zero add-ons, I'll come in to close.`,
  },
  {
    id: 'mandatory_addons',
    title: '"Nitrogen / Paint Sealant / LoJack is already installed"',
    category: 'Fee Padding',
    dealer_motive: 'Dealer-installed add-ons cost the store $40–$150 and are marked up to $995–$2,495 of pure gross profit.',
    counter_move: 'Tell them you don’t care if it stays on the car — demand an equal dollar reduction off the vehicle selling price so total OTD hits your number.',
    buildScript: (targetOtd, label) =>
      `I understand those protection packages are already on the ${label}, and I'm not asking you to remove them — I'm simply not paying for them. If your store keeps them as a line item, please reduce the vehicle selling price by the same amount so the total Out-The-Door price is ${targetOtd}.`,
  },
  {
    id: 'monthly_payment',
    title: 'The Four-Square / Monthly Payment Deflection',
    category: 'Pricing Game',
    dealer_motive: 'Stretching a loan from 60 to 72/84 months hides $3,000+ in price inflation behind an attractive monthly payment.',
    counter_move: 'Refuse all monthly-payment discussion until the Out-The-Door purchase price is finalized in writing.',
    buildScript: (targetOtd) =>
      `I'm strictly evaluating the total Out-The-Door cash price — not monthly payments or loan terms. Once we agree in writing on ${targetOtd} total OTD (all taxes and fees included), we can discuss financing.`,
  },
  {
    id: 'dealer_financing_only',
    title: '"Online price requires financing through our dealership"',
    category: 'Finance Trap',
    dealer_motive: 'Dealers mark up your buy-rate APR by 1–2% ("dealer reserve") to collect a $1,000–$2,500 kickback from the lender.',
    counter_move: 'Bring a Credit Union pre-approval. Let them beat your APR — or if a real rebate requires dealer financing, verify $0 prepayment penalty and refinance with your Credit Union in week 2.',
    buildScript: (targetOtd) =>
      `I already hold a Credit Union pre-approval, so I need the itemized OTD price of ${targetOtd} to stand on its own. I'm happy to finance through your desk only if you match or beat my pre-approved APR with zero rate markup and zero prepayment penalty.`,
  },
  {
    id: 'recon_doc_fees',
    title: 'Surprise Reconditioning, Prep, or $995+ Doc Fees',
    category: 'Fee Padding',
    dealer_motive: 'Advertising a low online price then tacking on a $1,495 "reconditioning fee" or $995 doc fee at the desk.',
    counter_move: 'Reconditioning a used car for safe retail sale is the dealer’s cost of goods — never pay it separately. Offset elevated doc fees directly from selling price.',
    buildScript: (targetOtd, label) =>
      `Reconditioning and prep are standard costs of retailing a used vehicle, not buyer add-ons. If your policy requires printing the doc/prep line item on the buyer's order, please discount the ${label}'s selling price dollar-for-dollar so total OTD stays at ${targetOtd}.`,
  },
  {
    id: 'trade_in_shell',
    title: 'Trade-In Shell Game (Big Discount / Lowball Trade)',
    category: 'Pricing Game',
    dealer_motive: 'They give you $1,500 off the new car while quietly undervaluing your trade-in by $3,000.',
    counter_move: 'Keep the transactions 100% separate. Lock your OTD purchase price first, and get instant cash offers from Carvana & CarMax as your floor.',
    buildScript: (targetOtd) =>
      `Let's finalize the clean Out-The-Door purchase price at ${targetOtd} completely independent of any trade-in. Once that's agreed in writing, I'm happy to let you appraise my trade against my existing CarMax/Carvana cash offer.`,
  },
  {
    id: 'fake_urgency',
    title: '"Another buyer is coming in 2 hours / Won’t last"',
    category: 'Pressure Tactic',
    dealer_motive: 'Triggers fear of missing out so you rush past your walk-away ceiling or skip a Pre-Purchase Inspection.',
    counter_move: 'Stay calm and call the bluff — there are always other cars, and serious competing stores want your funded business.',
    buildScript: (targetOtd, label) =>
      `If another buyer pays full asking for the ${label}, congratulations to them — no hard feelings. My budget ceiling is firm at ${targetOtd} OTD, and I have two competing quotes ready. Let me know by end of day if your manager wants to lock this unit in.`,
  },
  {
    id: 'fi_office_ambush',
    title: 'F&I Finance Office Ambush (Extended Warranty / GAP)',
    category: 'F&I Office',
    dealer_motive: 'After 3 hours of waiting, finance managers pitch $3,500 warranties and $1,200 GAP policies where dealers make 50%+ of total deal profit.',
    counter_move: 'Say no to every F&I add-on by default. Credit unions sell GAP for ~$300, and genuine factory extended warranties can be bought online later for ~50% less.',
    buildScript: () =>
      `Thank you — I'm declining all extended warranties, GAP, paint/fabric protection, and tire-and-wheel packages today. Please print the final contract matching our agreed itemized Out-The-Door total with zero F&I add-ons.`,
  },
];

/** 6 essential anti-fraud safeguards for buying safely from private-party sellers (Craigslist / FB Marketplace). */
export const PRIVATE_PARTY_FRAUD_SHIELD = [
  {
    id: 'no_advance_money',
    title: 'Zero Deposits Before Seeing Car & Title',
    risk: 'Deposit / Wire / Shipping Scam',
    rule: 'Never send Zelle, Venmo, CashApp, wire transfers, or gift cards to "hold" a car or pay for shipping — 99% of advance-fee requests are scams.',
  },
  {
    id: 'match_id_to_title',
    title: 'Match Seller’s Photo ID to the Physical Title',
    risk: 'Title-Jumping & Curbstoners',
    rule: 'Inspect the actual paper title in person and verify the seller’s driver’s license matches the printed owner name. Walk away from "open titles," "bill of sale only," or "selling for my cousin."',
  },
  {
    id: 'verify_vin_odometer',
    title: 'Check 17-Digit VIN & Free NICB Theft Check',
    risk: 'Stolen Vehicle / Odometer Rollback',
    rule: 'Match the VIN on the windshield, driver door jamb, and title. Run NHTSA recalls + nicb.org/vincheck (free) and confirm mileage matches service stickers & history report.',
  },
  {
    id: 'safe_meeting_place',
    title: 'Meet at a Police Exchange Zone or Bank',
    risk: 'Robbery / Bait-and-Switch',
    rule: 'Always meet during daylight at a police station safe-exchange parking lot, your mechanic’s shop, or inside your bank/credit union.',
  },
  {
    id: 'safe_lien_payment',
    title: 'Verify Cashier’s Check at the Bank (or Escrow for Liens)',
    risk: 'Unpaid Loan Lien / Counterfeit Check',
    rule: 'Never hand cash to someone who "still owes the bank and will mail the title later." Close together at their lender’s branch or use a verified escrow service like KeySavvy.',
  },
  {
    id: 'mandatory_ppi',
    title: 'Independent Pre-Purchase Inspection (PPI)',
    risk: 'Hidden Frame / Flood / Transmission Damage',
    rule: 'Spend $150–$200 at an independent mechanic YOU choose before paying. Legitimate private owners welcome a PPI; curbstoners and scammers refuse.',
  },
];

export function buildNegotiationPlan({
  vehicle,
  competingVehicles = [],
  taxRate = 0.0825,
  repairCredit = 0,
  customTargetOtd = null,
  customWalkAwayOtd = null,
  aggression = 'balanced',
  style = 'bumble_reverse_bid',
  bidWindowHours = 24,
  now = new Date(),
}) {
  const analysis = analyzeListing({ ...vehicle, tax_rate: taxRate });
  const timing = getDealerTimingIntelligence(now);
  const otd = analysis.otd_breakdown;
  const initialOtd = otd.estimated_otd;

  let baseTarget = otd.target_otd - Number(repairCredit || 0);
  if (aggression === 'aggressive') baseTarget -= Math.round(vehicle.asking_price * 0.03);
  else if (aggression === 'gentle') baseTarget += Math.round(vehicle.asking_price * 0.015);

  // Push target slightly harder during Month-End / Quarter-End / Year-End quota windows
  if (timing.extra_discount_pct > 0) {
    baseTarget -= Math.round(vehicle.asking_price * timing.extra_discount_pct);
  }

  const targetOtd =
    customTargetOtd ||
    Math.max(
      Math.round(initialOtd * 0.83),
      Math.min(Math.round(initialOtd * 0.96), Math.round(baseTarget / 50) * 50)
    );
  const openingOtd =
    Math.round((targetOtd - Math.max(450, Math.round(vehicle.asking_price * 0.025))) / 50) * 50;
  const walkAwayOtd = Math.min(
    initialOtd - 200,
    customWalkAwayOtd ||
      Math.round((targetOtd + Math.max(600, Math.round((initialOtd - targetOtd) * 0.35))) / 50) * 50
  );

  const leveragePoints = [];
  if (style === 'bumble_reverse_bid') {
    leveragePoints.push(
      `Reverse-Bid (${bidWindowHours}h clock) — email-only quotes; lowest clean OTD wins your deposit.`
    );
  }
  if (timing.is_year_end || timing.is_quarter_end || timing.is_month_end) {
    leveragePoints.push(
      `${timing.window_label} (${timing.days_left_in_month}d left in month) — press for extra quota-close discount.`
    );
  }
  if (Number(vehicle.addons_fee || 0) > 0) {
    leveragePoints.push(`Eliminate $${Number(vehicle.addons_fee).toLocaleString()} in optional dealer add-ons.`);
  }
  if (Number(vehicle.doc_fee || 0) > 450) {
    leveragePoints.push(`Offset elevated $${Number(vehicle.doc_fee).toLocaleString()} doc fee out of selling price.`);
  }
  if (Number(vehicle.days_on_lot || 0) >= 30) {
    leveragePoints.push(`Inventory has sat ${vehicle.days_on_lot} days on lot — motivated to clear floorplan.`);
  }
  if (Number(repairCredit || 0) > 0) {
    leveragePoints.push(`Apply $${Number(repairCredit).toLocaleString()} inspection repair credit.`);
  }

  let bestComp = null;
  if (competingVehicles.length) {
    bestComp = competingVehicles.reduce((a, b) =>
      (a.estimated_otd || a.asking_price) <= (b.estimated_otd || b.asking_price) ? a : b
    );
    const compOtd = bestComp.estimated_otd || Math.round(bestComp.asking_price * (1 + taxRate) + 600);
    leveragePoints.push(
      `Competing quote: ${bestComp.year} ${bestComp.make} ${bestComp.model} at ${bestComp.dealer_name || 'competing store'} (~$${compOtd.toLocaleString()} OTD).`
    );
  }
  if (!leveragePoints.length) {
    leveragePoints.push(`Anchor to fair market value ($${analysis.fair_value_low.toLocaleString()}–$${analysis.fair_value_mid.toLocaleString()}) with pre-approved financing.`);
  }

  const addonsMargin = Math.round(Number(vehicle.addons_fee || 0) * 0.9);
  const ageConcession = Math.min(1400, Math.round(Number(vehicle.days_on_lot || 21) * 24));
  const pricePadding = Math.max(400, Math.round(Math.max(0, analysis.price_vs_fair_mid) * 0.72));
  const timingConcession = Math.round(Number(vehicle.asking_price) * timing.extra_discount_pct);
  const baseMargin = Math.round(Number(vehicle.asking_price) * 0.032);
  const dealerReserveOtd = Math.max(
    Math.round(initialOtd * 0.84),
    Math.round((initialOtd - addonsMargin - ageConcession - pricePadding - timingConcession - baseMargin) / 50) * 50
  );

  const label = `${vehicle.year} ${vehicle.make} ${vehicle.model} ${vehicle.trim || ''}`.trim();
  const dealerName = vehicle.dealer_name || 'Sales Team';
  const compCount = Math.max(2, competingVehicles.length + 1);
  const compSentence = bestComp
    ? ` I am cross-shopping a comparable ${bestComp.year} ${bestComp.make} ${bestComp.model} locally and will buy from whichever store emails the cleanest itemized Out-The-Door number first.`
    : '';
  const addonSentence =
    Number(vehicle.addons_fee || 0) > 0
      ? ` Please note I will not pay for the $${Number(vehicle.addons_fee).toLocaleString()} in add-on packages.`
      : '';
  const timingSentence =
    timing.is_year_end || timing.is_quarter_end || timing.is_month_end
      ? ` ${timing.closing_hook}`
      : ' I have pre-approved financing and am ready to close quickly once we agree on a written Out-The-Door (OTD) breakdown.';

  const hours = Math.max(12, Math.min(72, Number(bidWindowHours || 24)));
  const isPrivateSeller = String(vehicle.seller_type || '').toLowerCase() === 'private';
  const openingMessage = isPrivateSeller
    ? `Hi,\n\nI'm a serious local buyer interested in your ${label} (${Number(vehicle.mileage).toLocaleString()} miles, listed at $${Number(vehicle.asking_price).toLocaleString()}). I'm comparing a few local options over the next ${hours} hours and can move quickly with bank-verified funds around $${openingOtd.toLocaleString()} (depending on condition).\n\nQuick questions before we meet:\n• Is the clean title physically in hand in your own name?\n• Are you open to a quick independent mechanic Pre-Purchase Inspection (my cost) and closing safely at my bank/credit union?\n\nPlease reply by email — thanks!`
    : style === 'bumble_reverse_bid'
    ? `Hi ${dealerName},\n\nI'm a pre-approved, ready-to-buy shopper comparing ${compCount} local vehicles this week and inviting you to submit your best bid for my business on your ${label} (${Number(vehicle.mileage).toLocaleString()} miles${vehicle.vin ? ', VIN ' + vehicle.vin : ''}, listed at $${Number(vehicle.asking_price).toLocaleString()}).\n\nHow this works (${hours}-Hour Reverse Bid):\n• Reply to this email within ${hours} hours with your single best itemized Out-The-Door (OTD) quote (selling price + doc fee + tax + title, $0 optional dealer add-ons).\n• Email only, please — no phone calls or "come in to talk numbers." Unresponsive dealers drop off when the ${hours}-hour clock closes.\n• I am targeting ~$${targetOtd.toLocaleString()} OTD (and can sign immediately at $${openingOtd.toLocaleString()} OTD).${addonSentence}\n\n${timing.closing_hook}\n\nWhichever dealership emails the cleanest, lowest itemized OTD quote within ${hours} hours wins my deposit. Looking forward to your best number!`
    : `Hi ${dealerName},\n\nI'm interested in your ${label} (listed at $${Number(vehicle.asking_price).toLocaleString()}, ${Number(vehicle.mileage).toLocaleString()} miles${vehicle.vin ? ', VIN ' + vehicle.vin : ''}).${timingSentence}${compSentence}${addonSentence}\n\nBased on local comparables and fair market value, I can sign at $${openingOtd.toLocaleString()} OTD (all taxes, title, registration, and doc fees included, $0 dealer add-ons). Can you email an itemized OTD buyer's order?`;

  return {
    vehicle_id: vehicle.id,
    vehicle_label: label,
    dealer_name: dealerName,
    dealer_email: vehicle.dealer_email || '',
    dealer_phone: vehicle.dealer_phone || '',
    style,
    bid_window_hours: hours,
    initial_otd: initialOtd,
    opening_otd: openingOtd,
    target_otd: targetOtd,
    walk_away_otd: walkAwayOtd,
    dealer_reserve_otd: dealerReserveOtd,
    leverage_points: leveragePoints,
    timing,
    strategy_summary:
      style === 'bumble_reverse_bid'
        ? `${hours}h Reverse-Bid Invite (email-only). Target $${targetOtd.toLocaleString()} OTD, instant-close anchor $${openingOtd.toLocaleString()} OTD. (${timing.window_label})`
        : `Open at $${openingOtd.toLocaleString()} OTD, target $${targetOtd.toLocaleString()} OTD, walk away above $${walkAwayOtd.toLocaleString()} OTD. (${timing.window_label})`,
    opening_message: openingMessage,
  };
}

/** Draft a 1-tap "Beat the Leader" final-round counter-blast pitting runners-up against the #1 OTD bid. */
export function buildBeatTheLeaderMessage({ dealerName, vehicleLabel, leaderOtd, beatStep = 300 }) {
  const leader = Math.round(Number(leaderOtd || 0));
  const beatTarget = Math.max(1000, Math.round((leader - beatStep) / 50) * 50);
  return {
    beat_target_otd: beatTarget,
    message: `Hi ${dealerName || 'Sales Team'},\n\nQuick update on the ${vehicleLabel}: another local dealership just sent me a written, itemized quote at $${leader.toLocaleString()} OTD (zero dealer add-ons) on a comparable vehicle.\n\nBefore I place my deposit with them, I'm giving you one final 12-hour window to win the deal. If you can email a clean itemized buyer's order at or below $${beatTarget.toLocaleString()} OTD, I'll sign with you instead. Email reply only, please.`,
  };
}

export function evaluateAndDraftCounter({ negotiation, vehicle, dealerMessage, competingQuotes = [], now = new Date() }) {
  const timing = getDealerTimingIntelligence(now);
  const quotedOtd = extractDollarAmount(dealerMessage);
  const currentOtd = quotedOtd || negotiation.current_dealer_otd;
  const targetOtd = negotiation.target_otd;
  const walkAwayOtd = negotiation.walk_away_otd;
  const roundNum = Number(negotiation.rounds_completed || 0) + 1;

  const tacticsDetected = [];
  const counterHooks = [];
  const lower = String(dealerMessage || '').toLowerCase();

  if (/(monthly|per month|\/mo|payment)/.test(lower)) {
    tacticsDetected.push('Monthly-payment deflection (Four-Square trap)');
    counterHooks.push("I'm strictly evaluating total Out-The-Door cash price, not monthly payments.");
  }
  if (/(mandatory|already installed|everyone pays|cannot remove|protection|nitrogen|lojack|etch|sealant)/.test(lower)) {
    tacticsDetected.push('Forced add-on markup (demand dollar-for-dollar price reduction)');
    counterHooks.push("If those pre-installed packages stay on the sheet, please reduce the vehicle selling price by the same amount so my OTD total doesn't move.");
  }
  if (/(come in|stop by|in person|sit down|visit us|when can you come)/.test(lower)) {
    tacticsDetected.push('Showroom wear-down trap (refusing written OTD)');
    counterHooks.push("I only visit the showroom to inspect and sign after we've agreed on an itemized OTD buyer's order by email.");
  }
  if (/(financ(?:e|ing)\s+(?:with|through)\s+us|dealer financing|in-house financ|cash price|if you finance|must finance)/.test(lower)) {
    tacticsDetected.push('Financing-tied price / APR reserve markup trap');
    counterHooks.push('I hold a Credit Union pre-approval and need the OTD price to stand independently (you are welcome to beat my APR with zero markup).');
  }
  if (/(reconditioning|recon fee|prep fee|market adjustment|doc fee of \$?[6-9]\d{2})/.test(lower)) {
    tacticsDetected.push('Junk recon / inflated doc fee padding');
    counterHooks.push('Reconditioning and prep are standard dealer retail costs — please offset any prep/doc fee directly from the selling price.');
  }
  if (/(trade-?in|your trade|bring your car)/.test(lower)) {
    tacticsDetected.push('Trade-in shell game (keep purchase & trade separate)');
    counterHooks.push("Let's lock the purchase OTD price cleanly first, completely separate from any trade-in.");
  }
  if (/(another buyer|appointment today|won't last|hurry|selling fast|end of day)/.test(lower)) {
    tacticsDetected.push('Artificial urgency / scarcity pressure');
  }
  if (/(best i can do|final|rock bottom|losing money|invoice|talk to my manager)/.test(lower)) {
    tacticsDetected.push('Stated floor / manager-desk delay — test with firm OTD deadline');
  }

  const validComps = competingQuotes.filter((c) => c.vehicle_id !== negotiation.vehicle_id);
  const bestCompetitor = validComps.length
    ? validComps.reduce((a, b) => (a.current_dealer_otd <= b.current_dealer_otd ? a : b))
    : null;

  const label = `${vehicle.year} ${vehicle.make} ${vehicle.model}`;
  const closeTimingSuffix =
    timing.is_year_end
      ? ' before your year-end / Q4 cutoff'
      : timing.is_quarter_end
      ? ' before quarter-end close'
      : timing.is_month_end
      ? ' before month-end close'
      : ' today';

  let decision = 'strip_fees_counter';
  let status = 'countered';
  let nextOffer = targetOtd;
  let rationale = '';
  let reply = '';

  if (currentOtd <= targetOtd) {
    decision = 'accept';
    status = 'accepted';
    nextOffer = currentOtd;
    rationale = `Dealer hit $${currentOtd.toLocaleString()} OTD, beating or matching your $${targetOtd.toLocaleString()} target OTD.`;
    reply = `Thank you for working with me. $${currentOtd.toLocaleString()} Out-The-Door meets my numbers. Please email the signed itemized buyer's order showing $${currentOtd.toLocaleString()} total OTD with zero F&I add-ons, and confirm availability for a quick independent pre-purchase inspection.`;
  } else if (roundNum >= 4 && currentOtd > walkAwayOtd) {
    decision = 'walk_away';
    status = 'walked_away';
    nextOffer = walkAwayOtd;
    rationale = `After ${roundNum} rounds, dealer remains at $${currentOtd.toLocaleString()} OTD — $${(currentOtd - walkAwayOtd).toLocaleString()} above your $${walkAwayOtd.toLocaleString()} walk-away ceiling.`;
    reply = `I appreciate your time, but $${currentOtd.toLocaleString()} OTD is above my ceiling for this ${label}. I'm moving forward with a competing offer. If your manager wants to get one more unit on the board${closeTimingSuffix} at $${targetOtd.toLocaleString()} flat OTD, let me know.`;
  } else if (roundNum >= 3 && currentOtd <= walkAwayOtd) {
    if (currentOtd - targetOtd <= 250) {
      decision = 'accept';
      status = 'accepted';
      nextOffer = currentOtd;
      rationale = `Dealer is within $${(currentOtd - targetOtd).toLocaleString()} of target and well under walk-away ceiling.`;
      reply = `We're close enough to get this done. Email over the signed itemized buyer's order at $${currentOtd.toLocaleString()} OTD with $0 surprise add-ons and both keys included, and I'll schedule pickup${closeTimingSuffix}.`;
    } else {
      decision = 'final_offer';
      status = 'countered';
      nextOffer = Math.round((targetOtd + Math.min(currentOtd, walkAwayOtd)) / 2 / 50) * 50;
      rationale = `Dealer is inside walk-away range ($${walkAwayOtd.toLocaleString()}); send a firm split close at $${nextOffer.toLocaleString()} OTD.`;
      reply = `Thanks for sharpening the pencil to $${currentOtd.toLocaleString()} OTD. Meet me at $${nextOffer.toLocaleString()} flat OTD — itemized with zero add-ons — and I'll sign and fund${closeTimingSuffix}. Otherwise I'll move forward with my competing quote.`;
    }
  } else if (bestCompetitor && bestCompetitor.current_dealer_otd < currentOtd) {
    decision = 'leverage_competitor';
    const compOtd = bestCompetitor.current_dealer_otd;
    nextOffer = Math.max(targetOtd, Math.min(compOtd - 350, Math.round((targetOtd + 250) / 50) * 50));
    rationale = `Cross-leveraging ${bestCompetitor.dealer_name}'s competing $${compOtd.toLocaleString()} OTD quote to push ${negotiation.dealer_name} down to $${nextOffer.toLocaleString()} OTD.`;
    const hookText = counterHooks.length ? ` ${counterHooks[0]}` : '';
    reply = `Thanks for the $${currentOtd.toLocaleString()} OTD quote.${hookText} To be transparent, I have a written quote from ${bestCompetitor.dealer_name} at $${compOtd.toLocaleString()} OTD on a comparable vehicle. I prefer your ${label} — if you can beat them at $${nextOffer.toLocaleString()} OTD all-in, you earn a quick close${closeTimingSuffix}.`;
  } else {
    nextOffer = Math.max(
      targetOtd,
      Math.round((targetOtd + Math.max(0, (currentOtd - targetOtd) * 0.25)) / 50) * 50
    );
    rationale = `Countering dealer's $${currentOtd.toLocaleString()} OTD firmly toward $${nextOffer.toLocaleString()} OTD while neutralizing ${tacticsDetected.length || 'fee'} tactics.`;
    const rebuttal = counterHooks.length
      ? ` ${counterHooks.slice(0, 2).join(' ')}`
      : " I'm strictly evaluating total Out-The-Door price with $0 dealer add-ons.";
    reply = `I appreciate the quick response, though $${currentOtd.toLocaleString()} OTD is still above market for this mileage.${rebuttal} Adjust the numbers so total OTD lands at $${nextOffer.toLocaleString()}, and I'm ready to close${closeTimingSuffix}.`;
  }

  return {
    round: roundNum,
    parsed_dealer_otd: currentOtd,
    tactics_detected: tacticsDetected,
    decision,
    status,
    recommended_offer_otd: nextOffer,
    rationale,
    buyer_reply: reply,
  };
}

function simulateDealerResponse(negotiation, vehicle, buyerOfferOtd, roundNum, hadCompetitorLeverage) {
  const current = negotiation.current_dealer_otd;
  const reserve = negotiation.dealer_reserve_otd || Math.round(negotiation.initial_otd * 0.91);
  const label = `${vehicle.year} ${vehicle.make} ${vehicle.model}`;

  if (buyerOfferOtd >= reserve) {
    return [
      buyerOfferOtd,
      `Spoke with my general manager — we want to earn your business today. We can agree to $${buyerOfferOtd.toLocaleString()} OTD all-in on the ${label}. I'll draw up the itemized buyer's order right now.`,
    ];
  }

  const remaining = Math.max(0, current - reserve);
  if (remaining <= 150) {
    return [
      current,
      `I've taken this all the way to the desk and $${current.toLocaleString()} OTD is truly our rock-bottom floor on this ${label}. We have another appointment this weekend and simply can't go lower.`,
    ];
  }

  const ratio = roundNum === 1 ? 0.42 : roundNum >= 3 ? 0.85 : hadCompetitorLeverage ? 0.58 : 0.48;
  const drop = Math.max(150, Math.min(remaining, Math.round((remaining * ratio) / 50) * 50));
  const newOtd = current - drop;

  if (roundNum === 1 && Number(vehicle.addons_fee || 0) > 0) {
    return [
      newOtd,
      `Thanks for reaching out to ${negotiation.dealer_name}. Our protection package is already installed on every car, plus we can get your monthly payment very low. Still, my manager took $${drop.toLocaleString()} off to bring your total to $${newOtd.toLocaleString()} OTD.`,
    ];
  }
  if (hadCompetitorLeverage) {
    return [
      newOtd,
      `I hear you on the competing quote — we don't want to lose a serious local buyer over a few hundred dollars. I pushed my sales manager hard and we stripped half the fees to get you down to $${newOtd.toLocaleString()} OTD. Can you come in today?`,
    ];
  }
  return [
    newOtd,
    `Appreciate the straight numbers. $${buyerOfferOtd.toLocaleString()} OTD is below what we have in the car after reconditioning, but we can meet you partway at $${newOtd.toLocaleString()} OTD including tax, title, and doc fee.`,
  ];
}

export function runAutonomousMultiDealerArena({
  vehicles = [],
  taxRate = 0.0825,
  maxRounds = 4,
  aggression = 'balanced',
  repairCredits = {},
}) {
  if (!vehicles.length) {
    return { error: 'No shortlisted vehicles available to negotiate.', negotiations: [] };
  }

  const vmap = Object.fromEntries(vehicles.map((v) => [v.id, v]));
  const threads = vehicles.map((v) => {
    const others = vehicles.filter((o) => o.id !== v.id);
    const plan = buildNegotiationPlan({
      vehicle: v,
      competingVehicles: others,
      taxRate,
      repairCredit: repairCredits[v.id] || 0,
      aggression,
    });
    return {
      vehicle_id: v.id,
      vehicle_label: plan.vehicle_label,
      dealer_name: plan.dealer_name,
      dealer_email: plan.dealer_email,
      dealer_phone: plan.dealer_phone,
      status: 'active',
      mode: 'autonomous_sim',
      initial_otd: plan.initial_otd,
      current_dealer_otd: plan.initial_otd,
      target_otd: plan.target_otd,
      walk_away_otd: plan.walk_away_otd,
      dealer_reserve_otd: plan.dealer_reserve_otd,
      rounds_completed: 0,
      strategy_summary: plan.strategy_summary,
      leverage_points: plan.leverage_points,
      outreach_log: [],
      messages: [
        {
          round: 1,
          sender: 'agent',
          action: 'opening_anchor',
          offer_otd: plan.opening_otd,
          rationale: `Anchored at $${plan.opening_otd.toLocaleString()} OTD ($${(plan.initial_otd - plan.opening_otd).toLocaleString()} below initial OTD) while stripping add-ons.`,
          content: plan.opening_message,
          timestamp: new Date().toISOString(),
        },
      ],
    };
  });

  for (let r = 1; r <= maxRounds; r++) {
    let anyActive = false;
    for (const t of threads) {
      if (['accepted', 'walked_away'].includes(t.status)) continue;
      anyActive = true;
      const v = vmap[t.vehicle_id];
      const lastMsg = t.messages[t.messages.length - 1];
      const [dealerOtd, dealerText] = simulateDealerResponse(
        t,
        v,
        Number(lastMsg.offer_otd || t.target_otd),
        r,
        lastMsg.action === 'leverage_competitor'
      );
      t.current_dealer_otd = dealerOtd;
      t.messages.push({
        round: r,
        sender: 'dealer',
        action: 'dealer_quote',
        offer_otd: dealerOtd,
        rationale: `Dealer responded with $${dealerOtd.toLocaleString()} OTD.`,
        content: dealerText,
        timestamp: new Date().toISOString(),
      });
    }
    if (!anyActive) break;

    const snapshot = threads.map((x) => ({
      vehicle_id: x.vehicle_id,
      dealer_name: x.dealer_name,
      current_dealer_otd: x.current_dealer_otd,
    }));

    for (const t of threads) {
      if (['accepted', 'walked_away'].includes(t.status)) continue;
      const v = vmap[t.vehicle_id];
      const evalRes = evaluateAndDraftCounter({
        negotiation: t,
        vehicle: v,
        dealerMessage: t.messages[t.messages.length - 1].content,
        competingQuotes: snapshot,
      });
      t.rounds_completed = evalRes.round;
      t.status = evalRes.status;

      if (r === maxRounds && t.status === 'countered') {
        if (t.current_dealer_otd <= t.walk_away_otd) {
          t.status = 'accepted';
          evalRes.decision = 'accept_best_available';
          evalRes.rationale = `Final round: $${t.current_dealer_otd.toLocaleString()} OTD is within your $${t.walk_away_otd.toLocaleString()} walk-away ceiling.`;
        } else {
          t.status = 'walked_away';
          evalRes.decision = 'walk_away';
          evalRes.rationale = `Final round: $${t.current_dealer_otd.toLocaleString()} OTD remains above your $${t.walk_away_otd.toLocaleString()} ceiling.`;
        }
      }

      t.messages.push({
        round: r,
        sender: 'agent',
        action: evalRes.decision,
        offer_otd: evalRes.recommended_offer_otd,
        tactics_detected: evalRes.tactics_detected,
        rationale: evalRes.rationale,
        content: evalRes.buyer_reply,
        timestamp: new Date().toISOString(),
      });
    }
  }

  for (const t of threads) {
    t.savings_achieved = Math.max(0, t.initial_otd - t.current_dealer_otd);
  }

  const accepted = threads.filter((t) => t.status === 'accepted');
  const pool = accepted.length ? accepted : threads;
  const winner = pool.reduce((a, b) => (a.current_dealer_otd <= b.current_dealer_otd ? a : b));

  return {
    winner: {
      vehicle_id: winner.vehicle_id,
      vehicle_label: winner.vehicle_label,
      dealer_name: winner.dealer_name,
      initial_otd: winner.initial_otd,
      final_otd: winner.current_dealer_otd,
      savings: winner.savings_achieved,
      status: winner.status,
    },
    summary: `Autonomous negotiation completed across ${threads.length} dealer(s). Winner: ${winner.dealer_name} (${winner.vehicle_label}) at $${winner.current_dealer_otd.toLocaleString()} OTD — saving $${winner.savings_achieved.toLocaleString()} off the initial $${winner.initial_otd.toLocaleString()} OTD quote.`,
    negotiations: threads,
  };
}
