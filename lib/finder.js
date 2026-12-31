/**
 * Nationwide Live Car Finder across real vehicle inventory sources:
 * 1. Resolves ANY US 5-digit ZIP code (e.g. 30306 -> Atlanta, GA, lat/lon) via Zippopotam.us.
 * 2. Searches live local dealer & private inventory via Craigslist's nationwide structured SAPI
 *    (mapping any US ZIP lat/lon to the nearest Craigslist AreaID, filtering by make/model, price,
 *    year, mileage, and distance, deduplicating, filtering spam, and scoring every car immediately).
 * 3. When GEMINI_API_KEY is configured, simultaneously runs Google Gemini with live Google Search
 *    Grounding across Cars.com, Autotrader, CarGurus, CarMax, Carvana, Edmunds & local dealers.
 * 4. Scores every discovered car with fair-value deal scoring & Est. OTD so the user can compare
 *    and select cars directly to kick off negotiation.
 */

import { GoogleGenAI } from '@google/genai';
import { getModelGuide, lookupCatalogEntry, VEHICLE_CATALOG } from './catalog.js';
import { analyzeListing, estimateFairValue } from './valuation.js';

// In-memory caches so repeated searches are instant
const zipCache = new Map();
let craigslistAreasCache = null;

const SPAM_TITLE_RE =
  /\b(down payment|as low as \$|per month|\/mo\b|bad credit|no credit|buy here pay here|wanted|wtb|parts only|parting out|catalytic|rims only|tires only|engine only|transmission only)\b/i;

function slugify(s) {
  return String(s || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function titleCase(s) {
  return String(s || '')
    .trim()
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function haversineMiles(lat1, lon1, lat2, lon2) {
  if (![lat1, lon1, lat2, lon2].every((v) => Number.isFinite(Number(v)))) return null;
  const R = 3958.8;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function parseYearRange(yearsStr = '') {
  const m = String(yearsStr).match(/(20\d{2})\s*[-–]\s*(20\d{2})/);
  if (m) return { yearMin: Number(m[1]), yearMax: Number(m[2]) };
  const single = String(yearsStr).match(/\b(20\d{2})\b/);
  if (single) return { yearMin: Number(single[1]), yearMax: Number(single[1]) };
  return { yearMin: 2019, yearMax: 2025 };
}

/** Resolve any US 5-digit ZIP code or "City, ST" input into structured { zip, city, state, label, lat, lon }. */
export async function resolveLocation(rawInput = '') {
  const raw = String(rawInput || '').trim();
  const zipMatch = raw.match(/\b(\d{5})\b/);

  if (zipMatch) {
    const zip = zipMatch[1];
    if (zipCache.has(zip)) return zipCache.get(zip);
    try {
      const res = await fetch(`https://api.zippopotam.us/us/${zip}`, {
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const data = await res.json();
        const place = data.places?.[0];
        if (place) {
          const resolved = {
            zip,
            city: place['place name'],
            state: place['state abbreviation'],
            label: `${place['place name']}, ${place['state abbreviation']} (${zip})`,
            lat: Number(place.latitude),
            lon: Number(place.longitude),
          };
          zipCache.set(zip, resolved);
          return resolved;
        }
      }
    } catch {
      // fall through to raw zip
    }
    return { zip, city: '', state: '', label: `ZIP ${zip}`, lat: null, lon: null };
  }

  // Handle "City, ST" input (e.g. "Atlanta, GA") via Zippopotam city endpoint
  const cityState = raw.match(/^([a-zA-Z\s.-]+),\s*([a-zA-Z]{2})$/);
  if (cityState) {
    const city = cityState[1].trim();
    const state = cityState[2].trim().toUpperCase();
    const cacheKey = `${city.toLowerCase()},${state}`;
    if (zipCache.has(cacheKey)) return zipCache.get(cacheKey);
    try {
      const res = await fetch(
        `https://api.zippopotam.us/us/${state.toLowerCase()}/${encodeURIComponent(city)}`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (res.ok) {
        const data = await res.json();
        const place = data.places?.[0];
        if (place) {
          const zip = place['post code'] || '';
          const resolved = {
            zip,
            city: data['place name'] || city,
            state,
            label: zip ? `${city}, ${state} (${zip})` : `${city}, ${state}`,
            lat: Number(place.latitude),
            lon: Number(place.longitude),
          };
          zipCache.set(cacheKey, resolved);
          return resolved;
        }
      }
    } catch {
      // fall through
    }
    return { zip: '', city, state, label: `${city}, ${state}`, lat: null, lon: null };
  }

  return {
    zip: '',
    city: raw,
    state: '',
    label: raw || 'United States',
    lat: null,
    lon: null,
  };
}

/** Load and cache Craigslist US metro areas so ANY US ZIP maps to its nearest local AreaID(s). */
async function getCraigslistUsAreas() {
  if (craigslistAreasCache) return craigslistAreasCache;
  try {
    const res = await fetch('https://reference.craigslist.org/Areas', {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return [];
    const all = await res.json();
    craigslistAreasCache = all.filter(
      (a) => a.Country === 'US' && Number.isFinite(Number(a.Latitude)) && Number.isFinite(Number(a.Longitude))
    );
    return craigslistAreasCache;
  } catch {
    return [];
  }
}

async function findNearestCraigslistAreas(lat, lon, count = 2) {
  const areas = await getCraigslistUsAreas();
  if (!areas.length || !Number.isFinite(lat) || !Number.isFinite(lon)) return [];
  return areas
    .map((a) => ({
      areaId: a.AreaID,
      hostname: a.Hostname,
      description: a.Description,
      state: a.Region,
      dist: haversineMiles(lat, lon, Number(a.Latitude), Number(a.Longitude)) ?? 9999,
    }))
    .sort((a, b) => a.dist - b.dist)
    .slice(0, count);
}

/** Parse a Craigslist SAPI v8 item tuple into a clean listing object. */
function parseCraigslistSapiItem(item, modelObj, loc, areaState) {
  if (!Array.isArray(item) || item.length < 6) return null;
  const price = Number(item[3] || 0);
  const title = String(item[item.length - 1] || '').trim();
  if (!title || price < 3500 || SPAM_TITLE_RE.test(title)) return null;

  // Ensure the listing actually matches the requested model (prevents keyword-stuffed spam)
  const lowTitle = title.toLowerCase();
  const makeLow = String(modelObj.make || '').toLowerCase();
  const modelToken = String(modelObj.model || '').toLowerCase().split(' ')[0];
  if (!lowTitle.includes(modelToken) && !(makeLow && lowTitle.includes(makeLow))) {
    return null;
  }

  const geoRaw = String(item[4] || '');
  const geoParts = geoRaw.split('~');
  const itemLat = geoParts.length >= 3 ? Number(geoParts[1]) : null;
  const itemLon = geoParts.length >= 3 ? Number(geoParts[2]) : null;
  const distanceMiles =
    loc.lat !== null && itemLat !== null ? haversineMiles(loc.lat, loc.lon, itemLat, itemLon) : null;

  const odoTuple = item.find((x) => Array.isArray(x) && x[0] === 9);
  const slugTuple = item.find((x) => Array.isArray(x) && x[0] === 6);
  const idTuple = item.find((x) => Array.isArray(x) && x[0] === 13);
  const imgTuple = item.find((x) => Array.isArray(x) && x[0] === 4);

  const mileageFromTitle = (() => {
    const m = title.match(/\b(\d{1,3}(?:,\d{3})+|\d{2,3}k)\s*(?:mi|miles)?\b/i);
    if (!m) return null;
    if (/k$/i.test(m[1])) return Number(m[1].slice(0, -1)) * 1000;
    const n = Number(m[1].replace(/,/g, ''));
    return n >= 1000 && n <= 350000 ? n : null;
  })();

  const mileage = Number(odoTuple?.[1] || 0) || mileageFromTitle || 0;
  const slug = slugTuple?.[1] || '';
  const code = idTuple?.[1] || '';
  const url = slug && code ? `https://www.craigslist.org/view/d/${slug}/${code}` : '';

  // Build real thumbnail image URL from Craigslist image ID (e.g. "3:01616_7tKqkgItiGt_0pO0jm")
  let imageUrl = '';
  if (imgTuple && imgTuple.length >= 2) {
    const rawImg = String(imgTuple[1] || '').replace(/^\d+:/, '');
    if (rawImg) imageUrl = `https://images.craigslist.org/${rawImg}_600x450.jpg`;
  }

  // Extract city name from slug prefix (e.g. "marietta-2019-toyota-rav4..." -> "Marietta, GA")
  const slugCityMatch = slug.match(/^([a-z-]+?)-(?:199\d|20[0-2]\d)/i);
  const appendState = areaState && (distanceMiles === null || distanceMiles <= 55);
  const cityLabel = slugCityMatch
    ? `${titleCase(slugCityMatch[1])}${appendState ? `, ${areaState}` : ''}`
    : loc.label;

  const yearMatch = title.match(/\b(20[0-2]\d)\b/);
  const year = yearMatch ? Number(yearMatch[1]) : parseYearRange(modelObj.recommended_years).yearMin;

  // Infer trim from title after model name
  const modelRe = new RegExp(`\\b${modelObj.model.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'i');
  const afterModel = modelRe.test(title) ? title.split(modelRe)[1] || '' : '';
  const trim = afterModel
    .replace(/\b(\d{1,3},?\d{3}\s*miles?|\d+k\s*mi|clean title|one owner|1 owner|low miles|for sale).*$/i, '')
    .replace(/[^a-zA-Z0-9\s/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 38);

  return {
    id: `cl_${code || Math.random().toString(36).slice(2, 9)}`,
    source: 'Craigslist Local',
    seller_type: 'dealer',
    dealer_name: `Local Listing (${cityLabel})`,
    title,
    year,
    make: modelObj.make,
    model: modelObj.model,
    trim: trim || modelObj.preferred_trim || '',
    asking_price: price,
    mileage,
    location: cityLabel,
    distance_miles: distanceMiles,
    image_url: imageUrl,
    url,
    vin: '',
    snippet: `${cityLabel}${distanceMiles !== null ? ` · ${distanceMiles} mi away` : ''}${mileage ? ` · ${mileage.toLocaleString()} mi` : ''}`,
    discovery_source: 'craigslist_live',
  };
}

/** Query live Craigslist SAPI inventory near the user's exact ZIP/lat/lon. */
async function searchCraigslistForModel(modelObj, loc, { budgetMax, maxMileage, radius }) {
  if (!loc.lat || !loc.lon) return [];
  const areas = await findNearestCraigslistAreas(loc.lat, loc.lon, 1);
  if (!areas.length) return [];
  const area = areas[0];
  const { yearMin } = parseYearRange(modelObj.recommended_years);
  const priceCap = Math.min(Number(budgetMax || 35000), Number(modelObj.target_price_max || budgetMax || 35000) + 3000);

  const params = new URLSearchParams({
    batch: `${area.areaId}-0-360-0-0`,
    cc: 'US',
    lang: 'en',
    searchPath: 'cta',
    auto_make_model: `${modelObj.make} ${modelObj.model}`.toLowerCase(),
    min_price: '4500',
    max_price: String(Math.round(priceCap)),
    min_auto_year: String(Math.max(2016, yearMin - 1)),
    max_auto_miles: String(Math.max(Number(maxMileage || 65000), 90000)),
  });
  const maxRadius = Math.max(15, Number(radius || 35));
  if (loc.zip) {
    params.set('postal', loc.zip);
    params.set('search_distance', String(maxRadius));
  }

  try {
    const res = await fetch(`https://sapi.craigslist.org/web/v8/postings/search/full?${params}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const rawItems = data?.data?.items || [];

    const deduped = [];
    const seen = new Set();
    for (const raw of rawItems) {
      const parsed = parseCraigslistSapiItem(raw, modelObj, loc, area.state);
      if (!parsed) continue;
      // Strictly honor the user's chosen distance radius (never show 100+ mile neighboring-state results)
      if (parsed.distance_miles !== null && parsed.distance_miles > maxRadius) {
        continue;
      }
      if (parsed.mileage > 0 && parsed.mileage > Number(maxMileage || 65000) * 1.15) {
        continue;
      }
      const dedupKey = `${parsed.title.toLowerCase().slice(0, 34)}::${parsed.asking_price}::${parsed.mileage}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);
      deduped.push(parsed);
    }

    return deduped.slice(0, 8);
  } catch {
    return [];
  }
}

/** Use Gemini with live Google Search Grounding (when API key is provided) to search Cars.com, Autotrader, CarGurus, CarMax, Carvana, & local dealers. */
async function searchWithGeminiGrounding(models, loc, { budgetMax, maxMileage, radius, geminiApiKey, geminiModel }) {
  if (!geminiApiKey || !geminiApiKey.trim()) return null;
  try {
    const ai = new GoogleGenAI({ apiKey: geminiApiKey.trim() });
    const modelList = models
      .map((m) => `${m.recommended_years || '2020-2024'} ${m.make} ${m.model} ${m.preferred_trim || ''}`.trim())
      .join('; ');

    const prompt = `Search for real individual used cars currently for sale within ${radius} miles of ${loc.label} matching: ${modelList}.
Criteria: asking price under $${budgetMax}, mileage under ${maxMileage} miles.
Search across Cars.com, Autotrader, CarGurus, CarMax, Carvana, Edmunds, and local ${loc.city || loc.label} dealerships.
Return ONLY valid JSON (no markdown fences) in this schema:
{
  "listings": [
    {
      "make": "Toyota",
      "model": "RAV4",
      "year": 2022,
      "trim": "Hybrid XLE AWD",
      "asking_price": 26900,
      "mileage": 34000,
      "dealer_name": "Dealer Name",
      "dealer_email": "",
      "dealer_phone": "",
      "location": "${loc.city || 'Local'}, ${loc.state || 'US'}",
      "vin": "",
      "source": "Cars.com",
      "url": "https://...",
      "title": "2022 Toyota RAV4 Hybrid XLE AWD",
      "snippet": "Brief highlight from the actual listing"
    }
  ]
}
Only include real individual vehicles found in search results near ${loc.label} (up to 10 listings).`;

    const resp = await ai.models.generateContent({
      model: geminiModel || 'gemini-2.5-flash',
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      config: {
        tools: [{ googleSearch: {} }],
        temperature: 0.2,
      },
    });

    const text = (resp.text || '').replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    const parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : { listings: [] };
    const groundingChunks =
      resp.candidates?.[0]?.groundingMetadata?.groundingChunks
        ?.map((c) => ({ title: c.web?.title || '', url: c.web?.uri || '' }))
        .filter((c) => c.url) || [];

    const listings = (parsed.listings || [])
      .filter((l) => l && l.make && l.model && Number(l.asking_price || 0) >= 3500)
      .map((l, idx) => ({
        id: `gem_${Date.now()}_${idx}`,
        source: l.source || 'Web Listing',
        seller_type: 'dealer',
        dealer_name: l.dealer_name || l.source || 'Local Dealer',
        dealer_email: l.dealer_email || '',
        dealer_phone: l.dealer_phone || '',
        title: l.title || `${l.year} ${l.make} ${l.model} ${l.trim || ''}`.trim(),
        year: Number(l.year || 2022),
        make: l.make,
        model: l.model,
        trim: l.trim || '',
        asking_price: Number(l.asking_price),
        mileage: Number(l.mileage || 0),
        location: l.location || loc.label,
        distance_miles: null,
        image_url: '',
        url: l.url || '',
        vin: String(l.vin || '').toUpperCase(),
        snippet: l.snippet || '',
        discovery_source: 'gemini_google_search',
      }));

    return { listings, grounding_sources: groundingChunks };
  } catch {
    return null;
  }
}

/** Parse a user-highlighted text snippet (e.g. "2022 Mazda CX-5" or "RAV4 Hybrid") into a structured model object. */
export function parseHighlightedModel(rawText = '', defaultBudget = 28000) {
  const cleaned = String(rawText || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!cleaned) return null;

  const lower = cleaned.toLowerCase();
  for (const entry of VEHICLE_CATALOG) {
    const mk = entry.make.toLowerCase();
    const md = entry.model.toLowerCase();
    if (lower.includes(md) || (lower.includes(mk) && lower.includes(md.split(' ')[0]))) {
      const yrMatch = cleaned.match(/\b(20\d{2})\b/);
      const yearStr = yrMatch ? `${yrMatch[1]}-${Math.min(2025, Number(yrMatch[1]) + 2)}` : '2020-2024';
      const val = estimateFairValue({
        year: yrMatch ? Number(yrMatch[1]) : 2022,
        make: entry.make,
        model: entry.model,
        mileage: 36000,
      });
      return {
        make: entry.make,
        model: entry.model,
        preferred_trim: lower.includes('hybrid') ? 'Hybrid' : '',
        recommended_years: yearStr,
        target_price_max: Math.min(defaultBudget, val.fair_value_high),
        estimated_used_price: val.fair_value_mid,
        body_style: entry.body_style,
        reliability_score: entry.reliability_score,
        mpg_combined: lower.includes('hybrid') ? entry.hybrid_mpg : entry.mpg_combined,
        expert_note: entry.known_notes,
        avoid_years: entry.avoid_years,
      };
    }
  }

  const yrMatch = cleaned.match(/\b(20\d{2})\b/);
  const noYear = cleaned.replace(/\b20\d{2}\b/g, '').replace(/[^a-zA-Z0-9\s-]/g, ' ').trim();
  const parts = noYear.split(/\s+/).filter(Boolean);
  if (!parts.length) return null;
  const make = parts[0].charAt(0).toUpperCase() + parts[0].slice(1);
  const model = parts.slice(1, 3).join(' ') || parts[0];
  const trim = parts.slice(3, 5).join(' ');
  return {
    make,
    model,
    preferred_trim: trim,
    recommended_years: yrMatch ? `${yrMatch[1]}-${Math.min(2025, Number(yrMatch[1]) + 2)}` : '2020-2024',
    target_price_max: defaultBudget,
    estimated_used_price: Math.round(defaultBudget * 0.9),
    body_style: 'any',
    reliability_score: 0,
    mpg_combined: 0,
    expert_note: 'Custom model added from AI Concierge.',
    avoid_years: [],
  };
}

/** Strictly filter listings to the user's chosen distance radius (never allowing distant neighboring-state overshoot). */
export function filterListingsByRadius(listings = [], maxRadius = 35) {
  const limit = Math.max(15, Number(maxRadius || 35));
  return (listings || []).filter(
    (item) => item && (item.distance_miles === null || item.distance_miles === undefined || Number(item.distance_miles) <= limit)
  );
}

/** Build exact pre-filtered live search URLs for major US car marketplaces using the user's resolved ZIP. */
export function buildMarketplaceLinks(
  modelObj,
  { budgetMax = 28000, maxMileage = 65000, location = '', zip = '', radius = 35 } = {}
) {
  const make = String(modelObj.make || '').trim();
  const model = String(modelObj.model || '').trim();
  const makeSlug = slugify(make);
  const modelSlug = slugify(model);
  const { yearMin, yearMax } = parseYearRange(modelObj.recommended_years);
  const resolvedZip = zip || (String(location).match(/\b(\d{5})\b/)?.[1] || '');
  const priceMax = Number(modelObj.target_price_max || budgetMax || 28000);
  const milesMax = Number(maxMileage || 65000);

  return [
    {
      site: 'AutoTempest',
      url: `https://www.autotempest.com/results?make=${encodeURIComponent(makeSlug)}&model=${encodeURIComponent(modelSlug)}${resolvedZip ? `&zip=${resolvedZip}` : ''}&radius=${radius}&maxprice=${priceMax}&maxmiles=${milesMax}&minyear=${yearMin}&maxyear=${yearMax}`,
    },
    {
      site: 'Cars.com',
      url: `https://www.cars.com/shopping/results/?stock_type=used&makes[]=${encodeURIComponent(makeSlug)}&models[]=${encodeURIComponent(`${makeSlug}-${modelSlug}`)}&list_price_max=${priceMax}&mileage_max=${milesMax}&year_min=${yearMin}&year_max=${yearMax}&maximum_distance=${radius}${resolvedZip ? `&zip=${resolvedZip}` : ''}`,
    },
    {
      site: 'CarGurus',
      url: `https://www.cargurus.com/Cars/inventorylisting/viewDetailsFilterViewInventoryListing.action?${resolvedZip ? `zip=${resolvedZip}&` : ''}distance=${radius}&maxPrice=${priceMax}&maxMileage=${milesMax}&startYear=${yearMin}&endYear=${yearMax}&searchText=${encodeURIComponent(`${make} ${model}`)}`,
    },
    {
      site: 'Autotrader',
      url: `https://www.autotrader.com/cars-for-sale/used-cars/${encodeURIComponent(makeSlug)}/${encodeURIComponent(modelSlug)}?${resolvedZip ? `zip=${resolvedZip}&` : ''}searchRadius=${radius}&maxPrice=${priceMax}&maxMileage=${milesMax}&startYear=${yearMin}&endYear=${yearMax}`,
    },
    {
      site: 'CarMax',
      url: `https://www.carmax.com/cars/${encodeURIComponent(makeSlug)}/${encodeURIComponent(modelSlug)}?price=0-${priceMax}&mileage=0-${milesMax}&year=${yearMin}-${yearMax}`,
    },
    {
      site: 'Carvana',
      url: `https://www.carvana.com/cars/used-${encodeURIComponent(makeSlug)}-${encodeURIComponent(modelSlug)}`,
    },
  ];
}

/** Score a discovered listing so users can compare deal scores, fair value, OTD, safety awards & trims immediately. */
function enrichDiscoveredListing(hit, taxRate) {
  const analysis = analyzeListing({
    year: hit.year || 2022,
    make: hit.make,
    model: hit.model,
    trim: hit.trim || '',
    asking_price: Number(hit.asking_price || 24000),
    mileage: Number(hit.mileage || 45000),
    seller_type: hit.seller_type || 'dealer',
    doc_fee: 499,
    addons_fee: 0,
    tax_rate: taxRate,
    listing_text: hit.title || '',
  });
  const guide = getModelGuide(hit.make, hit.model);
  return {
    ...hit,
    deal_score: analysis.deal_score,
    verdict: analysis.verdict,
    fair_value_low: analysis.fair_value_low,
    fair_value_mid: analysis.fair_value_mid,
    fair_value_high: analysis.fair_value_high,
    estimated_otd: analysis.otd_breakdown.estimated_otd,
    target_otd: analysis.otd_breakdown.target_otd,
    red_flags: analysis.red_flags,
    safety_award: guide.found ? guide.safety_awards?.iihs || '' : '',
    best_trim_pick: guide.found ? guide.major_reviews?.best_trim_pick || '' : '',
  };
}

/** Search across live car inventory sources for all Models in Consideration around the user's resolved ZIP/City. */
export async function findListingsForModels({
  models = [],
  budgetMax = 28000,
  maxMileage = 65000,
  location = '',
  radius = 35,
  taxRate = 0.0825,
  geminiApiKey = '',
  geminiModel = 'gemini-2.5-flash',
}) {
  if (!models.length) {
    return {
      engine: 'none',
      resolved_location: await resolveLocation(location),
      listings: [],
      groups: [],
      error: 'Add at least one model to your Models in Consideration list first.',
    };
  }

  const effectiveRadius = Math.max(15, Number(radius || 35));
  const loc = await resolveLocation(location);
  const sliced = models.slice(0, 6);

  // Run live Craigslist local inventory + Gemini Google Search Grounding (if configured) in parallel!
  const [geminiResult, ...clBatches] = await Promise.all([
    searchWithGeminiGrounding(sliced, loc, { budgetMax, maxMileage, radius: effectiveRadius, geminiApiKey, geminiModel }),
    ...sliced.map((m) => searchCraigslistForModel(m, loc, { budgetMax, maxMileage, radius: effectiveRadius })),
  ]);

  const allListings = [];
  const seenUrls = new Set();

  const groups = sliced.map((m, idx) => {
    const entry = lookupCatalogEntry(m.make, m.model);
    const guide = getModelGuide(m.make, m.model);
    const { yearMin, yearMax } = parseYearRange(m.recommended_years);
    const midYear = Math.round((yearMin + yearMax) / 2);
    const fair = estimateFairValue({
      year: midYear,
      make: m.make,
      model: m.model,
      mileage: Math.min(maxMileage, 42000),
      trim: m.preferred_trim || '',
    });

    const geminiMatches = (geminiResult?.listings || []).filter(
      (l) =>
        String(l.make || '').toLowerCase() === String(m.make || '').toLowerCase() &&
        String(l.model || '').toLowerCase().includes(String(m.model || '').toLowerCase().split(' ')[0])
    );

    const clMatches = filterListingsByRadius(clBatches[idx] || [], effectiveRadius);
    const modelListings = [];
    for (const raw of [...geminiMatches, ...clMatches]) {
      if (raw.url && seenUrls.has(raw.url)) continue;
      if (raw.url) seenUrls.add(raw.url);
      const enriched = enrichDiscoveredListing(raw, taxRate);
      modelListings.push(enriched);
      allListings.push(enriched);
    }

    modelListings.sort((a, b) => b.deal_score - a.deal_score);

    return {
      model_id: m.id || `${m.make}-${m.model}`,
      make: m.make,
      model: m.model,
      preferred_trim: m.preferred_trim || '',
      recommended_years: m.recommended_years || `${yearMin}-${yearMax}`,
      buying_target: {
        sweet_spot_years: m.recommended_years || `${yearMin}-${yearMax}`,
        fair_price_range: `$${fair.fair_value_low.toLocaleString()}–$${fair.fair_value_high.toLocaleString()}`,
        target_otd_ceiling: Math.round(fair.fair_value_mid * (1 + Number(taxRate)) + 650),
        avoid_years: entry?.avoid_years || m.avoid_years || [],
        watch_out: entry?.known_notes || m.expert_note || 'Verify clean title, service history, and $0 add-ons.',
        reliability_score: entry?.reliability_score || m.reliability_score || 0,
        safety_award: guide.safety_awards?.iihs || '',
        best_trim_pick: guide.major_reviews?.best_trim_pick || '',
      },
      count: modelListings.length,
      marketplace_links: buildMarketplaceLinks(m, {
        budgetMax,
        maxMileage,
        location: loc.label,
        zip: loc.zip,
        radius: effectiveRadius,
      }),
    };
  });

  // Sort master unified list by best Deal Score first
  allListings.sort((a, b) => b.deal_score - a.deal_score);

  const sourcesSearched = ['Craigslist Local Inventory'];
  if (geminiResult?.listings?.length) {
    sourcesSearched.unshift('Gemini Live Web Search (Cars.com, Autotrader, CarGurus, Dealers)');
  }

  return {
    engine: geminiResult?.listings?.length ? 'gemini_and_craigslist_live' : 'craigslist_live',
    sources_searched: sourcesSearched,
    gemini_search_enabled: Boolean(geminiApiKey && geminiApiKey.trim()),
    resolved_location: loc,
    search_criteria: { budgetMax, maxMileage, location: loc.label, radius: effectiveRadius },
    total_live_hits: allListings.length,
    grounding_sources: geminiResult?.grounding_sources || [],
    listings: allListings,
    groups,
  };
}
