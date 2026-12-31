/** Powertrain-aware Pre-Purchase Inspection (PPI) checklist generator. */

const BASE_CHECKLIST = [
  { id: 'doc_vin_match', category: 'Paperwork & History', item: 'Confirm VIN on dashboard, driver door jamb, and title all match exactly', severity: 'dealbreaker', repair_credit: 0 },
  { id: 'doc_recalls', category: 'Paperwork & History', item: 'Verify all open NHTSA recalls have documented dealer completion receipts', severity: 'important', repair_credit: 0 },
  { id: 'doc_keys', category: 'Paperwork & History', item: 'Confirm 2 working smart keys / fobs (replacement smart key costs $350-$550)', severity: 'negotiable', repair_credit: 400 },
  { id: 'ext_paint_gaps', category: 'Exterior & Body', item: 'Inspect panel gaps, overspray, and paint shade mismatch in direct sunlight', severity: 'dealbreaker', repair_credit: 1200 },
  { id: 'ext_tires', category: 'Exterior & Body', item: 'Check tread depth (>4/32") and date codes on all 4 tires (matching brand for AWD)', severity: 'negotiable', repair_credit: 850 },
  { id: 'ext_rust', category: 'Exterior & Body', item: 'Inspect undercarriage, rocker panels, brake lines, and subframe for structural rust', severity: 'dealbreaker', repair_credit: 1500 },
  { id: 'ext_glass', category: 'Exterior & Body', item: 'Check windshield for chips/cracks (ADAS recalibration windshields cost $800+)', severity: 'negotiable', repair_credit: 750 },
  { id: 'hood_oil', category: 'Under Hood & Fluids', item: 'Check oil cap and dipstick — no milky sludge (head gasket) or burnt smell', severity: 'dealbreaker', repair_credit: 2500 },
  { id: 'hood_leaks', category: 'Under Hood & Fluids', item: 'Look for fresh oil/coolant drips under engine bay and valve cover gaskets', severity: 'important', repair_credit: 900 },
  { id: 'hood_battery', category: 'Under Hood & Fluids', item: 'Check 12V battery date sticker and terminal corrosion (>4 yrs old = replace soon)', severity: 'negotiable', repair_credit: 250 },
  { id: 'drive_cold_start', category: 'Cold Start & Test Drive', item: 'Insist on a true cold start — listen for timing chain rattle, belt squeal, or blue smoke', severity: 'dealbreaker', repair_credit: 2000 },
  { id: 'drive_trans', category: 'Cold Start & Test Drive', item: 'Test smooth upshifts/downshifts, reverse engagement, and highway merge (no shudder/slip)', severity: 'dealbreaker', repair_credit: 3000 },
  { id: 'drive_brakes', category: 'Cold Start & Test Drive', item: 'Brake firmly from 55 mph — check for steering wheel pulsation (warped rotors) or pulling', severity: 'negotiable', repair_credit: 650 },
  { id: 'drive_obd', category: 'Cold Start & Test Drive', item: "Scan OBD-II port for pending codes AND verify readiness monitors weren't just reset", severity: 'dealbreaker', repair_credit: 1000 },
  { id: 'cab_hvac', category: 'Cabin & Electronics', item: 'Test A/C ice-cold within 60 seconds, heater, seat warmers, and all power windows', severity: 'negotiable', repair_credit: 900 },
  { id: 'cab_flood', category: 'Cabin & Electronics', item: 'Check under spare tire well and seat rails for musty odor, silt, or water lines', severity: 'dealbreaker', repair_credit: 0 },
];

const HYBRID_EV_ITEMS = [
  { id: 'ev_battery_soh', category: 'Hybrid / EV Powertrain', item: 'Request HV battery State-of-Health (SoH) scan (>85% expected) and verify 8yr/100k battery warranty', severity: 'dealbreaker', repair_credit: 2500 },
  { id: 'ev_cooling_cable', category: 'Hybrid / EV Powertrain', item: 'Inspect hybrid battery cooling fan intake filter & rear HV cable connector for corrosion', severity: 'important', repair_credit: 1200 },
];

export function buildInspectionChecklist(make = '', model = '', trim = '', fuel_type = '') {
  const items = BASE_CHECKLIST.map((i) => ({ ...i, checked: false, issue_found: false }));
  const combined = `${make} ${model} ${trim} ${fuel_type}`.toLowerCase();
  if (/(hybrid|prius|\bev\b|bolt|tesla|ioniq|electric|phev)/.test(combined)) {
    items.push(...HYBRID_EV_ITEMS.map((i) => ({ ...i, checked: false, issue_found: false })));
  }
  return items;
}

export function computeInspectionSummary(checklist = []) {
  const total = checklist.length;
  const checked = checklist.filter((i) => i.checked).length;
  const issues = checklist.filter((i) => i.issue_found);
  const dealbreakers = issues.filter((i) => i.severity === 'dealbreaker');
  const repairCredit = issues.reduce((sum, i) => sum + Number(i.repair_credit || 0), 0);
  return {
    total_items: total,
    checked_items: checked,
    completion_pct: Math.round((checked / Math.max(1, total)) * 100),
    issues_found: issues.length,
    dealbreakers_found: dealbreakers.length,
    estimated_repair_credit: repairCredit,
    recommendation: dealbreakers.length
      ? 'WALK AWAY or require independent mechanic clearance'
      : repairCredit > 0
      ? `Ask for a $${repairCredit.toLocaleString()} OTD credit to cover inspection findings`
      : 'Clean so far — continue checklist before signing',
  };
}
