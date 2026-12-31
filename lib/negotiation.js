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
    dealer_name: 'Capital Toyota Pre-Owned',
    dealer_email: 'internet-sales@capitaltoyota.example.com',
    dealer_phone: '+15125550141',
    location: 'Austin, TX',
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
    dealer_name: 'Hill Country Honda',
    dealer_email: 'sales@hillcountryhonda.example.com',
    dealer_phone: '+15125550188',
    location: 'Round Rock, TX',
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
    dealer_name: 'Southside Mazda Certified',
    dealer_email: 'desk@southsidemazda.example.com',
    dealer_phone: '+15125550192',
    location: 'San Marcos, TX',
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

export function buildNegotiationPlan({
  vehicle,
  competingVehicles = [],
  taxRate = 0.0825,
  repairCredit = 0,
  customTargetOtd = null,
  customWalkAwayOtd = null,
  aggression = 'balanced',
}) {
  const analysis = analyzeListing({ ...vehicle, tax_rate: taxRate });
  const otd = analysis.otd_breakdown;
  const initialOtd = otd.estimated_otd;

  let baseTarget = otd.target_otd - Number(repairCredit || 0);
  if (aggression === 'aggressive') baseTarget -= Math.round(vehicle.asking_price * 0.03);
  else if (aggression === 'gentle') baseTarget += Math.round(vehicle.asking_price * 0.015);

  const targetOtd =
    customTargetOtd ||
    Math.max(
      Math.round(initialOtd * 0.84),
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
  const baseMargin = Math.round(Number(vehicle.asking_price) * 0.032);
  const dealerReserveOtd = Math.max(
    Math.round(initialOtd * 0.85),
    Math.round((initialOtd - addonsMargin - ageConcession - pricePadding - baseMargin) / 50) * 50
  );

  const label = `${vehicle.year} ${vehicle.make} ${vehicle.model} ${vehicle.trim || ''}`.trim();
  const dealerName = vehicle.dealer_name || 'Sales Team';
  const compSentence = bestComp
    ? ` I am cross-shopping a comparable ${bestComp.year} ${bestComp.make} ${bestComp.model} locally and will buy from whichever store sends the cleanest itemized Out-The-Door number first.`
    : '';
  const addonSentence =
    Number(vehicle.addons_fee || 0) > 0
      ? ` Please note I will not pay for the $${Number(vehicle.addons_fee).toLocaleString()} in add-on packages.`
      : '';

  const openingMessage = `Hi ${dealerName},\n\nI'm interested in your ${label} (listed at $${Number(vehicle.asking_price).toLocaleString()}, ${Number(vehicle.mileage).toLocaleString()} miles${vehicle.vin ? ', VIN ' + vehicle.vin : ''}). I have pre-approved financing and am ready to close quickly once we agree on a written Out-The-Door (OTD) breakdown.${compSentence}${addonSentence}\n\nBased on local comparables and fair market value, I can sign today at $${openingOtd.toLocaleString()} OTD (all taxes, title, registration, and doc fees included). Can you email an itemized OTD buyer's order?`;

  return {
    vehicle_id: vehicle.id,
    vehicle_label: label,
    dealer_name: dealerName,
    dealer_email: vehicle.dealer_email || '',
    dealer_phone: vehicle.dealer_phone || '',
    initial_otd: initialOtd,
    opening_otd: openingOtd,
    target_otd: targetOtd,
    walk_away_otd: walkAwayOtd,
    dealer_reserve_otd: dealerReserveOtd,
    leverage_points: leveragePoints,
    strategy_summary: `Open at $${openingOtd.toLocaleString()} OTD, target $${targetOtd.toLocaleString()} OTD, and walk away above $${walkAwayOtd.toLocaleString()} OTD. Never negotiate monthly payments.`,
    opening_message: openingMessage,
  };
}

export function evaluateAndDraftCounter({ negotiation, vehicle, dealerMessage, competingQuotes = [] }) {
  const quotedOtd = extractDollarAmount(dealerMessage);
  const currentOtd = quotedOtd || negotiation.current_dealer_otd;
  const targetOtd = negotiation.target_otd;
  const walkAwayOtd = negotiation.walk_away_otd;
  const roundNum = Number(negotiation.rounds_completed || 0) + 1;

  const tacticsDetected = [];
  const lower = String(dealerMessage || '').toLowerCase();
  if (/(monthly|per month|\/mo|payment)/.test(lower)) {
    tacticsDetected.push('Monthly-payment deflection (refocus on total OTD price)');
  }
  if (/(mandatory|already installed|everyone pays|cannot remove|protection)/.test(lower)) {
    tacticsDetected.push('Forced add-on pushback (demand equivalent discount off selling price)');
  }
  if (/(another buyer|appointment today|won't last|hurry)/.test(lower)) {
    tacticsDetected.push('Artificial urgency / scarcity pressure');
  }
  if (/(best i can do|final|rock bottom|losing money)/.test(lower)) {
    tacticsDetected.push('Stated floor — test with firm OTD close');
  }

  const validComps = competingQuotes.filter((c) => c.vehicle_id !== negotiation.vehicle_id);
  const bestCompetitor = validComps.length
    ? validComps.reduce((a, b) => (a.current_dealer_otd <= b.current_dealer_otd ? a : b))
    : null;

  const label = `${vehicle.year} ${vehicle.make} ${vehicle.model}`;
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
    reply = `Thank you for working with me. $${currentOtd.toLocaleString()} Out-The-Door meets my numbers. Please email the signed itemized buyer's order showing $${currentOtd.toLocaleString()} total OTD with no extra fees, and confirm availability for a quick independent pre-purchase inspection.`;
  } else if (roundNum >= 4 && currentOtd > walkAwayOtd) {
    decision = 'walk_away';
    status = 'walked_away';
    nextOffer = walkAwayOtd;
    rationale = `After ${roundNum} rounds, dealer remains at $${currentOtd.toLocaleString()} OTD — $${(currentOtd - walkAwayOtd).toLocaleString()} above your $${walkAwayOtd.toLocaleString()} walk-away ceiling.`;
    reply = `I appreciate your time, but $${currentOtd.toLocaleString()} OTD is above my ceiling for this ${label}. I'm moving forward with a competing offer. If your manager decides they can do $${targetOtd.toLocaleString()} OTD before month-end, feel free to reach out.`;
  } else if (roundNum >= 3 && currentOtd <= walkAwayOtd) {
    if (currentOtd - targetOtd <= 250) {
      decision = 'accept';
      status = 'accepted';
      nextOffer = currentOtd;
      rationale = `Dealer is within $${(currentOtd - targetOtd).toLocaleString()} of target and well under walk-away ceiling.`;
      reply = `We're close enough to get this done. Send over the itemized buyer's order at $${currentOtd.toLocaleString()} OTD with $0 surprise add-ons and both keys included, and I'll schedule pickup.`;
    } else {
      decision = 'final_offer';
      status = 'countered';
      nextOffer = Math.round((targetOtd + Math.min(currentOtd, walkAwayOtd)) / 2 / 50) * 50;
      rationale = `Dealer is inside walk-away range ($${walkAwayOtd.toLocaleString()}); send a firm split close at $${nextOffer.toLocaleString()} OTD.`;
      reply = `Thanks for sharpening the pencil to $${currentOtd.toLocaleString()} OTD. Meet me at $${nextOffer.toLocaleString()} flat OTD — itemized with zero add-ons — and I'll send my deposit today. Otherwise I'll proceed with my competing quote.`;
    }
  } else if (bestCompetitor && bestCompetitor.current_dealer_otd < currentOtd) {
    decision = 'leverage_competitor';
    const compOtd = bestCompetitor.current_dealer_otd;
    nextOffer = Math.max(targetOtd, Math.min(compOtd - 350, Math.round((targetOtd + 250) / 50) * 50));
    rationale = `Cross-leveraging ${bestCompetitor.dealer_name}'s competing $${compOtd.toLocaleString()} OTD quote to push ${negotiation.dealer_name} down to $${nextOffer.toLocaleString()} OTD.`;
    reply = `Thanks for the $${currentOtd.toLocaleString()} OTD quote. To be transparent, I have a written quote from ${bestCompetitor.dealer_name} at $${compOtd.toLocaleString()} OTD on a comparable vehicle${tacticsDetected.length ? ' and I need all add-ons stripped' : ''}. I prefer your ${label} — if you can beat them at $${nextOffer.toLocaleString()} OTD all-in, you earn my business today.`;
  } else {
    nextOffer = Math.max(
      targetOtd,
      Math.round((targetOtd + Math.max(0, (currentOtd - targetOtd) * 0.25)) / 50) * 50
    );
    rationale = `Countering dealer's $${currentOtd.toLocaleString()} OTD firmly toward $${nextOffer.toLocaleString()} OTD while rejecting fee padding.`;
    const rebuttal = tacticsDetected.length
      ? " I'm strictly evaluating total Out-The-Door price, not monthly payments or pre-installed packages."
      : '';
    reply = `I appreciate the quick response, though $${currentOtd.toLocaleString()} OTD is still above market for this mileage.${rebuttal} If we strip the add-ons and adjust the selling price so total OTD lands at $${nextOffer.toLocaleString()}, I am ready to close immediately.`;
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
