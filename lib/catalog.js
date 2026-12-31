/** Curated used-car reliability catalog with Trim Guides, Safety Awards, and Major Expert Reviews. */

export const VEHICLE_CATALOG = [
  {
    make: 'Toyota',
    model: 'Camry',
    body_style: 'sedan',
    fuel_types: ['gas', 'hybrid'],
    seats: 5,
    reliability_score: 95,
    safety_score: 94,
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
    safety_awards: {
      iihs: 'IIHS Top Safety Pick+ (2020–2024)',
      nhtsa_stars: '5-Star Overall NHTSA Rating',
      standard_safety: 'Toyota Safety Sense 2.5+ (AEB, Adaptive Cruise, Lane Tracing); Blind-Spot Monitor standard on XLE/XSE.',
    },
    major_reviews: {
      consumer_reports: 'CR Recommended — consistently among the highest predicted reliability and owner satisfaction scores in class.',
      car_and_driver: 'Car and Driver 8.5/10 — praised for effortless highway poise, spacious cabin, and 50+ MPG hybrid efficiency.',
      edmunds_kbb: 'KBB Best Resale Value Award — low 5-year depreciation and predictable maintenance costs.',
      best_trim_pick: 'SE or XLE Hybrid — best balance of Blind-Spot Monitoring, comfort, and 46–52 MPG.',
    },
    trim_guide: [
      { name: 'LE', tier: 'Base', recommended: false, features: 'Cloth seats, 7" screen, 17" alloys, standard TSS safety suite.', verdict: 'Good commuter value, though Blind-Spot Monitoring was optional on older years.' },
      { name: 'SE', tier: 'Mid · Sport', recommended: true, features: 'SofTex-trimmed seats, sport-tuned suspension, 18" wheels, leather steering wheel.', verdict: 'Sweet spot for budget + durability; very easy to resell.' },
      { name: 'XLE / XSE', tier: 'Upper · Sweet Spot', recommended: true, features: 'Full leather, heated seats, Blind-Spot Monitor, larger 9" screen, dual-zone climate.', verdict: 'Best all-around used buy — feels near-Lexus without luxury repair bills.' },
      { name: 'TRD / V6', tier: 'Top', recommended: false, features: '301-hp 3.5L V6, stiffer suspension, sport exhaust.', verdict: 'Fun and durable V6, but pricier fuel/insurance and rare on used lots.' },
    ],
  },
  {
    make: 'Toyota',
    model: 'Corolla',
    body_style: 'sedan',
    fuel_types: ['gas', 'hybrid'],
    seats: 5,
    reliability_score: 94,
    safety_score: 92,
    mpg_combined: 35,
    hybrid_mpg: 50,
    typical_msrp_new: 23500,
    annual_depreciation: 0.08,
    annual_maintenance: 380,
    annual_insurance: 1420,
    best_years: '2020-2024 (TNGA platform; Hybrid AWD added in 2023)',
    avoid_years: [2009],
    known_notes: 'Lowest running costs in the compact class; verify CVT fluid service every 60k miles.',
    strengths: ['reliability', 'low_tco', 'fuel_economy', 'city_parking', 'resale_value'],
    safety_awards: {
      iihs: 'IIHS Top Safety Pick (2020–2024)',
      nhtsa_stars: '5-Star Overall NHTSA Rating',
      standard_safety: 'Toyota Safety Sense 2.0/3.0 standard across all trims; Blind-Spot Monitor optional on LE, standard on XLE/XSE.',
    },
    major_reviews: {
      consumer_reports: 'CR Recommended — top-tier reliability and ~50 MPG in Hybrid trim.',
      car_and_driver: 'Car and Driver 8/10 — refined ride and unbeatable dependability, though tighter rear legroom than Civic.',
      edmunds_kbb: 'KBB 5-Year Cost to Own Winner in the compact car segment.',
      best_trim_pick: 'SE (2.0L engine) or Hybrid LE/SE — avoid older 1.8L base L trims if highway power matters.',
    },
    trim_guide: [
      { name: 'L / LE', tier: 'Base', recommended: false, features: '1.8L (2020-2022) or 2.0L (2023+), cloth seats, 8" touchscreen, CarPlay.', verdict: 'Ultra-cheap to run; 2023+ LE upgraded to the stronger 2.0L engine.' },
      { name: 'Hybrid LE / SE', tier: 'Sweet Spot', recommended: true, features: '50 MPG Prius-derived hybrid powertrain, eCVT, optional AWD (2023+).', verdict: 'Best commuter value on the used market.' },
      { name: 'SE / XSE', tier: 'Mid-Upper', recommended: true, features: '169-hp 2.0L engine, sharper styling, Blind-Spot Monitor on XSE, heated SofTex seats.', verdict: 'Noticeably quicker and better equipped than older 1.8L LE models.' },
    ],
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
    best_years: '2021-2024 (2019-2020 had early roof-rail leaks & snow-belt HV cable corrosion)',
    avoid_years: [2019],
    known_notes: 'Hybrid eCVT is smoother and quieter than the 8-speed gas automatic. Inspect rear HV cable on snow-belt 2019-2022 hybrids.',
    strengths: ['reliability', 'resale_value', 'cargo', 'fuel_economy', 'awd', 'low_tco'],
    safety_awards: {
      iihs: 'IIHS Top Safety Pick (2021–2024)',
      nhtsa_stars: '5-Star Overall NHTSA Rating',
      standard_safety: 'Toyota Safety Sense 2.0/2.5 standard; Blind-Spot Monitoring & Rear Cross-Traffic Alert standard from XLE upward.',
    },
    major_reviews: {
      consumer_reports: 'CR Recommended — RAV4 Hybrid scores significantly higher in road-test refinement & reliability than gas models.',
      car_and_driver: 'Car and Driver 8/10 — praised for rugged utility, 40 MPG hybrid range, and high resale value.',
      edmunds_kbb: 'KBB Best Resale Value (Compact SUV) — holds value better than almost any crossover.',
      best_trim_pick: 'XLE or XLE Premium Hybrid — skips the bare-bones LE and adds Blind-Spot Monitoring + push-button start.',
    },
    trim_guide: [
      { name: 'LE', tier: 'Base', recommended: false, features: 'Cloth seats, steel wheels (gas), keyed ignition, no Blind-Spot Monitor standard on early years.', verdict: 'Basic rental-spec feel — spend $1,200 more for an XLE.' },
      { name: 'XLE', tier: 'Mid · Sweet Spot', recommended: true, features: 'Blind-Spot Monitor, push-button start, dual-zone climate, alloy wheels, power driver seat.', verdict: 'Best value used RAV4 trim — has every essential safety & daily-driver feature.' },
      { name: 'XLE Premium / XSE Hybrid', tier: 'Upper · Sweet Spot', recommended: true, features: 'SofTex faux-leather, power liftgate, sunroof, 18-19" wheels (XSE adds sport suspension).', verdict: 'Most desirable used trims with strongest resale.' },
      { name: 'Adventure / TRD / Limited', tier: 'Top', recommended: false, features: 'Torque-vectoring AWD (Adventure/TRD), ventilated seats & JBL audio (Limited).', verdict: 'Great if priced fairly, though often carry a steep used premium.' },
    ],
  },
  {
    make: 'Toyota',
    model: 'Prius',
    body_style: 'hatchback',
    fuel_types: ['hybrid'],
    seats: 5,
    reliability_score: 95,
    safety_score: 92,
    mpg_combined: 54,
    hybrid_mpg: 54,
    typical_msrp_new: 29500,
    annual_depreciation: 0.08,
    annual_maintenance: 410,
    annual_insurance: 1460,
    best_years: '2017-2024 (4th & 5th gen resolved 2010-2015 EGR/head-gasket issues)',
    avoid_years: [2010, 2011, 2012],
    known_notes: 'Unmatched fuel economy and hatchback practicality; verify catalytic converter shield on older gens.',
    strengths: ['fuel_economy', 'reliability', 'low_tco', 'cargo'],
    safety_awards: {
      iihs: 'IIHS Top Safety Pick+ (2023–2024) / Top Safety Pick (2019–2022)',
      nhtsa_stars: '5-Star Overall NHTSA Rating',
      standard_safety: 'Toyota Safety Sense 2.0/3.0 standard across all trims with pedestrian detection and adaptive cruise.',
    },
    major_reviews: {
      consumer_reports: 'CR Top Pick — #1 in fuel efficiency and consistently top-3 in overall brand reliability.',
      car_and_driver: 'Car and Driver 9/10 (2023+ 5th Gen) — transformed into a sleek, quick 194-hp hatchback.',
      edmunds_kbb: 'MotorTrend Car of the Year (2024) & KBB Lowest 5-Year Fuel Cost.',
      best_trim_pick: 'XLE (2020-2024) — adds heated SofTex seats, Blind-Spot Monitoring, and wireless CarPlay on 2023+.',
    },
    trim_guide: [
      { name: 'L Eco / LE', tier: 'Base', recommended: true, features: 'Highest MPG (up to 57 MPG), 17" wheels, cloth seats, full TSS safety suite.', verdict: 'Best pure fuel-economy choice, especially 2023+ LE.' },
      { name: 'XLE', tier: 'Mid · Sweet Spot', recommended: true, features: 'SofTex heated seats, Blind-Spot Monitoring, parking sensors, alloy wheels.', verdict: 'Best everyday comfort + safety tech upgrade.' },
      { name: 'Limited', tier: 'Top', recommended: false, features: 'Ventilated seats, JBL audio, glass roof, larger 12.3" screen (2023+).', verdict: 'Upscale feel, though priced close to used Lexus ES/UX hybrids.' },
    ],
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
    known_notes: '2017-2019 V6 8-speed transmissions had occasional whine bulletins; 2020+ Hybrid is rock solid.',
    strengths: ['family', 'reliability', 'safety', 'resale_value', 'cargo'],
    safety_awards: {
      iihs: 'IIHS Top Safety Pick+ (2021–2023) / Top Safety Pick (2024)',
      nhtsa_stars: '5-Star Overall NHTSA Rating',
      standard_safety: 'Toyota Safety Sense 2.5+ with Blind-Spot Monitoring standard on LE and above.',
    },
    major_reviews: {
      consumer_reports: 'CR Top Pick (Midsize 3-Row SUV) — Hybrid earns top marks for quietness, reliability & 35 MPG.',
      car_and_driver: 'Car and Driver 8/10 — smooth family cruiser, though 3rd row is best suited for kids.',
      edmunds_kbb: 'KBB Best Family Car & Top Resale Value in 3-row midsize SUVs.',
      best_trim_pick: 'XLE (Gas or Hybrid) — adds SofTex seats, sunroof, power liftgate, and wireless charging.',
    },
    trim_guide: [
      { name: 'L / LE', tier: 'Base', recommended: false, features: 'Cloth seats, 8-passenger bench, power liftgate on LE, Blind-Spot Monitor on LE.', verdict: 'Solid value on LE, skip bare L.' },
      { name: 'XLE', tier: 'Mid · Sweet Spot', recommended: true, features: 'SofTex seats, heated front seats, sunroof, 2nd-row captain chairs option, roof rails.', verdict: 'Most popular and best-value family trim.' },
      { name: 'Limited / Platinum', tier: 'Top', recommended: false, features: 'Genuine leather, ventilated seats, JBL audio, 360 camera & HUD on Platinum.', verdict: 'Luxurious road-tripper if budget allows.' },
    ],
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
    best_years: '2020-2024 (2.0L non-turbo LX/Sport is ultra-durable; check AC condenser warranty on 2016-2021)',
    avoid_years: [2016, 2017],
    known_notes: 'Sharp handling and spacious cabin. Prefer naturally aspirated 2.0L over early 1.5T in cold short-trip climates.',
    strengths: ['reliability', 'fun_to_drive', 'fuel_economy', 'safety', 'resale_value'],
    safety_awards: {
      iihs: 'IIHS Top Safety Pick+ (2022–2023) / Top Safety Pick (2024)',
      nhtsa_stars: '5-Star Overall NHTSA Rating',
      standard_safety: 'Honda Sensing standard (AEB, Adaptive Cruise, Lane Keep); Blind-Spot Monitor standard on EX & Touring.',
    },
    major_reviews: {
      consumer_reports: 'CR Recommended — agile handling, roomy cabin, and high fuel economy.',
      car_and_driver: 'Car and Driver 10Best Winner (multiple years) — 10/10 benchmark compact car.',
      edmunds_kbb: 'Edmunds Top Rated Compact Car & North American Car of the Year (2022).',
      best_trim_pick: 'Sport (for simple 2.0L longevity) or EX (for Blind-Spot Monitoring, heated seats & sunroof).',
    },
    trim_guide: [
      { name: 'LX', tier: 'Base', recommended: false, features: '2.0L 158-hp engine, cloth, Honda Sensing, 7" display.', verdict: 'Ultra-reliable engine, minimal creature comforts.' },
      { name: 'Sport', tier: 'Mid · Value', recommended: true, features: '2.0L engine, 18" black alloys, leather-wrapped wheel, remote start.', verdict: 'Best choice if you prioritize long-term non-turbo simplicity.' },
      { name: 'EX / EX-L', tier: 'Upper · Sweet Spot', recommended: true, features: '180-hp 1.5T, Blind-Spot Monitor, heated seats, sunroof, dual-zone climate.', verdict: 'Best daily-driver feature set; confirm clean oil-change history.' },
      { name: 'Touring / Sport Touring', tier: 'Top', recommended: false, features: 'Leather, Bose 12-speaker audio, 9" wireless CarPlay screen, digital cluster.', verdict: 'Near-Acura cabin feel.' },
    ],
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
    safety_awards: {
      iihs: 'IIHS Top Safety Pick+ (2021–2024)',
      nhtsa_stars: '5-Star Overall NHTSA Rating',
      standard_safety: 'Honda Sensing suite standard; Blind-Spot Monitoring standard on EX, Sport Hybrid, EX-L & Touring.',
    },
    major_reviews: {
      consumer_reports: 'CR Recommended — Hybrid stands out for quiet refinement and ~45–48 MPG.',
      car_and_driver: 'Car and Driver 10Best Perennial Winner (38+ times) — 10/10 midsize benchmark.',
      edmunds_kbb: 'KBB Best Buy Winner (Midsize Car) — unmatched back-seat space & trunk volume.',
      best_trim_pick: 'EX-L Hybrid (or 2021-2022 Sport 2.0T) — avoids 1.5T concerns and adds leather + parking sensors.',
    },
    trim_guide: [
      { name: 'LX / Sport 1.5T', tier: 'Base-Mid', recommended: false, features: '1.5L turbo, cloth seats, 8" or 7" screen.', verdict: 'Fine on 2021+, but Hybrid is smoother and more durable.' },
      { name: 'Sport Hybrid / EX-L Hybrid', tier: 'Upper · Sweet Spot', recommended: true, features: '204-hp two-motor hybrid (no traditional CVT belt), 44–48 MPG, 12.3" screen on 2023+.', verdict: 'Best Accord to buy used — smooth, quick, and ultra-efficient.' },
      { name: 'Touring Hybrid / 2.0T', tier: 'Top', recommended: false, features: 'Bose audio, HUD, ventilated seats, Google Built-In (2023+).', verdict: 'Flagship value if priced within $2k of EX-L.' },
    ],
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
    safety_awards: {
      iihs: 'IIHS Top Safety Pick (2020–2024; TSP+ 2023)',
      nhtsa_stars: '5-Star Overall NHTSA Rating',
      standard_safety: 'Honda Sensing standard (2020+); Blind-Spot Monitoring standard on EX, EX-L, and all Hybrid trims.',
    },
    major_reviews: {
      consumer_reports: 'CR Top Pick — praised for wide-opening rear doors, comfortable ride, and huge 76 cu-ft cargo bay.',
      car_and_driver: 'Car and Driver 10Best Trucks & SUVs Winner (2023–2024) — 10/10 class leader.',
      edmunds_kbb: 'KBB Best Buy Award Winner (Compact SUV) — top family practicality and strong resale.',
      best_trim_pick: 'EX-L or Sport Hybrid — gets Blind-Spot Monitoring, heated seats, and avoids base LX compromises.',
    },
    trim_guide: [
      { name: 'LX', tier: 'Base', recommended: false, features: 'Cloth, basic audio, no Blind-Spot Monitor or heated seats.', verdict: 'Too stripped down — step up to EX or Sport Hybrid.' },
      { name: 'EX / Sport Hybrid', tier: 'Mid · Sweet Spot', recommended: true, features: 'Blind-Spot Monitor, heated seats, sunroof, dual-zone climate, power driver seat.', verdict: 'Best value trim; Sport Hybrid delivers ~40 MPG city with zero turbo complexity.' },
      { name: 'EX-L / Sport-L Hybrid', tier: 'Upper · Sweet Spot', recommended: true, features: 'Leather seats, power tailgate, 9" wireless CarPlay (2023+), memory driver seat.', verdict: 'Ideal family daily driver with high resale.' },
      { name: 'Touring / Sport Touring Hybrid', tier: 'Top', recommended: false, features: 'AWD standard, Bose audio, hands-free tailgate, heated steering wheel.', verdict: 'Quiet, plush top trim.' },
    ],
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
    strengths: ['value', 'reliability', 'safety', 'fun_to_drive', 'handling', 'sporty', 'premium_feel', 'comfort', 'awd'],
    safety_awards: {
      iihs: 'IIHS Top Safety Pick+ (2020–2023) / Top Safety Pick (2024)',
      nhtsa_stars: '5-Star Overall NHTSA Rating',
      standard_safety: 'Standard AWD (2022+), Blind-Spot Monitoring, Rear Cross-Traffic Alert, and AEB on EVERY trim.',
    },
    major_reviews: {
      consumer_reports: 'CR Recommended — consistently top-3 in reliability with quiet, near-luxury cabin materials.',
      car_and_driver: 'Car and Driver Editors’ Choice (9/10) — best steering and driving feel in the compact SUV segment.',
      edmunds_kbb: 'Edmunds Top Rated SUV finalist — standout used-market value compared to pricier RAV4/CR-V.',
      best_trim_pick: '2.5 S Preferred / Carbon Edition for value, or 2.5 Turbo for 256-hp punch & sharper chassis feel.',
    },
    trim_guide: [
      { name: '2.5 S / Select', tier: 'Base-Mid', recommended: false, features: 'Standard AWD (2022+), Blind-Spot Monitor, 10.25" screen (2021+); Select adds leatherette & heated seats.', verdict: 'Select is solid value, though lacks sunroof & power liftgate.' },
      { name: '2.5 S Preferred / Carbon Edition', tier: 'Mid-Upper · Sweet Spot', recommended: true, features: 'Real leather, power moonroof, power liftgate, memory seat, proven non-turbo 2.5L + 6-speed auto.', verdict: 'Absolute sweet spot for luxury feel + maximum reliability.' },
      { name: '2.5 S Premium / Premium Plus', tier: 'Upper', recommended: true, features: 'Bose 10-speaker audio, ventilated seats, HUD, adaptive headlights (Premium Plus).', verdict: 'Feels like an Audi Q5 at half the maintenance cost.' },
      { name: '2.5 Turbo / Signature', tier: 'Top · Enthusiast Pick', recommended: true, features: '256-hp / 320 lb-ft turbo engine, stiffer chassis tuning, Nappa leather, 360 camera.', verdict: 'Best CX-5 for Macan/BMW cross-shoppers who want real passing torque + crisp steering.' },
    ],
  },
  {
    make: 'Mazda',
    model: 'CX-30',
    body_style: 'compact_suv',
    fuel_types: ['gas'],
    seats: 5,
    reliability_score: 90,
    safety_score: 95,
    mpg_combined: 29,
    hybrid_mpg: 29,
    typical_msrp_new: 28500,
    annual_depreciation: 0.11,
    annual_maintenance: 440,
    annual_insurance: 1430,
    best_years: '2021-2024 (2.5 Turbo AWD brings 250 hp & hot-hatch agility in a compact crossover)',
    avoid_years: [2020],
    known_notes: 'Lower, lighter, and noticeably more athletic through corners than most compact crossovers; rear legroom is cozy.',
    strengths: ['fun_to_drive', 'handling', 'sporty', 'value', 'reliability', 'safety', 'awd', 'premium_feel', 'city_parking'],
    safety_awards: {
      iihs: 'IIHS Top Safety Pick+ (2021–2024)',
      nhtsa_stars: '5-Star Overall NHTSA Rating',
      standard_safety: 'Standard AWD (2022+), AEB, Adaptive Cruise, and Lane Keep; Blind-Spot Monitor standard on Select Sport and above.',
    },
    major_reviews: {
      consumer_reports: 'CR Recommended — praised for nimble handling, upscale interior fit-and-finish, and strong reliability.',
      car_and_driver: 'Car and Driver 10/10 Editors’ Choice — rated the most fun-to-drive subcompact SUV on the market.',
      edmunds_kbb: 'Edmunds Top Rated Subcompact SUV — feels like a raised hot hatch with near-luxury cabin materials.',
      best_trim_pick: '2.5 S Preferred (value) or 2.5 Turbo Premium (250 hp / 320 lb-ft for true sporty response).',
    },
    trim_guide: [
      { name: '2.5 S / Select Sport', tier: 'Base-Mid', recommended: false, features: '191-hp 2.5L, AWD, leatherette & Blind-Spot Monitor on Select.', verdict: 'Good daily value, though non-turbo feels mild compared to a Macan.' },
      { name: '2.5 S Preferred / Carbon', tier: 'Mid-Upper · Sweet Spot', recommended: true, features: 'Heated seats, sunroof, memory driver seat, red leather on Carbon Edition.', verdict: 'Sharp handling and low running costs.' },
      { name: '2.5 Turbo / Turbo Premium', tier: 'Upper · Enthusiast Pick', recommended: true, features: '250-hp / 320 lb-ft turbo AWD, 0-60 in ~5.8s, paddle shifters, Bose audio, HUD.', verdict: 'The secret Macan-on-a-budget sleeper — quick, taut, and reliable.' },
    ],
  },
  {
    make: 'Mazda',
    model: 'CX-50',
    body_style: 'compact_suv',
    fuel_types: ['gas', 'hybrid'],
    seats: 5,
    reliability_score: 88,
    safety_score: 94,
    mpg_combined: 27,
    hybrid_mpg: 38,
    typical_msrp_new: 34500,
    annual_depreciation: 0.105,
    annual_maintenance: 470,
    annual_insurance: 1490,
    best_years: '2023-2025 (2024+ softened overly firm early dampers while keeping heavy, communicative steering)',
    avoid_years: [],
    known_notes: 'Wider track and lower roofline than CX-5 with heavier, Porsche-like steering weight and 3,500-lb towing in Turbo trims.',
    strengths: ['fun_to_drive', 'handling', 'sporty', 'awd', 'safety', 'premium_feel', 'cargo'],
    safety_awards: {
      iihs: 'IIHS Top Safety Pick+ (2023–2024)',
      nhtsa_stars: '5-Star Overall NHTSA Rating',
      standard_safety: 'Standard AWD, Blind-Spot Monitoring, Rear Cross-Traffic Alert, and full i-Activsense across every trim.',
    },
    major_reviews: {
      consumer_reports: 'CR Recommended — lauded for sharp cornering composure, wide cargo floor, and upscale interior design.',
      car_and_driver: 'Car and Driver 9/10 Editors’ Choice — praised specifically for crisp, weighty steering rare in any SUV.',
      edmunds_kbb: 'KBB Expert Pick — combines athletic on-road handling with a longer, more practical cargo bay than CX-5.',
      best_trim_pick: '2.5 S Preferred / Premium Plus for simplicity, or 2.5 Turbo Meridian/Premium for 256-hp punch.',
    },
    trim_guide: [
      { name: '2.5 S Select / Preferred', tier: 'Base-Mid', recommended: true, features: 'Standard AWD, wireless CarPlay, power liftgate & heated seats on Preferred.', verdict: 'Great chassis and steering weight, though 187-hp base engine is modest.' },
      { name: '2.5 Turbo / Turbo Premium', tier: 'Upper · Sweet Spot', recommended: true, features: '256-hp / 320 lb-ft turbo, paddle shifters, panoramic roof, Bose audio, 3,500-lb tow rating.', verdict: 'Closest mainstream Mazda SUV to German sport-crossover feel.' },
      { name: '2.5 Turbo Premium Plus', tier: 'Top', recommended: false, features: 'Ventilated seats, 360 camera, traffic jam assist, terracotta leather.', verdict: 'Loaded near-luxury spec.' },
    ],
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
    best_years: '2020-2024 (available AWD hatchback with near-luxury interior & 250-hp Turbo option)',
    avoid_years: [2019],
    known_notes: 'Strong used value compared to Civic/Corolla due to steeper initial depreciation; reliable 6-speed auto and crisp steering.',
    strengths: ['value', 'fun_to_drive', 'handling', 'sporty', 'premium_feel', 'reliability', 'safety', 'awd'],
    safety_awards: {
      iihs: 'IIHS Top Safety Pick+ (2020–2024)',
      nhtsa_stars: '5-Star Overall NHTSA Rating',
      standard_safety: 'i-Activsense suite standard; Blind-Spot Monitoring standard on Select and above.',
    },
    major_reviews: {
      consumer_reports: 'CR Recommended — refined interior and strong predicted reliability.',
      car_and_driver: 'Car and Driver Editors’ Choice (9.5/10) — upscale cabin and genuinely engaging chassis.',
      edmunds_kbb: 'KBB Best Used Compact Value — often $2k–$3k less than comparable Civic/Corolla.',
      best_trim_pick: 'Preferred (value) or 2.5 Turbo AWD Hatchback (250 hp / 320 lb-ft hot-hatch feel).',
    },
    trim_guide: [
      { name: '2.5 S', tier: 'Base', recommended: false, features: '2.5L 191-hp engine, cloth, 8.8" screen.', verdict: 'Skip base if Select is within $1k.' },
      { name: 'Select / Preferred', tier: 'Mid · Sweet Spot', recommended: true, features: 'Blind-Spot Monitor, leatherette, dual-zone climate; Preferred adds heated seats & sunroof.', verdict: 'Best value trim with optional AWD.' },
      { name: 'Carbon / 2.5 Turbo AWD', tier: 'Upper · Enthusiast Pick', recommended: true, features: '250-hp turbo AWD, Bose audio, leather, crisp 6-speed auto.', verdict: 'Near-luxury sleeper hatch with serious cornering grip.' },
    ],
  },
  {
    make: 'Acura',
    model: 'RDX',
    body_style: 'compact_suv',
    fuel_types: ['gas'],
    seats: 5,
    reliability_score: 86,
    safety_score: 94,
    mpg_combined: 24,
    hybrid_mpg: 24,
    typical_msrp_new: 44500,
    annual_depreciation: 0.125,
    annual_maintenance: 610,
    annual_insurance: 1620,
    best_years: '2022-2024 (mid-cycle refresh improved cabin quietness, wireless CarPlay & suspension tuning)',
    avoid_years: [2019],
    known_notes: 'Torque-vectoring SH-AWD actively drives the outside rear wheel in corners — the closest Japanese handling feel to a Porsche Macan, with Honda-grade maintenance costs.',
    strengths: ['fun_to_drive', 'handling', 'sporty', 'awd', 'luxury', 'premium_feel', 'safety', 'reliability'],
    safety_awards: {
      iihs: 'IIHS Top Safety Pick+ (2019–2024)',
      nhtsa_stars: '5-Star Overall NHTSA Rating',
      standard_safety: 'AcuraWatch safety suite standard; Blind-Spot Info & Rear Cross-Traffic standard on Technology and above.',
    },
    major_reviews: {
      consumer_reports: 'CR Recommended — strong cornering agility, supportive seats, and lower upkeep than German rivals.',
      car_and_driver: 'Car and Driver 8.5/10 — praised for SH-AWD cornering grip and punchy 272-hp 2.0T + 10-speed auto.',
      edmunds_kbb: 'KBB Best Buy Finalist — standout used luxury value thanks to steeper first-3-year depreciation.',
      best_trim_pick: 'A-Spec SH-AWD or Technology SH-AWD — always insist on SH-AWD (skip FWD) for the torque-vectoring handling.',
    },
    trim_guide: [
      { name: 'Base (FWD / SH-AWD)', tier: 'Base', recommended: false, features: '272-hp 2.0T, panoramic roof, leatherette, lacks Blind-Spot Monitor on early years.', verdict: 'Step up to Technology or A-Spec for safety + ELS audio.' },
      { name: 'Technology SH-AWD', tier: 'Mid · Sweet Spot', recommended: true, features: 'Torque-vectoring SH-AWD, real leather, ELS 12-speaker audio, Blind-Spot Monitor, parking sensors.', verdict: 'Best value used RDX trim.' },
      { name: 'A-Spec SH-AWD', tier: 'Upper · Enthusiast Pick', recommended: true, features: '20" wheels, sport flat-bottom wheel, ventilated suede/leather seats, ELS Studio 3D 16-speaker audio.', verdict: 'Sporty look + killer sound system + Macan-rivaling cornering poise.' },
      { name: 'Advance / A-Spec Advance', tier: 'Top', recommended: false, features: 'Adaptive dampers, 360 camera, HUD, heated rear seats.', verdict: 'Adaptive dampers make Advance the best ride/handling combo if in budget.' },
    ],
  },
  {
    make: 'BMW',
    model: 'X3',
    body_style: 'compact_suv',
    fuel_types: ['gas'],
    seats: 5,
    reliability_score: 84,
    safety_score: 94,
    mpg_combined: 25,
    hybrid_mpg: 25,
    typical_msrp_new: 48500,
    annual_depreciation: 0.145,
    annual_maintenance: 920,
    annual_insurance: 1780,
    best_years: '2020-2024 (G01 generation with ultra-proven B48 2.0T / B58 3.0T engines & ZF 8-speed automatic)',
    avoid_years: [2013, 2014, 2015],
    known_notes: 'Closest true chassis & steering rival to a Macan GTS at significantly lower used prices and far cheaper service than Porsche. Prioritize 1-owner documented oil/coolant service.',
    strengths: ['fun_to_drive', 'handling', 'sporty', 'awd', 'luxury', 'premium_feel', 'safety'],
    safety_awards: {
      iihs: 'IIHS Top Safety Pick+ (2020–2023) / Top Safety Pick (2024)',
      nhtsa_stars: '5-Star Overall NHTSA Rating',
      standard_safety: 'Active Driving Assistant (AEB, Blind-Spot Detection, Lane Departure) standard on 2021+.',
    },
    major_reviews: {
      consumer_reports: 'CR Top Pick (Luxury Compact SUV) — highest reliability score among modern BMWs with superb driving dynamics.',
      car_and_driver: 'Car and Driver 9.5/10 Editors’ Choice — benchmark balance of rear-biased handling, refinement, and ZF 8-speed responsiveness.',
      edmunds_kbb: 'Edmunds Top Rated Luxury SUV — steep initial depreciation makes 3-to-4-year-old G01 X3s a compelling bargain.',
      best_trim_pick: 'xDrive30i with M Sport Package (dynamic steering & looks) or M40i (382-hp B58 inline-6 — true Macan GTS rival).',
    },
    trim_guide: [
      { name: 'sDrive30i / xDrive30i', tier: 'Core · Sweet Spot', recommended: true, features: '248-hp B48 2.0T, ZF 8-speed, rear-biased xDrive AWD, 50/50 weight balance.', verdict: 'Best value entry — check for Premium Package + M Sport suspension.' },
      { name: 'xDrive30i M Sport', tier: 'Upper · Sweet Spot', recommended: true, features: 'Variable sport steering, M Sport suspension/wheel, Shadowline trim, heated seats & HUD.', verdict: 'The sweet spot for Macan step-down buyers wanting crisp handling without M40i fuel/tire costs.' },
      { name: 'M40i', tier: 'Top · Enthusiast Pick', recommended: true, features: '382-hp B58 inline-6, M Sport differential, adaptive M suspension, 0-60 in 4.4s.', verdict: 'Matches Macan GTS thrills at ~$15k less used; bulletproof B58 powertrain.' },
    ],
  },
  {
    make: 'Genesis',
    model: 'GV70',
    body_style: 'compact_suv',
    fuel_types: ['gas'],
    seats: 5,
    reliability_score: 84,
    safety_score: 95,
    mpg_combined: 24,
    hybrid_mpg: 24,
    typical_msrp_new: 46000,
    annual_depreciation: 0.14,
    annual_maintenance: 680,
    annual_insurance: 1690,
    best_years: '2022-2024 (verify rear differential whine TSB completed under warranty)',
    avoid_years: [],
    known_notes: 'Built on a rear-wheel-drive-biased platform like the Macan & X3, delivering balanced turn-in, 300-hp standard turbo power, and a jaw-dropping cabin.',
    strengths: ['fun_to_drive', 'handling', 'sporty', 'awd', 'luxury', 'premium_feel', 'safety'],
    safety_awards: {
      iihs: 'IIHS Top Safety Pick+ (2022–2024)',
      nhtsa_stars: '5-Star Overall NHTSA Rating',
      standard_safety: 'Highway Driving Assist, Blind-Spot Collision-Avoidance, Safe Exit Assist & AEB standard on all trims.',
    },
    major_reviews: {
      consumer_reports: 'CR Recommended — praised for quiet cabin, strong 300-hp base engine, and rich feature value.',
      car_and_driver: 'Car and Driver 10Best Trucks & SUVs Winner (10/10) — called the closest thing to a Porsche Macan at $15k less.',
      edmunds_kbb: 'KBB Best Buy Winner (Compact Luxury SUV) — unbeatable luxury & handling per dollar used.',
      best_trim_pick: '2.5T Select or Sport Prestige — standard 300-hp engine is already quick; Sport Prestige adds electronic LSD on 3.5T.',
    },
    trim_guide: [
      { name: '2.5T Standard / Select', tier: 'Core · Sweet Spot', recommended: true, features: '300-hp 2.5T, rear-biased AWD, 14.5" screen, heated seats, panoramic roof on Select.', verdict: 'Huge value used; already feels athletic and upscale.' },
      { name: '2.5T Advanced / Sport Prestige', tier: 'Upper · Sweet Spot', recommended: true, features: 'Leather, ventilated seats, 360 camera, Lexicon audio, 21" wheels on Sport Prestige.', verdict: 'Peak luxury + engaging rear-biased handling.' },
      { name: '3.5T Sport / Sport Prestige', tier: 'Top', recommended: false, features: '375-hp twin-turbo V6, adaptive preview suspension, electronic limited-slip diff.', verdict: 'Blistering speed and cornering grip (~21 MPG).' },
    ],
  },
  {
    make: 'Volkswagen',
    model: 'GTI',
    body_style: 'hatchback',
    fuel_types: ['gas'],
    seats: 5,
    reliability_score: 83,
    safety_score: 91,
    mpg_combined: 28,
    hybrid_mpg: 28,
    typical_msrp_new: 32500,
    annual_depreciation: 0.115,
    annual_maintenance: 650,
    annual_insurance: 1620,
    best_years: '2019-2021 (Mk7.5 — physical buttons, standard limited-slip diff & Golf R brakes) or 2022-2024 (Mk8)',
    avoid_years: [2015],
    known_notes: 'Benchmark everyday driver’s car: agile front limited-slip differential, lightning-quick DSG dual-clutch, and hatchback practicality. Verify water pump & 40k/80k DSG fluid service.',
    strengths: ['fun_to_drive', 'handling', 'sporty', 'value', 'city_parking'],
    safety_awards: {
      iihs: 'IIHS Top Safety Pick (Mk7.5 / Mk8 with LED headlights)',
      nhtsa_stars: '5-Star Overall NHTSA Rating',
      standard_safety: 'Forward Collision Warning, AEB, and Blind-Spot Monitoring standard on 2019+ SE/Autobahn and all 2022+ Mk8 trims.',
    },
    major_reviews: {
      consumer_reports: 'CR Praised for sharp steering accuracy, composed ride, and practical hatchback versatility.',
      car_and_driver: 'Car and Driver 10Best Perennial Winner (10/10) — the gold standard for everyday handling & engagement.',
      edmunds_kbb: 'Edmunds Enthusiast Favorite — Mk7.5 (2019–2021) holds strong demand for its physical cabin controls.',
      best_trim_pick: '2019–2021 SE or Autobahn (Mk7.5 with DCC adaptive dampers) — best ergonomics + standard LSD.',
    },
    trim_guide: [
      { name: 'S', tier: 'Base', recommended: false, features: 'Plaid cloth seats, 228–241 hp 2.0T, limited-slip diff (2019+).', verdict: 'Pure driving joy; check if Blind-Spot Monitor is included.' },
      { name: 'SE', tier: 'Mid · Sweet Spot', recommended: true, features: 'Leather or plaid, sunroof, Harman Kardon / Fender audio, keyless access, full safety suite.', verdict: 'Best all-around used GTI trim.' },
      { name: 'Autobahn', tier: 'Top · Enthusiast Pick', recommended: true, features: 'DCC adaptive chassis dampers, dual-zone climate, ventilated seats (Mk8), HUD (Mk8).', verdict: 'Adaptive dampers let you switch from comfy commuter to canyon carver.' },
    ],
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
    best_years: '2021-2024 (ensure thermo control valve update & CVT fluid service)',
    avoid_years: [2013, 2015, 2020],
    known_notes: 'Standard AWD and 8.7" ground clearance. Verify matching tire tread depth across all 4 wheels.',
    strengths: ['awd', 'safety', 'cargo', 'comfort'],
    safety_awards: {
      iihs: 'IIHS Top Safety Pick+ (2020–2023) / Top Safety Pick (2024)',
      nhtsa_stars: '5-Star Overall NHTSA Rating',
      standard_safety: 'Standard Symmetrical AWD + EyeSight Driver Assist; Blind-Spot Monitor standard on Limited/Onyx/Touring.',
    },
    major_reviews: {
      consumer_reports: 'CR Top Pick — praised for plush ride quality, winter traction, and wagon cargo versatility.',
      car_and_driver: 'Car and Driver 8.5/10 — great all-weather road-tripper; infotainment screen can feel sluggish on 2020–2022.',
      edmunds_kbb: 'KBB Best Resale Value & Most Trusted Brand award winner.',
      best_trim_pick: 'Premium (with Blind-Spot package) or Limited — great comfort without XT turbo fuel penalty.',
    },
    trim_guide: [
      { name: 'Base', tier: 'Base', recommended: false, features: 'Dual 7" screens, cloth, AWD, EyeSight.', verdict: 'Avoid dual-screen base unit.' },
      { name: 'Premium', tier: 'Mid · Value', recommended: true, features: '11.6" screen, heated seats, dual-zone climate, optional power liftgate & Blind-Spot Monitor.', verdict: 'Great value if equipped with Option Package 13/15.' },
      { name: 'Onyx / Limited', tier: 'Upper · Sweet Spot', recommended: true, features: 'Water-repellent StarTex (Onyx) or leather + Harman Kardon + Blind-Spot standard (Limited).', verdict: 'Best all-around used Outback trims.' },
      { name: 'Wilderness / Touring XT', tier: 'Top', recommended: false, features: '260-hp turbo, lifted suspension (Wilderness) or ventilated Nappa leather (Touring).', verdict: 'Great power, ~23 MPG.' },
    ],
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
    best_years: '2021-2024 (Sport/Limited 2.5L engine has noticeably better highway passing power)',
    avoid_years: [2013, 2018],
    known_notes: 'High resale value and snow/trail capability in a city-friendly footprint.',
    strengths: ['awd', 'safety', 'reliability', 'city_parking', 'resale_value'],
    safety_awards: {
      iihs: 'IIHS Top Safety Pick (2020–2024)',
      nhtsa_stars: '5-Star Overall NHTSA Rating',
      standard_safety: 'Standard AWD + EyeSight Driver Assist; Blind-Spot Monitor standard on Limited, optional on Sport/Premium.',
    },
    major_reviews: {
      consumer_reports: 'CR Top Pick (Subcompact SUV) — top ride comfort and reliability in the subcompact class.',
      car_and_driver: 'Car and Driver Editors’ Choice (8.5/10) — strongly recommends the 182-hp 2.5L trims over the slow 2.0L.',
      edmunds_kbb: 'KBB Best Resale Value Winner (Subcompact SUV).',
      best_trim_pick: 'Sport or Limited (2.5L engine) — far better highway merging than the 152-hp 2.0L Base/Premium.',
    },
    trim_guide: [
      { name: 'Base / Premium (2.0L)', tier: 'Base-Mid', recommended: false, features: '152-hp 2.0L engine, AWD, heated seats on Premium.', verdict: 'Feels sluggish on highway merges — upgrade to 2.5L if possible.' },
      { name: 'Sport (2.5L)', tier: 'Mid-Upper · Sweet Spot', recommended: true, features: '182-hp 2.5L engine, water-resistant StarTex seats, Dual-Mode X-MODE.', verdict: 'Best value trim with the much stronger 2.5L engine.' },
      { name: 'Limited (2.5L)', tier: 'Top · Sweet Spot', recommended: true, features: '2.5L engine, leather, Blind-Spot Monitor standard, LED steering-responsive headlights.', verdict: 'Best safety-and-comfort combo.' },
    ],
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
    best_years: '2019-2024 (whisper-quiet cabin, regular 87-octane fuel, Toyota mechanicals)',
    avoid_years: [],
    known_notes: 'One of the smartest used luxury buys: steeper early depreciation than Camry with Toyota-level dependability.',
    strengths: ['comfort', 'reliability', 'safety', 'value'],
    safety_awards: {
      iihs: 'IIHS Top Safety Pick+ (2020–2023) / Top Safety Pick (2024)',
      nhtsa_stars: '5-Star Overall NHTSA Rating',
      standard_safety: 'Lexus Safety System+ 2.5 standard with Blind-Spot Monitor standard on 2021+ models.',
    },
    major_reviews: {
      consumer_reports: 'CR Top Reliability Leader — frequently #1 in luxury sedan dependability and quietness.',
      car_and_driver: 'Car and Driver 8/10 — silky smooth 302-hp V6 (or 44 MPG ES 300h) on regular unleaded gas.',
      edmunds_kbb: 'KBB Best Buy & Lowest 5-Year Luxury Ownership Cost.',
      best_trim_pick: 'Base w/ Premium Package or Luxury (2022+ added touchscreen to replace the old touchpad!).',
    },
    trim_guide: [
      { name: 'Base + Premium Package', tier: 'Mid · Sweet Spot', recommended: true, features: 'Heated/ventilated NuLuxe seats, sunroof, memory seat, 2022+ touchscreen.', verdict: 'Best used luxury bargain — prioritize 2022+ for the touchscreen.' },
      { name: 'Luxury / Ultra Luxury', tier: 'Top', recommended: true, features: 'Semi-aniline leather, acoustic glass, Mark Levinson audio, power rear sunshade.', verdict: 'Flagship quietness for the price of a new midsize sedan.' },
      { name: 'F Sport', tier: 'Sport', recommended: false, features: 'Bolstered seats, firmer suspension, black trim.', verdict: 'Skip unless you prefer stiffer ride and sportier looks.' },
    ],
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
    safety_awards: {
      iihs: 'IIHS Top Safety Pick+ (2022–2024)',
      nhtsa_stars: '5-Star Overall NHTSA Rating',
      standard_safety: 'Highway Driving Assist, Blind-Spot Collision-Avoidance & Forward AEB standard on all trims.',
    },
    major_reviews: {
      consumer_reports: 'CR High Road-Test Score — spacious flat-floor interior and ultra-fast 800V charging.',
      car_and_driver: 'Car and Driver EV of the Year (2022) & 10Best Trucks/SUVs (2023–2024) — 9.5/10.',
      edmunds_kbb: 'World Car of the Year & KBB Best EV Buy.',
      best_trim_pick: 'SEL (2022-2023) or Limited — note 2024 SEL dropped rear vents/leatherette, making 2023 SEL or Limited stronger buys.',
    },
    trim_guide: [
      { name: 'SE Standard / Long Range', tier: 'Base', recommended: false, features: 'Cloth seats, 12.3" dual screens, 220–303 mi range.', verdict: 'Avoid Standard Range (58 kWh); Long Range SE is decent value.' },
      { name: 'SEL (Long Range)', tier: 'Mid · Sweet Spot', recommended: true, features: 'Power liftgate, Highway Driving Assist 2, heated wheel, leatherette on 2022-2023.', verdict: 'Best value trim — prioritize 2023 SEL (added battery preconditioning).' },
      { name: 'Limited', tier: 'Top · Sweet Spot', recommended: true, features: 'Glass roof, 360 camera, ventilated seats, AR HUD, sliding console, V2L outlet.', verdict: 'Huge used-market value — often only $2k–$3k over SEL used.' },
    ],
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
    safety_awards: {
      iihs: 'IIHS Good in Crashworthiness (2022–2023)',
      nhtsa_stars: '5-Star Overall NHTSA Rating',
      standard_safety: 'Chevy Safety Assist (AEB, Lane Keep) standard on 2022-2023; Blind-Spot Monitor & Adaptive Cruise on 2LT.',
    },
    major_reviews: {
      consumer_reports: 'CR Best Value Used EV — 259-mile range and rock-bottom running costs.',
      car_and_driver: 'Car and Driver 10Best Winner (2023) — praised for punchy 200-hp city agility and affordability.',
      edmunds_kbb: 'KBB Best EV Value — qualifies for Used Clean Vehicle tax credit when eligible.',
      best_trim_pick: '2022-2023 2LT — dramatically nicer seats than 2017-2021 plus leather, 360 camera & Blind-Spot Monitor.',
    },
    trim_guide: [
      { name: '1LT', tier: 'Base', recommended: false, features: '259-mile range, 10.2" wireless CarPlay, cloth seats.', verdict: 'Great budget commuter, verify optional Comfort/Confidence packages.' },
      { name: '2LT (or Premier)', tier: 'Top · Sweet Spot', recommended: true, features: 'Leather, heated seats/wheel, 360 camera, Blind-Spot Monitor, optional Adaptive Cruise.', verdict: 'Worth the tiny used price premium for 360 camera & heated seats.' },
    ],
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
    safety_awards: {
      iihs: 'IIHS Top Safety Pick+ (2020–2023)',
      nhtsa_stars: '5-Star Overall NHTSA Rating (5 stars in every subcategory)',
      standard_safety: 'Standard Autopilot, AEB, 8-camera Sentry/Dashcam, and Blind-Spot Camera.',
    },
    major_reviews: {
      consumer_reports: 'CR High Owner Satisfaction — class-leading Supercharger network and efficiency, average build-quality consistency.',
      car_and_driver: 'Car and Driver Editors’ Choice (9/10) — sharp steering, brisk acceleration, and seamless road-trip charging.',
      edmunds_kbb: 'Edmunds Top Rated EV Sedan — steep recent used price drops make 2022–2023 units strong value.',
      best_trim_pick: '2022–2023 Long Range AWD or RWD (LFP) — gets AMD Ryzen processor and winter heat pump.',
    },
    trim_guide: [
      { name: 'RWD (Standard Range / LFP)', tier: 'Base · Value', recommended: true, features: '272-mi range, durable LFP battery (2022+), heated front & rear seats.', verdict: 'Best budget daily driver — LFP battery handles daily 100% charging well.' },
      { name: 'Long Range AWD', tier: 'Mid · Sweet Spot', recommended: true, features: '333–358 mi range, dual-motor AWD, 14-speaker premium audio, faster 250 kW charging.', verdict: 'Best road-trip and all-weather Model 3.' },
      { name: 'Performance', tier: 'Top', recommended: false, features: '3.1s 0–60, 20" wheels (prone to pothole damage), track brakes.', verdict: 'Thrilling, but harsher ride and pricier tires/insurance.' },
    ],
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
    safety_awards: {
      iihs: 'IIHS Good in Moderate Overlap Front & Side',
      nhtsa_stars: '4-Star Overall NHTSA Rating',
      standard_safety: 'Forward AEB standard; Blind-Spot Monitoring & Lane Keeping require Ford Co-Pilot360 package.',
    },
    major_reviews: {
      consumer_reports: 'CR Recommended — unmatched 37–40 MPG hybrid utility in an easy-to-park pickup.',
      car_and_driver: 'Car and Driver 10Best Trucks & SUVs Winner (2022–2024) — 9.5/10.',
      edmunds_kbb: 'North American Truck of the Year & KBB Best Buy (Compact Truck).',
      best_trim_pick: 'XLT Hybrid with Co-Pilot360 & Luxury Package — adds Blind-Spot Monitor, cruise control & hitch.',
    },
    trim_guide: [
      { name: 'XL', tier: 'Base', recommended: false, features: 'Steel wheels, basic interior (2022 XL lacked cruise control!).', verdict: 'Avoid 2022 XL; 2023+ XL added cruise control.' },
      { name: 'XLT', tier: 'Mid · Sweet Spot', recommended: true, features: 'Alloy wheels, nicer cabin, power tailgate lock, popular Co-Pilot360 & Luxury packages.', verdict: 'Best value Maverick — confirm Co-Pilot360 for Blind-Spot Monitor.' },
      { name: 'Lariat', tier: 'Top', recommended: false, features: 'ActiveX faux-leather, B&O audio, Adaptive Cruise (with Luxury pkg), acoustic windshield.', verdict: 'Quieter highway cruiser if found near $27k–$30k.' },
    ],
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
    safety_awards: {
      iihs: 'IIHS Good in Front/Side Crashworthiness (Crew Cab)',
      nhtsa_stars: '4-Star Overall NHTSA Rating',
      standard_safety: 'Toyota Safety Sense P standard (2018+); Blind-Spot Monitor optional via Technology Package on SR5/TRD.',
    },
    major_reviews: {
      consumer_reports: 'CR High Reliability & Resale — legendary toughness, though firm ride and cramped driving position.',
      car_and_driver: 'Car and Driver 8/10 — top off-road capability and bulletproof V6 dependability.',
      edmunds_kbb: 'KBB #1 Overall Best Resale Value Vehicle in America (multi-year winner).',
      best_trim_pick: '2020–2023 SR5 V6 or TRD Off-Road — 2020+ added power driver seat & Apple CarPlay.',
    },
    trim_guide: [
      { name: 'SR / SR5', tier: 'Base-Mid', recommended: true, features: '3.5L V6 option, alloy wheels & fog lights on SR5, CarPlay on 2020+.', verdict: 'Best value work/daily Tacoma (prefer V6 over sluggish 4-cyl).' },
      { name: 'TRD Sport / TRD Off-Road', tier: 'Upper · Sweet Spot', recommended: true, features: 'Bilstein shocks & locking rear diff (Off-Road), push-button start, wireless charger.', verdict: 'Holds value like gold; TRD Off-Road is the easiest Tacoma to resell.' },
      { name: 'Limited / TRD Pro', tier: 'Top', recommended: false, features: 'Leather, JBL audio, 360 camera; TRD Pro adds Fox shocks.', verdict: 'Often overpriced used compared to TRD Off-Road.' },
    ],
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

/** Return full Trim Level Guide, Safety Awards, and Major Expert Reviews for any model. */
export function getModelGuide(make = '', model = '') {
  const entry = lookupCatalogEntry(make, model);
  if (entry) {
    return {
      found: true,
      make: entry.make,
      model: entry.model,
      reliability_score: entry.reliability_score,
      safety_score: entry.safety_score,
      best_years: entry.best_years,
      avoid_years: entry.avoid_years,
      known_notes: entry.known_notes,
      safety_awards: entry.safety_awards,
      major_reviews: entry.major_reviews,
      trim_guide: entry.trim_guide,
    };
  }
  return {
    found: false,
    make,
    model,
    reliability_score: 0,
    safety_score: 0,
    best_years: 'Verify 2019+ model years for modern active safety features',
    avoid_years: [],
    known_notes: 'Check live NHTSA recalls/complaints and insist on an independent pre-purchase inspection.',
    safety_awards: {
      iihs: 'Check IIHS.org ratings for your exact model year',
      nhtsa_stars: 'Run NHTSA VIN Check for recall & complaint history',
      standard_safety: 'Verify Blind-Spot Monitoring, Automatic Emergency Braking & Rear Cross-Traffic Alert.',
    },
    major_reviews: {
      consumer_reports: 'Look for clean 1-owner service records and above-average reliability years.',
      car_and_driver: 'Compare trim equipment closely — mid-tier trims typically deliver the strongest used value.',
      edmunds_kbb: 'Cross-check asking price against our Fair Market Value band before offering OTD.',
      best_trim_pick: 'Target mid-level trims (with Blind-Spot Monitoring & heated seats) over bare base trims.',
    },
    trim_guide: [],
  };
}

export function recommendVehicles({
  budget_max = 25000,
  body_styles = [],
  fuel_types = [],
  priorities = ['reliability', 'low_tco'],
  preferred_makes = [],
  exclude_models = [],
  allow_budget_stretch = false,
  annual_miles = 12000,
  min_seats = 5,
  top_n = 5,
} = {}) {
  const bodies = (body_styles || []).map((b) => String(b).toLowerCase()).filter(Boolean);
  const fuels = (fuel_types || []).map((f) => String(f).toLowerCase()).filter(Boolean);
  const prios = (priorities || ['reliability', 'low_tco']).map((p) => String(p).toLowerCase()).filter(Boolean);
  const prefMakes = (preferred_makes || []).map((m) => String(m).toLowerCase()).filter(Boolean);
  const excluded = new Set((exclude_models || []).map((m) => String(m).toLowerCase().trim()));
  const wantsHandling = prios.some((p) => ['handling', 'sporty', 'fun_to_drive'].includes(p));
  const priceLimit = budget_max * (allow_budget_stretch ? 1.22 : 1.05);
  const currentYear = 2026;
  const scored = [];

  for (const car of VEHICLE_CATALOG) {
    if (car.seats < min_seats) continue;
    const fullKey = `${car.make} ${car.model}`.toLowerCase();
    if (excluded.has(fullKey) || excluded.has(car.model.toLowerCase())) continue;

    let targetYear = null;
    let estPrice = null;
    for (let age = 2; age <= 8; age++) {
      const candidateYear = currentYear - age;
      if (car.avoid_years.includes(candidateYear)) continue;
      const price = Math.round(car.typical_msrp_new * (1 - car.annual_depreciation) ** age);
      if (price <= priceLimit) {
        targetYear = candidateYear;
        estPrice = price;
        break;
      }
    }
    if (!targetYear) continue;

    let score = 46;
    const reasons = [];

    if (bodies.length === 0 || bodies.includes(car.body_style)) score += 12;
    else score -= 18;

    const matchingFuels = car.fuel_types.filter((f) => fuels.length === 0 || fuels.includes(f));
    if (matchingFuels.length > 0) score += 10;
    else score -= 20;

    // Strong boost when user explicitly mentions a brand (e.g., Mazda)
    if (prefMakes.length > 0) {
      if (prefMakes.includes(car.make.toLowerCase())) {
        score += 22;
        reasons.push(`Matches preferred brand (${car.make})`);
      }
    }

    const hits = prios.filter((p) => car.strengths.includes(p));
    score += hits.length * (wantsHandling ? 11 : 7);

    // If user specifically asked for sporty/handling, penalize non-driver-focused commuters so they don't dominate
    if (wantsHandling) {
      const isDriverCar = car.strengths.some((s) => ['handling', 'sporty', 'fun_to_drive'].includes(s));
      if (isDriverCar) {
        score += 14;
        reasons.push('Sharper steering & engaging chassis dynamics');
      } else {
        score -= 22;
      }
    }

    // Reliability still matters, scaled reasonably so handling/brand preferences actually steer results
    score += (car.reliability_score - 80) * (wantsHandling ? 0.35 : 0.65);

    const bestMpg = matchingFuels.includes('hybrid') ? car.hybrid_mpg : car.mpg_combined;
    if (!wantsHandling && annual_miles >= 14000 && bestMpg >= 40) {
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
      safety_awards: car.safety_awards,
      major_reviews: car.major_reviews,
      trim_guide: car.trim_guide,
      strengths: car.strengths,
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
      preferred_makes: prefMakes,
      annual_miles,
    },
    recommendations: scored.slice(0, top_n),
  };
}
