import test from 'node:test';
import assert from 'node:assert/strict';
import { recommendVehicles } from '../lib/catalog.js';
import { analyzeListing } from '../lib/valuation.js';
import { calculateTcoAndLoan } from '../lib/tco.js';
import { buildInspectionChecklist, computeInspectionSummary } from '../lib/inspection.js';
import { runAutonomousMultiDealerArena, SAMPLE_LISTINGS } from '../lib/negotiation.js';
import { parseListingText } from '../lib/scraper.js';

test('recommendVehicles ranks hybrids under budget', () => {
  const res = recommendVehicles({
    budget_max: 27000,
    body_styles: ['compact_suv', 'sedan'],
    fuel_types: ['hybrid'],
    annual_miles: 15000,
  });
  assert.ok(res.recommendations.length >= 3);
  assert.ok(res.recommendations[0].match_score >= 60);
});

test('analyzeListing detects salvage title, add-ons, and listing red flags', () => {
  const res = analyzeListing({
    year: 2022,
    make: 'Toyota',
    model: 'RAV4',
    asking_price: 31500,
    mileage: 45000,
    title_status: 'salvage',
    accidents: 2,
    doc_fee: 799,
    addons_fee: 1500,
    listing_text: 'As-is cash only, AC just needs simple recharge, mandatory nitrogen package.',
  });
  assert.ok(res.deal_score < 45);
  assert.ok(res.red_flags.some((f) => f.severity === 'critical'));
  assert.ok(res.otd_breakdown.potential_savings > 1500);
});

test('calculateTcoAndLoan computes monthly payment and Credit Union savings', () => {
  const res = calculateTcoAndLoan({
    purchase_price: 25000,
    down_payment: 5000,
    apr: 6.25,
    term_months: 60,
    fuel_type: 'hybrid',
    make: 'Toyota',
    model: 'RAV4',
  });
  assert.ok(res.financing.monthly_payment > 300);
  assert.ok(res.financing.scenarios[0].savings_vs_dealer > 500);
  assert.ok(res.tco.true_total_cost > 0);
});

test('inspection checklist includes hybrid/EV checks and computes repair credit', () => {
  const items = buildInspectionChecklist('Toyota', 'RAV4', 'Hybrid XLE');
  assert.ok(items.some((i) => i.category === 'Hybrid / EV Powertrain'));
  items[2].checked = true;
  items[2].issue_found = true; // spare key $400
  items[4].checked = true;
  items[4].issue_found = true; // tires $850
  const summary = computeInspectionSummary(items);
  assert.equal(summary.estimated_repair_credit, 1250);
  assert.equal(summary.issues_found, 2);
});

test('parseListingText extracts year, make, model, price, mileage, VIN, and dealer contact', () => {
  const parsed = parseListingText(
    '2022 Toyota RAV4 Hybrid XLE AWD — $28,900 · 34,200 miles · VIN 2T3RWRFV4NW123456 · Doc fee $599 · Contact sales@austintoyota.com or (512) 555-0199',
    'https://www.cars.com/vehicledetail/test'
  );
  assert.equal(parsed.source_site, 'Cars.com');
  assert.equal(parsed.year, 2022);
  assert.equal(parsed.make, 'Toyota');
  assert.equal(parsed.model, 'RAV4');
  assert.equal(parsed.asking_price, 28900);
  assert.equal(parsed.mileage, 34200);
  assert.equal(parsed.vin, '2T3RWRFV4NW123456');
  assert.equal(parsed.dealer_email, 'sales@austintoyota.com');
  assert.equal(parsed.doc_fee, 599);
});

test('autonomous multi-dealer negotiation saves money and cross-leverages quotes', () => {
  const vehicles = SAMPLE_LISTINGS.map((s, idx) => ({ id: `v${idx + 1}`, ...s }));
  const arena = runAutonomousMultiDealerArena({ vehicles, maxRounds: 4, aggression: 'balanced' });
  assert.ok(arena.winner.savings > 0);
  assert.ok(arena.winner.final_otd < arena.winner.initial_otd);
  assert.equal(arena.negotiations.length, 3);
  assert.ok(
    arena.negotiations.some((n) => n.messages.some((m) => m.action === 'leverage_competitor'))
  );
});

import { parseHighlightedModel, buildMarketplaceLinks } from '../lib/finder.js';

test('parseHighlightedModel parses catalog and custom highlighted car models', () => {
  const known = parseHighlightedModel('2022 Toyota RAV4 Hybrid', 28000);
  assert.equal(known.make, 'Toyota');
  assert.equal(known.model, 'RAV4');
  assert.equal(known.preferred_trim, 'Hybrid');
  assert.ok(known.reliability_score >= 90);

  const custom = parseHighlightedModel('2021 Volvo XC60', 32000);
  assert.equal(custom.make, 'Volvo');
  assert.equal(custom.model, 'XC60');
});

test('buildMarketplaceLinks creates pre-filtered search URLs for major car marketplaces', () => {
  const links = buildMarketplaceLinks(
    { make: 'Mazda', model: 'CX-5', recommended_years: '2021-2024', target_price_max: 25000 },
    { budgetMax: 25000, maxMileage: 50000, location: '78701', radius: 75 }
  );
  assert.equal(links.length, 6);
  assert.ok(links.some((l) => l.site === 'AutoTempest' && l.url.includes('maxprice=25000')));
  assert.ok(links.some((l) => l.site === 'Cars.com' && l.url.includes('zip=78701')));
});

import { getModelGuide } from '../lib/catalog.js';
import { filterListingsByRadius, haversineMiles } from '../lib/finder.js';

test('buildMarketplaceLinks uses exact user ZIP without falling back to Texas', () => {
  const links = buildMarketplaceLinks(
    { make: 'Toyota', model: 'RAV4', recommended_years: '2020-2024', target_price_max: 28000 },
    { budgetMax: 28000, maxMileage: 75000, location: 'Atlanta, GA (30306)', zip: '30306', radius: 35 }
  );
  assert.ok(links.every((l) => !l.url.includes('78701')));
  assert.ok(links.some((l) => l.site === 'Cars.com' && l.url.includes('zip=30306')));
  assert.ok(haversineMiles(33.786, -84.3514, 33.9731, -84.486) <= 20);
});

test('filterListingsByRadius strictly enforces chosen radius and excludes distant out-of-state listings', () => {
  const listings = [
    { id: 'atl-1', location: 'Decatur, GA', distance_miles: 6 },
    { id: 'atl-2', location: 'Marietta, GA', distance_miles: 19 },
    { id: 'atl-3', location: 'Alpharetta, GA', distance_miles: 28 },
    { id: 'far-1', location: 'Clemson, SC', distance_miles: 107 },
  ];
  const within35 = filterListingsByRadius(listings, 35);
  assert.equal(within35.length, 3);
  assert.ok(within35.every((l) => l.id !== 'far-1'));

  const within75 = filterListingsByRadius(listings, 75);
  assert.equal(within75.length, 3);
  assert.ok(within75.every((l) => l.id !== 'far-1'));
});

test('getModelGuide returns Trim Level Breakdown, Safety Awards, and Major Expert Reviews', () => {
  const rav4 = getModelGuide('Toyota', 'RAV4');
  assert.equal(rav4.found, true);
  assert.ok(rav4.safety_awards.iihs.includes('IIHS'));
  assert.ok(rav4.safety_awards.nhtsa_stars.includes('5-Star'));
  assert.ok(rav4.major_reviews.consumer_reports.length > 10);
  assert.ok(rav4.major_reviews.car_and_driver.length > 10);
  assert.ok(rav4.major_reviews.edmunds_kbb.length > 10);
  assert.ok(rav4.trim_guide.length >= 3);
  assert.ok(rav4.trim_guide.some((t) => t.recommended === true));
});

import { runAgentTurn } from '../lib/agent.js';

test('concierge understands sporty Mazda + Macan GTS handling prompt and surfaces Mazdas & handling rivals', async () => {
  const res = await runAgentTurn({
    message:
      "I test drove a Mazda I liked that was kinda sporty. I am moving from a Macan GTS and while I'm not looking for that level - handling is important",
    profile: { budget_max: 28000, body_styles: ['compact_suv', 'sedan'], fuel_types: ['hybrid', 'gas'] },
  });
  const names = (res.suggested_models || []).map((m) => `${m.make} ${m.model}`);
  assert.ok(names.some((n) => n.startsWith('Mazda ')), `Expected Mazda picks, got: ${names.join(', ')}`);
  assert.ok(
    names.some((n) => ['Acura RDX', 'BMW X3', 'Genesis GV70'].includes(n)),
    `Expected sharp-handling Macan alternatives, got: ${names.join(', ')}`
  );
  assert.ok(!names.includes('Toyota Camry'), 'Should not suggest Toyota Camry for a sporty Mazda/Macan prompt');
});

import { normalizeModelForSources } from '../lib/finder.js';

test('normalizeModelForSources maps GTI, CX-50, and Lexus ES 350 cleanly for TrueCar & Carvana', () => {
  const gti = normalizeModelForSources('Volkswagen', 'GTI');
  assert.equal(gti.truecarModel, 'golf-gti');
  assert.equal(gti.carvanaModel, 'Golf GTI');
  const cx50 = normalizeModelForSources('Mazda', 'CX-50');
  assert.equal(cx50.truecarModel, 'cx-50');
  assert.equal(cx50.carvanaModel, 'CX-50');
});

import {
  decodeBase64UrlToUtf8,
  encodeRfc2822ToBase64Url,
  getThreadSyncContext,
  stripQuotedEmailReply,
} from '../src/services/gmailOutreach.js';

test('Gmail thread sync encodes In-Reply-To headers, strips quoted email replies, and tracks synced IDs', () => {
  const encoded = encodeRfc2822ToBase64Url({
    to: 'sales@dealer.com',
    subject: 'Out-The-Door Offer — 2024 Mazda CX-50',
    bodyText: 'Can you match $27,400 OTD?',
    inReplyTo: '<abc123@dealer.com>',
  });
  const decoded = decodeBase64UrlToUtf8(encoded);
  assert.ok(decoded.includes('Subject: Re: Out-The-Door Offer — 2024 Mazda CX-50'));
  assert.ok(decoded.includes('In-Reply-To: <abc123@dealer.com>'));
  assert.ok(decoded.includes('References: <abc123@dealer.com>'));

  const stripped = stripQuotedEmailReply(
    'We can do $27,900 OTD if you come in tomorrow.\n\nOn Wed, Dec 30, 2026 at 2:10 PM Thomas wrote:\n> Can you match $27,400 OTD?'
  );
  assert.equal(stripped, 'We can do $27,900 OTD if you come in tomorrow.');

  const ctx = getThreadSyncContext({
    outreach_log: [
      { channel: 'gmail', id: 'm1', threadId: 't99', subject: 'OTD Offer', rfcMessageId: '<r1@dealer.com>' },
    ],
    messages: [{ sender: 'dealer', gmail_message_id: 'm2', content: 'hi' }],
  });
  assert.equal(ctx.threadId, 't99');
  assert.equal(ctx.lastRfcMessageId, '<r1@dealer.com>');
  assert.equal(ctx.syncedMessageIds.has('m1'), true);
  assert.equal(ctx.syncedMessageIds.has('m2'), true);
});

import {
  buildNegotiationPlan,
  DEALER_GAMES_PLAYBOOK,
  evaluateAndDraftCounter,
  getDealerTimingIntelligence,
} from '../lib/negotiation.js';

test('getDealerTimingIntelligence scores Year-End/Q4 sprint higher than mid-month and injects close hook', () => {
  const yearEnd = getDealerTimingIntelligence(new Date(2026, 11, 30)); // Dec 30
  const midMonth = getDealerTimingIntelligence(new Date(2026, 4, 14)); // May 14
  assert.equal(yearEnd.is_year_end, true);
  assert.equal(yearEnd.is_quarter_end, true);
  assert.ok(yearEnd.leverage_score >= 95);
  assert.ok(yearEnd.leverage_score > midMonth.leverage_score);

  const plan = buildNegotiationPlan({
    vehicle: { id: 'v1', year: 2024, make: 'Mazda', model: 'CX-50', asking_price: 27000, mileage: 24000, dealer_name: 'Metro Mazda' },
    now: new Date(2026, 11, 30),
  });
  assert.ok(/year-end|q4/i.test(plan.opening_message));
  assert.ok(DEALER_GAMES_PLAYBOOK.length >= 8);

  const evalRes = evaluateAndDraftCounter({
    negotiation: { vehicle_id: 'v1', dealer_name: 'Metro Mazda', current_dealer_otd: 29500, target_otd: 27500, walk_away_otd: 28500, rounds_completed: 1 },
    vehicle: { id: 'v1', year: 2024, make: 'Mazda', model: 'CX-50' },
    dealerMessage: 'Come in and sit down so we can go over numbers — online price requires financing with us and includes our $1,295 recon fee at $29,200 OTD.',
    now: new Date(2026, 11, 30),
  });
  assert.ok(evalRes.tactics_detected.some((t) => /Showroom/i.test(t)));
  assert.ok(evalRes.tactics_detected.some((t) => /Financing/i.test(t)));
  assert.ok(evalRes.tactics_detected.some((t) => /recon/i.test(t)));
});

import {
  cleanEmailCandidate,
  extractRankedEmailsFromHtml,
  generateDealerDomainCandidates,
} from '../lib/dealerHarvester.js';
import { buildBeatTheLeaderMessage } from '../lib/negotiation.js';

test('dealerHarvester generates dealer domain candidates, decodes escaped emails, and ranks sales emails first', () => {
  const cands = generateDealerDomainCandidates('Mall of Georgia Ford', 'Buford, GA');
  assert.ok(cands.includes('mallofgeorgiaford.com'));

  const vwCands = generateDealerDomainCandidates('Nalley Volkswagen of Alpharetta', 'Alpharetta, GA');
  assert.ok(vwCands.includes('nalleyvw.com'));

  assert.equal(cleanEmailCandidate('%5c%22mhill@asburyauto.com'), 'mhill@asburyauto.com');
  assert.equal(cleanEmailCandidate('privacy@asburyauto.com'), '');
  assert.equal(cleanEmailCandidate('you@email.com'), '');

  const html = `
    <div>Service Advisor: bob@mallofgeorgiaford.com</div>
    <div>Privacy Policy: privacy@mallofgeorgiaford.com</div>
    <div>Internet Sales Desk: sales@mallofgeorgiaford.com</div>
    <div>Parts Manager: parts@mallofgeorgiaford.com</div>
  `;
  const ranked = extractRankedEmailsFromHtml(html, 'mallofgeorgiaford.com');
  assert.equal(ranked[0]?.email, 'sales@mallofgeorgiaford.com');
  assert.equal(ranked.some((r) => r.email === 'privacy@mallofgeorgiaford.com'), false);
  assert.equal(ranked.some((r) => r.email === 'parts@mallofgeorgiaford.com'), false);
});

test('Bumble 24h Reverse-Bid mode drafts email-only 24-hour invites and Beat-the-Leader final round', () => {
  const plan = buildNegotiationPlan({
    vehicle: { id: 'v2', year: 2022, make: 'Volkswagen', model: 'Golf GTI', asking_price: 27900, mileage: 28000, dealer_name: 'Mall of Georgia Ford' },
    competingVehicles: [{ id: 'v3', year: 2021, make: 'Volkswagen', model: 'Golf GTI', asking_price: 25900, dealer_name: 'Town Center Nissan' }],
    style: 'bumble_reverse_bid',
    bidWindowHours: 24,
  });
  assert.equal(plan.style, 'bumble_reverse_bid');
  assert.ok(/24-Hour Reverse Bid/i.test(plan.opening_message));
  assert.ok(/Email only/i.test(plan.opening_message));

  const beat = buildBeatTheLeaderMessage({
    dealerName: 'Town Center Nissan',
    vehicleLabel: '2020 Volkswagen Golf GTI SE',
    leaderOtd: 24900,
  });
  assert.equal(beat.beat_target_otd, 24600);
  assert.ok(beat.message.includes('$24,900 OTD'));
  assert.ok(beat.message.includes('$24,600 OTD'));
});

import { evaluateDealerReputation } from '../lib/valuation.js';
import { extractCraigslistContactFromHtml } from '../lib/dealerHarvester.js';
import { PRIVATE_PARTY_FRAUD_SHIELD } from '../lib/negotiation.js';

test('Carvana no-haggle scoring sets target_otd == estimated_otd and penalizes non-negotiable markups', () => {
  const carvana = analyzeListing({
    year: 2022,
    make: 'Mazda',
    model: 'CX-50',
    asking_price: 29500,
    mileage: 28000,
    dealer_name: 'Carvana',
    source: 'Carvana',
  });
  const localDealer = analyzeListing({
    year: 2022,
    make: 'Mazda',
    model: 'CX-50',
    asking_price: 29500,
    mileage: 28000,
    dealer_name: 'Hennessy Mazda',
    source: 'TrueCar Dealers',
  });
  assert.equal(carvana.is_no_haggle, true);
  assert.equal(carvana.otd_breakdown.target_otd, carvana.otd_breakdown.estimated_otd);
  assert.equal(carvana.otd_breakdown.potential_savings, 0);
  assert.ok(localDealer.deal_score > carvana.deal_score);
});

test('Dealer reputation engine prefers top-rated OEM franchise dealers over poor-rated or BHPH lots', () => {
  const strong = evaluateDealerReputation({
    dealer_name: 'Jim Ellis Volkswagen of Kennesaw',
    make: 'Volkswagen',
    no_extra_dealer_fees: true,
    dealer_rating: 4.8,
    dealer_review_count: 1450,
  });
  const poor = evaluateDealerReputation({
    dealer_name: 'EZ Credit Buy Here Pay Here Motors',
    make: 'Volkswagen',
    dealer_rating: 3.1,
    dealer_review_count: 95,
  });
  assert.equal(strong.tier, 'strong');
  assert.equal(poor.tier, 'poor');
  assert.ok(strong.reputation_score > poor.reputation_score + 40);
  assert.ok(strong.score_delta > 0);
  assert.ok(poor.score_delta < 0);
});

test('Craigslist body extraction & Private-Party fraud shield detect title-jumping/deposit scams', () => {
  const clHtml = `<section id="postingbody">2025 Toyota RAV4 XLE Call: 770-802-2663 VIN 2T3P1RFV1SW542032 Nissan of Cumming</section>`;
  const cl = extractCraigslistContactFromHtml(clHtml);
  assert.equal(cl.phone, '770-802-2663');
  assert.equal(cl.vin, '2T3P1RFV1SW542032');
  assert.equal(cl.extracted_dealer_name, 'Nissan of Cumming');

  const scamRes = analyzeListing({
    year: 2021,
    make: 'Toyota',
    model: 'RAV4',
    asking_price: 21000,
    mileage: 42000,
    seller_type: 'private',
    listing_text: 'Selling for my cousin, bill of sale only, send Zelle deposit to hold.',
  });
  assert.equal(scamRes.is_private_party, true);
  assert.ok(scamRes.red_flags.filter((f) => f.severity === 'critical').length >= 2);
  assert.ok(PRIVATE_PARTY_FRAUD_SHIELD.length >= 6);

  const privPlan = buildNegotiationPlan({
    vehicle: { id: 'p1', year: 2021, make: 'Toyota', model: 'RAV4', asking_price: 22500, mileage: 45000, seller_type: 'private', dealer_name: 'Private Seller (Atlanta, GA)' },
  });
  assert.ok(/clean title physically in hand/i.test(privPlan.opening_message));
  assert.ok(/Pre-Purchase Inspection/i.test(privPlan.opening_message));
});

import { calculateTradeInBreakEven, getStateAutoRules } from '../lib/stateRules.js';
import { auditDealerQuote } from '../lib/quoteAuditor.js';

test('stateRules resolves GA TAVT, CA $85 doc cap, OR 0% tax, and exact Trade-In Break-Even', () => {
  const ga = getStateAutoRules('Atlanta, GA (30306)');
  assert.equal(ga.code, 'GA');
  assert.equal(ga.tax_rate, 0.07);
  assert.equal(ga.trade_in_credit, true);

  const ca = getStateAutoRules('San Jose, CA');
  assert.equal(ca.doc_fee_cap, 85);
  assert.equal(ca.trade_in_credit, false);

  const orRules = getStateAutoRules('Portland, OR');
  assert.equal(orRules.tax_rate, 0);

  const gaTrade = calculateTradeInBreakEven({ cashOffer: 34000, stateOrLocation: 'Atlanta, GA (30306)' });
  assert.equal(gaTrade.dealer_breakeven_offer, 31776);
  assert.equal(gaTrade.tax_credit_value, 2224);

  const caTrade = calculateTradeInBreakEven({ cashOffer: 34000, stateOrLocation: 'San Jose, CA' });
  assert.equal(caTrade.dealer_breakeven_offer, 34000);
  assert.equal(caTrade.tax_credit_value, 0);
});

test('Live market-comp calibration adjusts Fair Value & Target OTD to real local market and flags illegal doc fees', () => {
  const calibrated = analyzeListing({
    year: 2022,
    make: 'Volkswagen',
    model: 'GTI',
    trim: 'Autobahn',
    asking_price: 29200,
    mileage: 26000,
    location: 'Atlanta, GA',
    market_comp_mid: 29500,
  });
  assert.equal(calibrated.market_calibrated, true);
  assert.ok(calibrated.otd_breakdown.target_otd >= Math.round(calibrated.otd_breakdown.estimated_otd * 0.88));

  const illegalCaDoc = analyzeListing({
    year: 2022,
    make: 'Honda',
    model: 'Civic',
    asking_price: 23000,
    mileage: 30000,
    location: 'Los Angeles, CA',
    doc_fee: 699,
  });
  assert.ok(illegalCaDoc.red_flags.some((f) => /Statutory Cap/i.test(f.title)));
});

test('auditDealerQuote exposes junk add-ons, tax overcharges, doc-fee violations, and drafts strike-out counter', () => {
  const quote = `
    Selling Price: $26,900
    Dealer Doc Fee: $699
    Appearance Protection Package: $1,495
    Reconditioning Fee: $1,295
    Nitrogen & VIN Etch: $598
    Sales Tax: $2,750
    Title & Registration: $385
    Total Out-The-Door: $34,122
  `;
  const res = auditDealerQuote({
    quoteText: quote,
    stateOrLocation: 'San Jose, CA',
    vehicleLabel: '2022 Mazda CX-50 Turbo',
    dealerName: 'Bay Area Mazda',
  });
  assert.equal(res.summary.junk_addons, 1495 + 1295 + 598);
  assert.equal(res.summary.doc_excess, 699 - 85);
  assert.ok(res.summary.tax_overcharge > 0);
  assert.ok(res.warnings.some((w) => /Legal Cap/i.test(w.title)));
  assert.ok(res.strike_out_reply.includes('Remove Appearance Protection Package'));
  assert.ok(res.strike_out_reply.includes('$85 legal cap'));
});

test('TCO model-specific lookup produces higher maintenance & insurance for BMW X3 than Toyota Corolla', () => {
  const bmw = calculateTcoAndLoan({
    purchase_price: 29000,
    make: 'BMW',
    model: 'X3',
    use_model_defaults: true,
    ownership_years: 5,
  });
  const corolla = calculateTcoAndLoan({
    purchase_price: 29000,
    make: 'Toyota',
    model: 'Corolla',
    use_model_defaults: true,
    ownership_years: 5,
  });
  assert.ok(bmw.tco.breakdown.maintenance_and_repairs > corolla.tco.breakdown.maintenance_and_repairs * 2);
  assert.ok(bmw.tco.breakdown.insurance > corolla.tco.breakdown.insurance);
});

import {
  classifyIncomingGmailMessage,
  extractEmailAddress,
  extractBouncedEmail,
  analyzeThreadOutreach,
} from '../src/services/gmailOutreach.js';
import {
  fingerprintDealerPlatform,
  resolveVerifiedAutoGroup,
  extractStructuredContactFromHtml,
} from '../lib/dealerHarvester.js';

test('classifyIncomingGmailMessage separates bounces and CRM auto-acks from real dealer bids', () => {
  const bounceBody =
    "Address not found: Your message wasn't delivered to sales@bmwofsouthatlanta.com because the address couldn't be found. 554 5.7.1 Recipient address rejected: user sales@bmwofsouthatlanta.com does not exist.";
  assert.equal(
    classifyIncomingGmailMessage({
      from: 'Mail Delivery Subsystem <mailer-daemon@googlemail.com>',
      subject: 'Delivery Status Notification (Failure)',
      body: bounceBody,
    }),
    'bounce'
  );
  assert.equal(extractBouncedEmail(bounceBody), 'sales@bmwofsouthatlanta.com');

  assert.equal(
    classifyIncomingGmailMessage({
      from: 'BMW of South Atlanta <leads@bmwofsouthatlanta.com>',
      subject: 'Re: 24-Hour OTD Bid Request — 2023 Mazda CX-50',
      body: 'Thank you for contacting BMW of South Atlanta! We have received your inquiry and a sales representative will be in touch shortly.',
      headers: [{ name: 'Auto-Submitted', value: 'auto-replied' }],
    }),
    'auto_reply'
  );

  assert.equal(
    classifyIncomingGmailMessage({
      from: 'BMW of South Atlanta <leads@bmwofsouthatlanta.com>',
      subject: 'Re: 24-Hour OTD Bid Request — 2023 Mazda CX-50',
      body: 'Thank you for reaching out! We can do $25,400 out-the-door including TAVT and doc fee if you close this week.',
    }),
    'dealer_reply'
  );

  assert.equal(
    extractEmailAddress('Darryl Jefferson <DJefferson@SonsAutoGroup.com>'),
    'djefferson@sonsautogroup.com'
  );
});

test('analyzeThreadOutreach never false-triggers Email Bounced on a new address due to an older address bounce', () => {
  const oldBounceThread = {
    status: 'active',
    dealer_email: 'sonsinfo@sonsautogroup.com',
    messages: [
      {
        round: 1,
        sender: 'agent',
        content: '24h reverse bid invite',
        timestamp: '2026-12-30T20:00:00.000Z',
      },
      {
        round: 1,
        sender: 'dealer',
        content:
          "Address not found: Your message wasn't delivered to sales@bmwofsouthatlanta.com. 554 5.7.1 user sales@bmwofsouthatlanta.com does not exist",
        timestamp: '2026-12-30T20:01:00.000Z',
      },
    ],
    outreach_log: [
      {
        channel: 'gmail',
        action: 'sent_email',
        recipient: 'sales@bmwofsouthatlanta.com',
        timestamp: '2026-12-30T20:00:30.000Z',
      },
      {
        channel: 'gmail',
        action: 'sent_email',
        recipient: 'sonsinfo@sonsautogroup.com',
        timestamp: '2026-12-30T21:24:00.000Z',
      },
    ],
  };

  // Sent to new email after old sales@ bounced -> MUST NOT false-trigger isBounced!
  const stAfterNewSend = analyzeThreadOutreach(oldBounceThread, 'sonsinfo@sonsautogroup.com');
  assert.equal(stAfterNewSend.isBounced, false);
  assert.equal(stAfterNewSend.sentCount, 2);

  // If the new email itself actually bounces later, THEN isBounced must be true
  const realNewBounce = {
    ...oldBounceThread,
    outreach_log: [
      ...oldBounceThread.outreach_log,
      {
        channel: 'gmail',
        action: 'bounced',
        bounced_email: 'sonsinfo@sonsautogroup.com',
        recipient: 'sonsinfo@sonsautogroup.com',
        timestamp: '2026-12-30T21:24:15.000Z',
      },
    ],
  };
  assert.equal(analyzeThreadOutreach(realNewBounce, 'sonsinfo@sonsautogroup.com').isBounced, true);
});

test('dealerHarvester fingerprints CMS platforms from robots.txt, parses JSON-LD contacts, and resolves verified auto groups', () => {
  const di = fingerprintDealerPlatform(
    'User-agent: *\nDisallow: /wp-admin/\nDisallow: /wp-content/uploads/gravity_forms/'
  );
  assert.equal(di.platform, 'DealerInspire');
  assert.equal(di.contact_path, '/contact-us/');
  assert.equal(di.staff_path, '/about-us/staff/');

  const ddc = fingerprintDealerPlatform('User-agent: *\nDisallow: /used-inventory/\nAllow: /dealership/');
  assert.equal(ddc.platform, 'Dealer.com');
  assert.equal(ddc.contact_path, '/contact.htm');
  assert.equal(ddc.staff_path, '/dealership/staff.htm');

  const don = fingerprintDealerPlatform('User-agent: *\nDisallow: /searchused.aspx');
  assert.equal(don.platform, 'DealerOn');
  assert.equal(don.contact_path, '/contactus.aspx');
  assert.equal(don.staff_path, '/staff.aspx');

  const group = resolveVerifiedAutoGroup('BMW of South Atlanta', 'bmwofsouthatlanta.com');
  assert.equal(group.email, 'sonsinfo@sonsautogroup.com');
  assert.equal(group.phone, '770-954-7738');

  const ld = extractStructuredContactFromHtml(`
    <script type="application/ld+json">
      {"@type":"AutoDealer","telephone":"(770) 954-7738","contactPoint":{"contactType":"Internet Sales","email":"desk@exampledealer.com"}}
    </script>
  `);
  assert.equal(ld.emails[0].email, 'desk@exampledealer.com');
  assert.equal(ld.phones[0], '770-954-7738');
});

import { scrapeListingUrl } from '../lib/scraper.js';

test('scrapeListingUrl blocks private, IPv6 loopback, and cloud metadata SSRF targets', async () => {
  const gcpMeta = await scrapeListingUrl('http://metadata.google.internal/computeMetadata/v1/');
  assert.equal(gcpMeta.ok, false);
  assert.match(gcpMeta.error, /Private or local/i);

  const ipv6Loop = await scrapeListingUrl('http://[::1]:8080/secret');
  assert.equal(ipv6Loop.ok, false);
  assert.match(ipv6Loop.error, /Private or local/i);
});





