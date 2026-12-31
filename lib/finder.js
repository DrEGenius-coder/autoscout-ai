/**
 * Live Car Finder for Models in Consideration:
 * 1. When GEMINI_API_KEY is available, runs Google Gemini with live Google Search Grounding
 *    to discover real cars currently for sale matching the user's considered models, budget, mileage & location.
 * 2. Runs live public web listing discovery (Bing Search RSS) filtered to real automotive marketplaces
 *    and dealership inventory pages.
 * 3. Generates exact pre-filtered 1-click search links across AutoTempest, Cars.com, CarGurus,
 *    Autotrader, CarMax, and Carvana plus target buying benchmarks for every model.
 */

import * as cheerio from 'cheerio';
import { GoogleGenAI } from '@google/genai';
import { lookupCatalogEntry, VEHICLE_CATALOG } from './catalog.js';
import { estimateFairValue } from './valuation.js';

const AUTO_DOMAINS = [
  { host: 'cars.com', name: 'Cars.com' },
  { host: 'autotrader.com', name: 'Autotrader' },
  { host: 'cargurus.com', name: 'CarGurus' },
  { host: 'carmax.com', name: 'CarMax' },
  { host: 'carvana.com', name: 'Carvana' },
  { host: 'edmunds.com', name: 'Edmunds' },
  { host: 'truecar.com', name: 'TrueCar' },
  { host: 'carfax.com', name: 'CARFAX' },
  { host: 'autotempest.com', name: 'AutoTempest' },
  { host: 'kbb.com', name: 'KBB' },
  { host: 'enterprise', name: 'Enterprise Car Sales' },
  { host: 'hertzcarsales.com', name: 'Hertz Car Sales' },
  { host: 'vroom.com', name: 'Vroom' },
  { host: 'shift.com', name: 'Shift' },
];

function slugify(s) {
  return String(s || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function parseYearRange(yearsStr = '') {
  const m = String(yearsStr).match(/(20\d{2})\s*[-–]\s*(20\d{2})/);
  if (m) return { yearMin: Number(m[1]), yearMax: Number(m[2]) };
  const single = String(yearsStr).match(/\b(20\d{2})\b/);
  if (single) return { yearMin: Number(single[1]), yearMax: Number(single[1]) };
  return { yearMin: 2019, yearMax: 2025 };
}

function extractZip(location = '') {
  const m = String(location).match(/\b(\d{5})\b/);
  return m ? m[1] : '78701';
}

function detectAutoSource(url = '') {
  const low = String(url).toLowerCase();
  for (const d of AUTO_DOMAINS) {
    if (low.includes(d.host)) return d.name;
  }
  if (/(toyota|honda|mazda|subaru|lexus|hyundai|ford|chevrolet|tesla|motors|auto|dealer|cars)/i.test(low)) {
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return 'Dealer Site';
    }
  }
  return null;
}

function extractPriceFromSnippet(text = '') {
  const matches = [...String(text).matchAll(/\$\s*([1-9]\d{0,2}(?:,\d{3})+|\d{4,6})/g)];
  const prices = matches
    .map((m) => Number(m[1].replace(/,/g, '')))
    .filter((p) => p >= 5000 && p <= 120000);
  return prices.length ? prices[0] : null;
}

function extractMileageFromSnippet(text = '') {
  const m = String(text).match(/\b(\d{1,3}(?:,\d{3})+|\d{4,6})\s*(?:mi|miles)\b/i);
  return m ? Number(m[1].replace(/,/g, '')) : null;
}

/** Parse a user-highlighted text snippet (e.g. "2022 Mazda CX-5" or "RAV4 Hybrid") into a structured model object. */
export function parseHighlightedModel(rawText = '', defaultBudget = 28000) {
  const cleaned = String(rawText || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!cleaned) return null;

  const lower = cleaned.toLowerCase();
  // Try matching directly against our catalog first (even if user only highlighted "RAV4" or "CX-5")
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

  // Fallback: parse arbitrary "Year Make Model Trim" highlighted text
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
    expert_note: 'Custom model added from AI Concierge highlight.',
    avoid_years: [],
  };
}

/** Build exact pre-filtered live search URLs for major US car marketplaces. */
export function buildMarketplaceLinks(modelObj, { budgetMax = 28000, maxMileage = 65000, location = 'Austin, TX', radius = 75 } = {}) {
  const make = String(modelObj.make || '').trim();
  const model = String(modelObj.model || '').trim();
  const makeSlug = slugify(make);
  const modelSlug = slugify(model);
  const { yearMin, yearMax } = parseYearRange(modelObj.recommended_years);
  const zip = extractZip(location);
  const priceMax = Number(modelObj.target_price_max || budgetMax || 28000);
  const milesMax = Number(maxMileage || 65000);

  return [
    {
      site: 'AutoTempest',
      tag: 'Multi-Site Aggregator',
      url: `https://www.autotempest.com/results?make=${encodeURIComponent(makeSlug)}&model=${encodeURIComponent(modelSlug)}&zip=${zip}&radius=${radius}&maxprice=${priceMax}&maxmiles=${milesMax}&minyear=${yearMin}&maxyear=${yearMax}`,
    },
    {
      site: 'Cars.com',
      tag: 'Dealer & Private',
      url: `https://www.cars.com/shopping/results/?stock_type=used&makes[]=${encodeURIComponent(makeSlug)}&models[]=${encodeURIComponent(`${makeSlug}-${modelSlug}`)}&list_price_max=${priceMax}&mileage_max=${milesMax}&year_min=${yearMin}&year_max=${yearMax}&maximum_distance=${radius}&zip=${zip}`,
    },
    {
      site: 'CarGurus',
      tag: 'Deal Ratings',
      url: `https://www.cargurus.com/Cars/inventorylisting/viewDetailsFilterViewInventoryListing.action?zip=${zip}&distance=${radius}&maxPrice=${priceMax}&maxMileage=${milesMax}&startYear=${yearMin}&endYear=${yearMax}&searchText=${encodeURIComponent(`${make} ${model}`)}`,
    },
    {
      site: 'Autotrader',
      tag: 'Large Inventory',
      url: `https://www.autotrader.com/cars-for-sale/used-cars/${encodeURIComponent(makeSlug)}/${encodeURIComponent(modelSlug)}?zip=${zip}&searchRadius=${radius}&maxPrice=${priceMax}&maxMileage=${milesMax}&startYear=${yearMin}&endYear=${yearMax}`,
    },
    {
      site: 'CarMax',
      tag: 'No-Haggle Baseline',
      url: `https://www.carmax.com/cars/${encodeURIComponent(makeSlug)}/${encodeURIComponent(modelSlug)}?price=0-${priceMax}&mileage=0-${milesMax}&year=${yearMin}-${yearMax}`,
    },
    {
      site: 'Carvana',
      tag: 'Online Delivery',
      url: `https://www.carvana.com/cars/used-${encodeURIComponent(makeSlug)}-${encodeURIComponent(modelSlug)}`,
    },
  ];
}

/** Query live public automotive search results via Bing RSS for a given model + city. */
async function searchPublicListingsForModel(modelObj, { budgetMax, location }) {
  const { yearMin } = parseYearRange(modelObj.recommended_years);
  const query = `used ${yearMin} ${modelObj.make} ${modelObj.model} ${modelObj.preferred_trim || ''} for sale ${location} under $${budgetMax}`.replace(/\s+/g, ' ').trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`https://www.bing.com/search?format=rss&q=${encodeURIComponent(query)}`, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
      },
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const $ = cheerio.load(xml, { xmlMode: true });
    const hits = [];
    const seen = new Set();

    $('item').each((_, el) => {
      const title = $(el).find('title').text().trim();
      const url = $(el).find('link').text().trim();
      const desc = $(el).find('description').text().trim();
      if (!url || seen.has(url)) return;
      const source = detectAutoSource(url);
      if (!source) return;
      seen.add(url);

      const combined = `${title} ${desc}`;
      const price = extractPriceFromSnippet(combined);
      const mileage = extractMileageFromSnippet(combined);
      const yearMatch = combined.match(/\b(20[12]\d)\b/);
      hits.push({
        title,
        url,
        source,
        snippet: desc.slice(0, 220),
        year: yearMatch ? Number(yearMatch[1]) : yearMin,
        make: modelObj.make,
        model: modelObj.model,
        trim: modelObj.preferred_trim || '',
        asking_price: price,
        mileage,
        location,
        discovery_source: 'live_web_search',
      });
    });

    return hits.slice(0, 4);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/** Use Gemini with Google Search Grounding (when API key is provided) to find real live listings. */
async function searchWithGeminiGrounding(models, { budgetMax, maxMileage, location, geminiApiKey, geminiModel }) {
  if (!geminiApiKey || !geminiApiKey.trim()) return null;
  try {
    const ai = new GoogleGenAI({ apiKey: geminiApiKey.trim() });
    const modelList = models
      .map((m) => `${m.recommended_years || '2020-2024'} ${m.make} ${m.model} ${m.preferred_trim || ''}`.trim())
      .join('; ');

    const prompt = `Search for real used cars currently listed for sale near ${location} matching these models: ${modelList}.
Criteria: under $${budgetMax} asking price and under ${maxMileage} miles.
Return ONLY valid JSON (no markdown fences) matching this shape:
{
  "listings": [
    {
      "make": "Toyota",
      "model": "RAV4",
      "year": 2022,
      "trim": "Hybrid XLE",
      "asking_price": 26900,
      "mileage": 34000,
      "dealer_name": "Dealer Name",
      "location": "City, ST",
      "source": "Cars.com",
      "url": "https://...",
      "title": "2022 Toyota RAV4 Hybrid XLE",
      "snippet": "Brief factual highlight from the listing"
    }
  ]
}
Include only real listings found in search results with real URLs (up to 8 listings total).`;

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
      .filter((l) => l && l.make && l.model)
      .map((l) => ({
        ...l,
        asking_price: Number(l.asking_price || 0) || null,
        mileage: Number(l.mileage || 0) || null,
        discovery_source: 'gemini_google_search',
      }));

    return { listings, grounding_sources: groundingChunks };
  } catch {
    return null;
  }
}

/** Find suitable cars for sale across all Models in Consideration. */
export async function findListingsForModels({
  models = [],
  budgetMax = 28000,
  maxMileage = 65000,
  location = 'Austin, TX',
  radius = 75,
  taxRate = 0.0825,
  geminiApiKey = '',
  geminiModel = 'gemini-2.5-flash',
}) {
  if (!models.length) {
    return {
      engine: 'none',
      groups: [],
      error: 'Add at least one model to your Models in Consideration list first.',
    };
  }

  // Run Gemini Search Grounding (if key present) + live public search in parallel
  const [geminiResult, ...publicBatches] = await Promise.all([
    searchWithGeminiGrounding(models, { budgetMax, maxMileage, location, geminiApiKey, geminiModel }),
    ...models.slice(0, 6).map((m) => searchPublicListingsForModel(m, { budgetMax, location })),
  ]);

  const groups = models.slice(0, 6).map((m, idx) => {
    const entry = lookupCatalogEntry(m.make, m.model);
    const { yearMin, yearMax } = parseYearRange(m.recommended_years);
    const midYear = Math.round((yearMin + yearMax) / 2);
    const fair = estimateFairValue({
      year: midYear,
      make: m.make,
      model: m.model,
      mileage: Math.min(maxMileage, 38000),
      trim: m.preferred_trim || '',
    });

    const geminiMatches = (geminiResult?.listings || []).filter(
      (l) =>
        String(l.make || '').toLowerCase() === String(m.make || '').toLowerCase() &&
        String(l.model || '').toLowerCase().includes(String(m.model || '').toLowerCase().split(' ')[0])
    );

    const publicMatches = publicBatches[idx] || [];
    const seenUrls = new Set();
    const combinedListings = [];
    for (const item of [...geminiMatches, ...publicMatches]) {
      if (item.url && seenUrls.has(item.url)) continue;
      if (item.url) seenUrls.add(item.url);
      combinedListings.push(item);
    }

    const fairOtdCeiling = Math.round(fair.fair_value_mid * (1 + Number(taxRate)) + 650);

    return {
      model_id: m.id || `${m.make}-${m.model}`,
      make: m.make,
      model: m.model,
      preferred_trim: m.preferred_trim || '',
      recommended_years: m.recommended_years || `${yearMin}-${yearMax}`,
      target_price_max: Number(m.target_price_max || budgetMax),
      buying_target: {
        sweet_spot_years: m.recommended_years || `${yearMin}-${yearMax}`,
        fair_price_range: `$${fair.fair_value_low.toLocaleString()}–$${fair.fair_value_high.toLocaleString()}`,
        target_otd_ceiling: fairOtdCeiling,
        avoid_years: entry?.avoid_years || m.avoid_years || [],
        watch_out: entry?.known_notes || m.expert_note || 'Verify clean title, service history, and $0 dealer add-ons.',
        reliability_score: entry?.reliability_score || m.reliability_score || 0,
      },
      live_results: combinedListings.slice(0, 6),
      marketplace_links: buildMarketplaceLinks(m, { budgetMax, maxMileage, location, radius }),
    };
  });

  return {
    engine: geminiResult?.listings?.length ? 'gemini_google_search' : 'live_web_and_marketplaces',
    search_criteria: { budgetMax, maxMileage, location, radius },
    total_live_hits: groups.reduce((sum, g) => sum + g.live_results.length, 0),
    grounding_sources: geminiResult?.grounding_sources || [],
    groups,
  };
}
