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

import { haversineMiles } from '../lib/finder.js';

test('buildMarketplaceLinks uses exact user ZIP without falling back to Texas', () => {
  const links = buildMarketplaceLinks(
    { make: 'Toyota', model: 'RAV4', recommended_years: '2020-2024', target_price_max: 28000 },
    { budgetMax: 28000, maxMileage: 75000, location: 'Atlanta, GA (30306)', zip: '30306', radius: 75 }
  );
  assert.ok(links.every((l) => !l.url.includes('78701')));
  assert.ok(links.some((l) => l.site === 'Cars.com' && l.url.includes('zip=30306')));
  assert.ok(haversineMiles(33.786, -84.3514, 33.9731, -84.486) <= 20);
});
