/** Curated used-car reliability catalog and needs-discovery recommender. */

export const VEHICLE_CATALOG = [
  {
    make: 'Toyota',
    model: 'Camry',
    body_style: 'sedan',
    fuel_types: ['gas', 'hybrid'],
    seats: 5,
    reliability_score: 95,
    safety_score: 93,
    mpg_combined: 32,
    hybrid_mpg: 51,
    typical_msrp_new: 28500,
    annual_depreciation: 0.085,
    annual_maintenance: 420,
    annual_insurance: 1480,
    best_years: '2018-2024 (8th gen; verify early 2018 8-speed shift software update)',
    avoid_years: [2007, 2008, 2009],
    known_notes: 'Benchmark midsize longevity; hybrid models routinely exceed 250k miles with minimal brake wear.',
    strengths: ['reliability', 'low_tco', 'fuel_economy', 'resale_value', 'safety'],
  },
  {
    make: 'Toyota',
    model: 'Corolla',
    body_style: 'sedan',
    fuel_types: ['gas', 'hybrid'],
    seats: 5,
    reliability_score: 94,
    safety_score: 91,
    mpg_combined: 35,
    hybrid_mpg: 50,
    typical_msrp_new: 23500,
    annual_depreciation: 0.08,
    annual_maintenance: 380,
    annual_insurance: 1420,
    best_years: '2020-2024 (TNGA platform; Hybrid AWD available from 2023)',
    avoid_years: [2009],
    known_notes: 'Lowest running costs in the compact class; verify CVT fluid service every 60k miles.',
    strengths: ['reliability', 'low_tco', 'fuel_economy', 'city_parking', 'resale_value'],
  },
  {
    make: 'Toyota',
    model: 'RAV4',
    body_style: 'compact_suv',
    fuel_types: ['gas', 'hybrid'],
    seats: 5,
    reliability_score: 92,
    safety_score: 92,
    mpg_combined: 30,
    hybrid_mpg: 40,
    typical_msrp_new: 32500,
    annual_depreciation: 0.075,
    annual_maintenance: 460,
    annual_insurance: 1520,
    best_years: '2021-2024 (2019-2020 had roof-rail leaks & snow-belt HV cable corrosion)',
    avoid_years: [2019],
    known_notes: 'Hybrid eCVT is smoother and more durable than the 8-speed gas automatic. Inspect rear HV cable on snow-belt 2019-2022 hybrids.',
    strengths: ['reliability', 'resale_value', 'cargo', 'fuel_economy', 'awd', 'low_tco'],
  },
  {
    make: 'Toyota',
    model: 'Prius',
    body_style: 'hatchback',
    fuel_types: ['hybrid'],
    seats: 5,
    reliability_score: 95,
    safety_score: 91,
    mpg_combined: 54,
    hybrid_mpg: 54,
    typical_msrp_new: 29500,
    annual_depreciation: 0.08,
    annual_maintenance: 410,
    annual_insurance: 1460,
    best_years: '2017-2024 (4th & 5th gen resolved 2010-2015 EGR/head-gasket issues)',
    avoid_years: [2010, 2011, 2012],
    known_notes: 'Unmatched fuel economy and hatchback practicality; check catalytic converter shield on older gens.',
    strengths: ['fuel_economy', 'reliability', 'low_tco', 'cargo'],
  },
  {
    make: 'Toyota',
    model: 'Highlander',
    body_style: 'midsize_suv',
    fuel_types: ['gas', 'hybrid'],
    seats: 7,
    reliability_score: 91,
    safety_score: 94,
    mpg_combined: 24,
    hybrid_mpg: 35,
    typical_msrp_new: 43000,
    annual_depreciation: 0.085,
    annual_maintenance: 510,
    annual_insurance: 1620,
    best_years: '2020-2024 (Hybrid gets 35 MPG in a 3-row family hauler)',
    avoid_years: [2017],
    known_notes: '2017-2019 V6 8-speed UA80 transmissions had occasional whine bulletins; 2020+ Hybrid is rock solid.',
    strengths: ['family', 'reliability', 'safety', 'resale_value', 'cargo'],
  },
  {
    make: 'Honda',
    model: 'Civic',
    body_style: 'sedan',
    fuel_types: ['gas', 'hybrid'],
    seats: 5,
    reliability_score: 90,
    safety_score: 93,
    mpg_combined: 35,
    hybrid_mpg: 49,
    typical_msrp_new: 26500,
    annual_depreciation: 0.085,
    annual_maintenance: 410,
    annual_insurance: 1560,
    best_years: '2020-2024 (2.0L non-turbo LX/Sport is ultra-durable; verify AC condenser warranty)',
    avoid_years: [2016, 2017],
    known_notes: 'Sharp handling and spacious cabin. Prefer naturally aspirated 2.0L over early 1.5T in cold short-trip climates.',
    strengths: ['reliability', 'fun_to_drive', 'fuel_economy', 'safety', 'resale_value'],
  },
  {
    make: 'Honda',
    model: 'Accord',
    body_style: 'sedan',
    fuel_types: ['gas', 'hybrid'],
    seats: 5,
    reliability_score: 89,
    safety_score: 94,
    mpg_combined: 33,
    hybrid_mpg: 47,
    typical_msrp_new: 30500,
    annual_depreciation: 0.095,
    annual_maintenance: 440,
    annual_insurance: 1550,
    best_years: '2020-2024 (2.0T or Hybrid trims outperform early 2018-2019 1.5T)',
    avoid_years: [2018],
    known_notes: 'Roomiest rear seat in class; prefer Hybrid or 2.0T over early 1.5T.',
    strengths: ['comfort', 'safety', 'fun_to_drive', 'fuel_economy', 'reliability'],
  },
  {
    make: 'Honda',
    model: 'CR-V',
    body_style: 'compact_suv',
    fuel_types: ['gas', 'hybrid'],
    seats: 5,
    reliability_score: 90,
    safety_score: 93,
    mpg_combined: 30,
    hybrid_mpg: 40,
    typical_msrp_new: 33000,
    annual_depreciation: 0.085,
    annual_maintenance: 450,
    annual_insurance: 1490,
    best_years: '2020-2024 (avoid 2017-2018 1.5T cold-weather oil dilution unless verified updated)',
    avoid_years: [2017, 2018],
    known_notes: 'Class-leading cargo packaging and comfort. 2020+ Hybrid trims avoid turbo oil dilution completely.',
    strengths: ['cargo', 'comfort', 'reliability', 'safety', 'family', 'resale_value'],
  },
  {
    make: 'Mazda',
    model: 'CX-5',
    body_style: 'compact_suv',
    fuel_types: ['gas'],
    seats: 5,
    reliability_score: 91,
    safety_score: 95,
    mpg_combined: 27,
    hybrid_mpg: 27,
    typical_msrp_new: 31500,
    annual_depreciation: 0.105,
    annual_maintenance: 460,
    annual_insurance: 1440,
    best_years: '2021-2024 (non-turbo 2.5L + 6-speed auto is trouble-free and great used value)',
    avoid_years: [2016],
    known_notes: 'Often $2,500-$4,000 cheaper used than comparable RAV4/CR-V with upscale interior & traditional 6-speed automatic.',
    strengths: ['value', 'reliability', 'safety', 'fun_to_drive', 'comfort', 'awd'],
  },
  {
    make: 'Mazda',
    model: 'Mazda3',
    body_style: 'hatchback',
    fuel_types: ['gas'],
    seats: 5,
    reliability_score: 90,
    safety_score: 94,
    mpg_combined: 31,
    hybrid_mpg: 31,
    typical_msrp_new: 26500,
    annual_depreciation: 0.11,
    annual_maintenance: 430,
    annual_insurance: 1490,
    best_years: '2020-2024 (available AWD hatchback with near-luxury interior)',
    avoid_years: [2019],
    known_notes: 'Strong used value compared to Civic/Corolla due to steeper initial depreciation; reliable 6-speed auto.',
    strengths: ['value', 'fun_to_drive', 'reliability', 'safety', 'awd'],
  },
  {
    make: 'Subaru',
    model: 'Outback',
    body_style: 'midsize_suv',
    fuel_types: ['gas'],
    seats: 5,
    reliability_score: 85,
    safety_score: 95,
    mpg_combined: 28,
    hybrid_mpg: 28,
    typical_msrp_new: 33500,
    annual_depreciation: 0.095,
    annual_maintenance: 560,
    annual_insurance: 1460,
    best_years: '2021-2024 (verify thermo control valve update & CVT fluid service)',
    avoid_years: [2013, 2015, 2020],
    known_notes: 'Standard AWD and 8.7" ground clearance. Verify matching tire tread depth across all 4 wheels.',
    strengths: ['awd', 'safety', 'cargo', 'comfort'],
  },
  {
    make: 'Subaru',
    model: 'Crosstrek',
    body_style: 'compact_suv',
    fuel_types: ['gas'],
    seats: 5,
    reliability_score: 88,
    safety_score: 94,
    mpg_combined: 30,
    hybrid_mpg: 30,
    typical_msrp_new: 27500,
    annual_depreciation: 0.085,
    annual_maintenance: 520,
    annual_insurance: 1430,
    best_years: '2021-2024 (Sport/Limited 2.5L has noticeably better highway passing power)',
    avoid_years: [2013, 2018],
    known_notes: 'High resale value and snow/trail capability in a city-friendly footprint.',
    strengths: ['awd', 'safety', 'reliability', 'city_parking', 'resale_value'],
  },
  {
    make: 'Lexus',
    model: 'ES 350',
    body_style: 'sedan',
    fuel_types: ['gas', 'hybrid'],
    seats: 5,
    reliability_score: 96,
    safety_score: 94,
    mpg_combined: 26,
    hybrid_mpg: 44,
    typical_msrp_new: 44500,
    annual_depreciation: 0.115,
    annual_maintenance: 540,
    annual_insurance: 1680,
    best_years: '2019-2024 (whisper-quiet cabin, regular 87-octane gas, Toyota mechanicals)',
    avoid_years: [],
    known_notes: 'One of the smartest used luxury buys: steeper early depreciation than Camry with Toyota-level dependability.',
    strengths: ['comfort', 'reliability', 'safety', 'value'],
  },
  {
    make: 'Hyundai',
    model: 'Ioniq 5',
    body_style: 'compact_suv',
    fuel_types: ['ev'],
    seats: 5,
    reliability_score: 83,
    safety_score: 94,
    mpg_combined: 110,
    hybrid_mpg: 110,
    typical_msrp_new: 45000,
    annual_depreciation: 0.16,
    annual_maintenance: 290,
    annual_insurance: 1780,
    best_years: '2023-2024 (confirm ICCU recall update completed)',
    avoid_years: [],
    known_notes: 'Steep early EV depreciation makes 2-3 yr old units a bargain; 800V fast-charges 10-80% in 18 mins.',
    strengths: ['value', 'fuel_economy', 'low_tco', 'cargo', 'safety'],
  },
  {
    make: 'Chevrolet',
    model: 'Bolt EV',
    body_style: 'hatchback',
    fuel_types: ['ev'],
    seats: 5,
    reliability_score: 86,
    safety_score: 88,
    mpg_combined: 120,
    hybrid_mpg: 120,
    typical_msrp_new: 27500,
    annual_depreciation: 0.15,
    annual_maintenance: 250,
    annual_insurance: 1450,
    best_years: '2022-2023 (or 2017-2021 with documented GM battery recall replacement)',
    avoid_years: [],
    known_notes: 'Best budget EV commuter on the used market; slower 55 kW DC fast charging so ideal for home charging.',
    strengths: ['value', 'low_tco', 'fuel_economy', 'city_parking'],
  },
  {
    make: 'Tesla',
    model: 'Model 3',
    body_style: 'sedan',
    fuel_types: ['ev'],
    seats: 5,
    reliability_score: 82,
    safety_score: 96,
    mpg_combined: 130,
    hybrid_mpg: 130,
    typical_msrp_new: 40000,
    annual_depreciation: 0.155,
    annual_maintenance: 310,
    annual_insurance: 2150,
    best_years: '2022-2024 (Ryzen MCU, heat pump, LFP pack on RWD allows daily 100% charging)',
    avoid_years: [2018, 2019],
    known_notes: 'Check insurance quotes before buying—Tesla premiums can offset fuel savings. Inspect control arms & battery SoH.',
    strengths: ['fuel_economy', 'safety', 'fun_to_drive', 'value'],
  },
  {
    make: 'Ford',
    model: 'Maverick',
    body_style: 'truck',
    fuel_types: ['hybrid', 'gas'],
    seats: 5,
    reliability_score: 84,
    safety_score: 87,
    mpg_combined: 26,
    hybrid_mpg: 37,
    typical_msrp_new: 26500,
    annual_depreciation: 0.08,
    annual_maintenance: 470,
    annual_insurance: 1460,
    best_years: '2023-2024 (verify early 2022 wiring harness & software recalls closed)',
    avoid_years: [2022],
    known_notes: 'Unibody compact pickup delivering ~40 MPG city in Hybrid trim with easy city drivability.',
    strengths: ['cargo', 'fuel_economy', 'value', 'city_parking'],
  },
  {
    make: 'Toyota',
    model: 'Tacoma',
    body_style: 'truck',
    fuel_types: ['gas'],
    seats: 5,
    reliability_score: 92,
    safety_score: 87,
    mpg_combined: 20,
    hybrid_mpg: 20,
    typical_msrp_new: 36500,
    annual_depreciation: 0.065,
    annual_maintenance: 490,
    annual_insurance: 1520,
    best_years: '2020-2023 (proven 3.5L V6 + CarPlay + power driver seat)',
    avoid_years: [2016, 2017],
    known_notes: 'Highest resale value in the market; inspect frame rails closely for rust if from northern/coastal states.',
    strengths: ['reliability', 'resale_value', 'awd', 'cargo'],
  },
];

export function lookupCatalogEntry(make = '', model = '') {
  const mk = String(make).trim().toLowerCase();
  const md = String(model).trim().toLowerCase();
  if (!mk || !md) return null;
  return (
    VEHICLE_CATALOG.find(
      (e) =>
        e.make.toLowerCase() === mk &&
        (e.model.toLowerCase() === md ||
          md.startsWith(e.model.toLowerCase()) ||
          e.model.toLowerCase().includes(md))
    ) || null
  );
}

export function recommendVehicles({
  budget_max = 25000,
  body_styles = [],
  fuel_types = [],
  priorities = ['reliability', 'low_tco'],
  annual_miles = 12000,
  min_seats = 5,
  top_n = 5,
} = {}) {
  const bodies = (body_styles || []).map((b) => String(b).toLowerCase()).filter(Boolean);
  const fuels = (fuel_types || []).map((f) => String(f).toLowerCase()).filter(Boolean);
  const prios = (priorities || ['reliability', 'low_tco']).map((p) => String(p).toLowerCase()).filter(Boolean);
  const currentYear = 2026;
  const scored = [];

  for (const car of VEHICLE_CATALOG) {
    if (car.seats < min_seats) continue;
    let targetYear = null;
    let estPrice = null;
    for (let age = 2; age <= 8; age++) {
      const candidateYear = currentYear - age;
      if (car.avoid_years.includes(candidateYear)) continue;
      const price = Math.round(car.typical_msrp_new * (1 - car.annual_depreciation) ** age);
      if (price <= budget_max * 1.04) {
        targetYear = candidateYear;
        estPrice = price;
        break;
      }
    }
    if (!targetYear) continue;

    let score = 50;
    const reasons = [];
    if (bodies.length === 0 || bodies.includes(car.body_style)) score += 14;
    else score -= 18;

    const matchingFuels = car.fuel_types.filter((f) => fuels.length === 0 || fuels.includes(f));
    if (matchingFuels.length > 0) score += 12;
    else score -= 20;

    const hits = prios.filter((p) => car.strengths.includes(p));
    score += hits.length * 6.5;
    score += (car.reliability_score - 80) * 0.7;

    const bestMpg = matchingFuels.includes('hybrid') ? car.hybrid_mpg : car.mpg_combined;
    if (annual_miles >= 14000 && bestMpg >= 40) {
      score += 8;
      reasons.push(`High-mileage advantage (~${bestMpg} MPG/MPGe at ${annual_miles.toLocaleString()} mi/yr)`);
    }
    if (car.reliability_score >= 90) reasons.push(`Top-tier reliability (${car.reliability_score}/100)`);
    if (car.strengths.includes('value')) reasons.push('Strong used-market value per dollar');
    if (hits.length) reasons.push(`Matches priorities: ${hits.join(', ')}`);

    scored.push({
      make: car.make,
      model: car.model,
      recommended_years: `${Math.max(targetYear - 1, 2018)}-${Math.min(targetYear + 1, 2024)}`,
      estimated_used_price: estPrice,
      body_style: car.body_style,
      fuel_options: car.fuel_types,
      mpg_combined: bestMpg,
      reliability_score: car.reliability_score,
      safety_score: car.safety_score,
      est_annual_maintenance: car.annual_maintenance,
      est_annual_insurance: car.annual_insurance,
      best_years_note: car.best_years,
      avoid_years: car.avoid_years,
      expert_note: car.known_notes,
      match_score: Math.min(99, Math.max(35, Math.round(score))),
      why_it_fits: reasons,
    });
  }

  scored.sort((a, b) => b.match_score - a.match_score);
  return {
    budget_max,
    criteria: {
      body_styles: bodies.length ? bodies : ['any'],
      fuel_types: fuels.length ? fuels : ['any'],
      priorities: prios,
      annual_miles,
    },
    recommendations: scored.slice(0, top_n),
  };
}
