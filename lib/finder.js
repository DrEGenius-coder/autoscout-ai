/**
 * Zero-Cost ($0 API bills) Nationwide Multi-Source Live Car Finder:
 * Searches real, unblocked public vehicle inventory feeds simultaneously for any US ZIP code:
 * 1. TrueCar Dealers — real franchise & independent local dealerships with exact distance, VIN,
 *    dealer name, 1-owner/accident history, days-on-lot, key features, and photos.
 * 2. Carvana — live nationwide & local-hub inventory with $0 free delivery, real VINs, KBB value,
 *    and photos.
 * 3. Craigslist Local — real local private sellers & independent dealers mapped via Zippopotam.us
 *    coordinates and strictly filtered to <= radius miles.
 *
 * Scores every discovered vehicle immediately with Fair Market Value, Deal Score, Est. OTD,
 * Target OTD, and IIHS Safety Awards so buyers can compare & launch negotiation right inside the app.
 */

import { getModelGuide, lookupCatalogEntry, VEHICLE_CATALOG } from './catalog.js';
import { analyzeListing, estimateFairValue } from './valuation.js';
import { getStateAutoRules } from './stateRules.js';

// In-memory caches (bounded to prevent memory growth on long-lived Cloud Run containers)
const zipCache = new Map();
const searchResultCache = new Map();
const MAX_ZIP_CACHE = 400;
const CACHE_TTL_MS = 5 * 60 * 1000;
let craigslistAreasCache = null;

function setZipCache(key, value) {
  if (zipCache.size >= MAX_ZIP_CACHE) {
    const oldest = zipCache.keys().next().value;
    if (oldest !== undefined) zipCache.delete(oldest);
  }
  zipCache.set(key, value);
}

const SIMPLE_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36';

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

/** Normalize make/model slugs for TrueCar & Carvana so models like "Volkswagen GTI" or "Lexus ES 350" resolve cleanly. */
export function normalizeModelForSources(make = '', model = '') {
  const mk = String(make || '').trim();
  const md = String(model || '').trim();
  const key = `${mk.toLowerCase()}::${md.toLowerCase()}`;

  const SPECIAL = {
    'volkswagen::gti': { truecarMake: 'volkswagen', truecarModel: 'golf-gti', carvanaMake: 'Volkswagen', carvanaModel: 'Golf GTI' },
    'volkswagen::golf gti': { truecarMake: 'volkswagen', truecarModel: 'golf-gti', carvanaMake: 'Volkswagen', carvanaModel: 'Golf GTI' },
    'lexus::es 350': { truecarMake: 'lexus', truecarModel: 'es', carvanaMake: 'Lexus', carvanaModel: 'ES' },
    'chevrolet::bolt ev': { truecarMake: 'chevrolet', truecarModel: 'bolt-ev', carvanaMake: 'Chevrolet', carvanaModel: 'Bolt EV' },
    'hyundai::ioniq 5': { truecarMake: 'hyundai', truecarModel: 'ioniq-5', carvanaMake: 'Hyundai', carvanaModel: 'IONIQ 5' },
    'tesla::model 3': { truecarMake: 'tesla', truecarModel: 'model-3', carvanaMake: 'Tesla', carvanaModel: 'Model 3' },
    'honda::cr-v': { truecarMake: 'honda', truecarModel: 'cr-v', carvanaMake: 'Honda', carvanaModel: 'CR-V' },
    'mazda::cx-5': { truecarMake: 'mazda', truecarModel: 'cx-5', carvanaMake: 'Mazda', carvanaModel: 'CX-5' },
    'mazda::cx-30': { truecarMake: 'mazda', truecarModel: 'cx-30', carvanaMake: 'Mazda', carvanaModel: 'CX-30' },
    'mazda::cx-50': { truecarMake: 'mazda', truecarModel: 'cx-50', carvanaMake: 'Mazda', carvanaModel: 'CX-50' },
    'mazda::mazda3': { truecarMake: 'mazda', truecarModel: 'mazda3', carvanaMake: 'Mazda', carvanaModel: 'Mazda3' },
  };

  if (SPECIAL[key]) return SPECIAL[key];
  return {
    truecarMake: slugify(mk),
    truecarModel: slugify(md),
    carvanaMake: mk,
    carvanaModel: md,
  };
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
          setZipCache(zip, resolved);
          return resolved;
        }
      }
    } catch {
      // fall through
    }
    return { zip, city: '', state: '', label: `ZIP ${zip}`, lat: null, lon: null };
  }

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
          setZipCache(cacheKey, resolved);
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

/** 1. TrueCar Live Franchise & Independent Local Dealerships ($0 API cost). */
async function searchTrueCarForModel(modelObj, loc, { budgetMax, maxMileage, radius }) {
  const { truecarMake, truecarModel } = normalizeModelForSources(modelObj.make, modelObj.model);
  if (!truecarMake || !truecarModel) return [];

  const maxRadius = Math.max(15, Number(radius || 35));
  const priceCap = Math.round(Number(budgetMax || 35000));
  const milesCap = Number(maxMileage || 75000);
  const locSlug =
    loc.city && loc.state
      ? `location-${slugify(loc.city)}-${loc.state.toLowerCase()}`
      : loc.zip
      ? `location-${loc.zip}`
      : '';
  if (!locSlug) return [];

  const url = `https://www.truecar.com/used-cars-for-sale/listings/${encodeURIComponent(truecarMake)}/${encodeURIComponent(truecarModel)}/${locSlug}/?searchRadius=${maxRadius}&maxPrice=${priceCap}`;

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': SIMPLE_UA },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const html = await res.text();
    const nextMatch = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i);
    if (!nextMatch) return [];

    const parsed = JSON.parse(nextMatch[1]);
    const apollo = parsed?.props?.pageProps?.__APOLLO_STATE__ || {};
    const rawListings = Object.values(apollo).filter((v) => v && v.__typename === 'ConsumerSummaryListing');

    const results = [];
    for (const item of rawListings) {
      const v = item.vehicle || {};
      const det = v.details || {};
      const price = Math.round(Number(item.pricing?.listPrice || item.pricing?.offerPrice || 0));
      const mileage = Number(v.mileage || det.mileage || 0);
      const distRaw = det.dealerDistanceMiles;
      const dist = Number.isFinite(Number(distRaw)) ? Math.round(Number(distRaw)) : null;

      if (!price || price < 3500 || price > priceCap * 1.03) continue;
      if (mileage > 0 && mileage > milesCap * 1.12) continue;
      if (dist !== null && dist > maxRadius) continue;

      const dealership = item.dealership?.__ref ? apollo[item.dealership.__ref] : null;
      const dealerName = dealership?.name || 'Local Franchise Dealer';
      const city = det.dealerCity || dealership?.location?.geolocation?.city || loc.city || '';
      const state = det.dealerState || dealership?.location?.geolocation?.state || loc.state || '';
      const locationLabel = city && state ? `${city}, ${state}` : loc.label;

      const imgConn = Object.entries(item).find(([k]) => k.startsWith('galleryImages'))?.[1];
      const imageUrl = imgConn?.edges?.[0]?.node?.url || '';

      const vin = String(v.vin || det.vin || '').toUpperCase();
      const drive = det.driveTypeAcronym || '';
      const trimBase = v.style?.trimName || v.style?.name || '';
      const trim = [trimBase, drive && !trimBase.toUpperCase().includes(drive) ? drive : '']
        .filter(Boolean)
        .join(' ');

      const hist = item.conditionHistory || {};
      const listedAtMs = det.listedAt ? Date.parse(det.listedAt) : NaN;
      const daysOnLot = Number.isFinite(listedAtMs)
        ? Math.max(1, Math.min(240, Math.round((Date.now() - listedAtMs) / 86400000)))
        : 24;

      const features = Array.isArray(v.keyFeatures)
        ? v.keyFeatures.slice(0, 4)
        : Array.isArray(det.keyFeatures)
        ? det.keyFeatures.slice(0, 4).map((f) => f.name).filter(Boolean)
        : [];

      const year = Number(v.year || 2022);
      const make = v.make?.name || modelObj.make;
      const model = v.model?.name || modelObj.model;

      results.push({
        id: `tc_${vin || Math.random().toString(36).slice(2, 9)}`,
        source: 'TrueCar Dealers',
        seller_type: 'dealer',
        dealer_name: dealerName,
        dealer_email: '',
        dealer_phone: '',
        no_extra_dealer_fees: Boolean(item.noExtraDealerFees),
        title: `${year} ${make} ${model} ${trim}`.trim(),
        year,
        make,
        model,
        trim,
        asking_price: price,
        mileage,
        location: locationLabel,
        distance_miles: dist,
        days_on_lot: daysOnLot,
        accidents: Number.isFinite(Number(hist.accidentCount)) ? Number(hist.accidentCount) : 0,
        owners: Number.isFinite(Number(hist.ownerCount)) ? Number(hist.ownerCount) : 1,
        title_status: hist.isCleanTitle === false ? 'branded' : 'clean',
        key_features: features,
        image_url: imageUrl,
        url: vin ? `https://www.truecar.com/used-cars-for-sale/listing/${vin}/` : url,
        vin,
        snippet: [
          dealerName,
          dist !== null ? `${dist} mi` : '',
          hist.ownerCount === 1 ? '1-Owner' : '',
          hist.accidentCount === 0 ? '0 Accidents' : hist.accidentCount > 0 ? `${hist.accidentCount} Accident(s)` : '',
        ]
          .filter(Boolean)
          .join(' · '),
        discovery_source: 'truecar_live',
      });
    }

    return results.slice(0, 8);
  } catch {
    return [];
  }
}

/** 2. Carvana Live Inventory API ($0 API cost, filtered to $0 free local delivery / local hub). */
async function searchCarvanaForModel(modelObj, loc, { budgetMax, maxMileage }) {
  const { carvanaMake, carvanaModel } = normalizeModelForSources(modelObj.make, modelObj.model);
  if (!carvanaMake || !carvanaModel) return [];

  const priceCap = Math.round(Number(budgetMax || 35000));
  const milesCap = Number(maxMileage || 75000);
  const { yearMin } = parseYearRange(modelObj.recommended_years);

  try {
    const res = await fetch('https://apik.carvana.io/merch/search/api/v2/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': SIMPLE_UA,
        Accept: 'application/json',
      },
      body: JSON.stringify({
        pagination: { page: 1, pageSize: 6 },
        filters: {
          makes: [{ name: carvanaMake, parentModels: [{ name: carvanaModel }] }],
          price: { max: priceCap },
          mileage: { max: milesCap },
          year: { min: Math.max(2017, yearMin - 1), max: 2026 },
          freeDelivery: true,
        },
        ...(loc.zip ? { zip5: loc.zip } : {}),
      }),
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const vehicles = data?.inventory?.vehicles || [];

    const results = [];
    for (const v of vehicles) {
      const price = Math.round(Number(v.price?.total || 0));
      const transport = Math.round(Number(v.price?.transportCost || 0));
      const mileage = Number(v.mileage || 0);
      if (!price || price < 3500 || price > priceCap * 1.03) continue;
      if (transport > 0) continue; // Only include $0 free local delivery / local hub cars!

      const vin = String(v.vin || '').toUpperCase();
      const stock = v.stockNumber || '';
      const year = Number(v.year || 2022);
      const make = titleCase(v.make || modelObj.make);
      const model = v.model || modelObj.model;
      const trim = v.trim && v.trim.toLowerCase() !== 'base' ? v.trim : v.kbbTrim || '';
      const localHubDist = Number.isFinite(Number(v.drivingMiles)) && Number(v.drivingMiles) <= 60 ? Math.round(Number(v.drivingMiles)) : 0;

      results.push({
        id: `cv_${stock || vin || Math.random().toString(36).slice(2, 9)}`,
        source: 'Carvana',
        seller_type: 'dealer',
        dealer_name: 'Carvana (Free Local Delivery)',
        dealer_email: '',
        dealer_phone: '',
        title: `${year} ${make} ${model} ${trim}`.trim(),
        year,
        make,
        model,
        trim,
        asking_price: price,
        mileage,
        location: loc.city && loc.state ? `${loc.city}, ${loc.state} ($0 Delivery)` : `${loc.label} ($0 Delivery)`,
        distance_miles: localHubDist,
        days_on_lot: 14,
        accidents: 0,
        owners: 1,
        title_status: 'clean',
        key_features: ['Free Local Delivery', '7-Day Money-Back Guarantee'],
        image_url: v.standardizedHero || '',
        url: stock ? `https://www.carvana.com/vehicle/${stock}` : 'https://www.carvana.com',
        vin,
        snippet: `Carvana · $0 Shipping to ${loc.zip || loc.city || 'your area'}${v.price?.kbbValue ? ` · KBB $${Number(v.price.kbbValue).toLocaleString()}` : ''}`,
        discovery_source: 'carvana_live',
      });
    }

    return results.slice(0, 5);
  } catch {
    return [];
  }
}

/** Load and cache Craigslist US metro areas so ANY US ZIP maps to its nearest local AreaID(s). */
async function getCraigslistUsAreas() {
  if (craigslistAreasCache) return craigslistAreasCache;
  try {
    const res = await fetch('https://reference.craigslist.org/Areas', {
      headers: { 'User-Agent': SIMPLE_UA },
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

async function findNearestCraigslistAreas(lat, lon, count = 1) {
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
function parseCraigslistSapiItem(item, modelObj, loc, areaState, sellerType = 'dealer') {
  if (!Array.isArray(item) || item.length < 6) return null;
  const price = Number(item[3] || 0);
  const title = String(item[item.length - 1] || '').trim();
  if (!title || price < 3500 || SPAM_TITLE_RE.test(title)) return null;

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

  let imageUrl = '';
  if (imgTuple && imgTuple.length >= 2) {
    const rawImg = String(imgTuple[1] || '').replace(/^\d+:/, '');
    if (rawImg) imageUrl = `https://images.craigslist.org/${rawImg}_600x450.jpg`;
  }

  const slugCityMatch = slug.match(/^([a-z-]+?)-(?:199\d|20[0-2]\d)/i);
  const appendState = areaState && (distanceMiles === null || distanceMiles <= 55);
  const cityLabel = slugCityMatch
    ? `${titleCase(slugCityMatch[1])}${appendState ? `, ${areaState}` : ''}`
    : loc.label;

  const yearMatch = title.match(/\b(20[0-2]\d)\b/);
  const year = yearMatch ? Number(yearMatch[1]) : parseYearRange(modelObj.recommended_years).yearMin;

  const modelRe = new RegExp(`\\b${modelObj.model.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'i');
  const afterModel = modelRe.test(title) ? title.split(modelRe)[1] || '' : '';
  const trim = afterModel
    .replace(/\b(\d{1,3},?\d{3}\s*miles?|\d+k\s*mi|clean title|one owner|1 owner|low miles|for sale).*$/i, '')
    .replace(/[^a-zA-Z0-9\s/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 38);

  const isPrivate = sellerType === 'private';
  return {
    id: `cl_${code || Math.random().toString(36).slice(2, 9)}`,
    source: isPrivate ? 'Private Party (CL)' : 'Craigslist Local',
    seller_type: isPrivate ? 'private' : 'dealer',
    dealer_name: isPrivate ? `Private Seller (${cityLabel})` : `Local Listing (${cityLabel})`,
    title,
    year,
    make: modelObj.make,
    model: modelObj.model,
    trim: trim || modelObj.preferred_trim || '',
    asking_price: price,
    mileage,
    location: cityLabel,
    distance_miles: distanceMiles,
    days_on_lot: 18,
    accidents: 0,
    owners: 1,
    title_status: 'clean',
    key_features: [],
    image_url: imageUrl,
    url,
    vin: '',
    snippet: `${isPrivate ? 'Private Owner · $0 Dealer Fees' : cityLabel}${distanceMiles !== null ? ` · ${distanceMiles} mi away` : ''}${mileage ? ` · ${mileage.toLocaleString()} mi` : ''}`,
    discovery_source: isPrivate ? 'craigslist_private' : 'craigslist_live',
  };
}

/** 3. Craigslist Private Owners (cto) + Local Dealers (ctd) ($0 API cost, strictly filtered to <= radius miles). */
async function searchCraigslistForModel(modelObj, loc, { budgetMax, maxMileage, radius }) {
  if (!loc.lat || !loc.lon) return [];
  const areas = await findNearestCraigslistAreas(loc.lat, loc.lon, 1);
  if (!areas.length) return [];
  const area = areas[0];
  const { yearMin } = parseYearRange(modelObj.recommended_years);
  const priceCap = Math.round(Number(budgetMax || 35000));
  const maxRadius = Math.max(15, Number(radius || 35));

  async function fetchSegment(searchPath, sellerType, limit) {
    const params = new URLSearchParams({
      batch: `${area.areaId}-0-360-0-0`,
      cc: 'US',
      lang: 'en',
      searchPath,
      auto_make_model: `${modelObj.make} ${modelObj.model}`.toLowerCase(),
      min_price: '4500',
      max_price: String(priceCap),
      min_auto_year: String(Math.max(2016, yearMin - 1)),
      max_auto_miles: String(Math.max(Number(maxMileage || 65000), 90000)),
    });
    if (loc.zip) {
      params.set('postal', loc.zip);
      params.set('search_distance', String(maxRadius));
    }

    try {
      const res = await fetch(`https://sapi.craigslist.org/web/v8/postings/search/full?${params}`, {
        headers: { 'User-Agent': SIMPLE_UA },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return [];
      const data = await res.json();
      const rawItems = data?.data?.items || [];

      const deduped = [];
      const seen = new Set();
      for (const raw of rawItems) {
        const parsed = parseCraigslistSapiItem(raw, modelObj, loc, area.state, sellerType);
        if (!parsed) continue;
        if (parsed.distance_miles !== null && parsed.distance_miles > maxRadius) continue;
        if (parsed.mileage > 0 && parsed.mileage > Number(maxMileage || 65000) * 1.15) continue;
        const dedupKey = `${parsed.title.toLowerCase().slice(0, 34)}::${parsed.asking_price}::${parsed.mileage}`;
        if (seen.has(dedupKey)) continue;
        seen.add(dedupKey);
        deduped.push(parsed);
      }
      return deduped.slice(0, limit);
    } catch {
      return [];
    }
  }

  const [privateHits, dealerHits] = await Promise.all([
    fetchSegment('cto', 'private', 4),
    fetchSegment('ctd', 'dealer', 3),
  ]);
  return [...privateHits, ...dealerHits];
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
        preferred_trim: lower.includes('hybrid') ? 'Hybrid' : lower.includes('turbo') ? '2.5 Turbo' : '',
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

/** Build pre-filtered marketplace reference URLs using the user's exact ZIP. */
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

/** Compute live local market median price normalized to a specific listing's year & mileage. */
function computeLiveMarketCompMid(target, peerListings = []) {
  const validPeers = (peerListings || []).filter(
    (p) => Number(p?.asking_price) >= 3500 && Number(p?.year) >= 2010 && p.title_status !== 'branded'
  );
  if (validPeers.length < 2) return null;

  const targetYear = Number(target.year || 2022);
  const targetMiles = Number(target.mileage || 40000);
  const normalized = validPeers
    .map((p) => {
      const yrDiff = targetYear - Number(p.year || targetYear);
      const miDiff = targetMiles - Number(p.mileage || targetMiles);
      // Adjust peer price for year (~$1,650/yr) and mileage (~$0.09/mi) differences
      const adj = Number(p.asking_price) + yrDiff * 1650 - miDiff * 0.09;
      return Math.max(3500, Math.round(adj));
    })
    .sort((a, b) => a - b);

  const midIdx = Math.floor(normalized.length / 2);
  return normalized.length % 2 === 1
    ? normalized[midIdx]
    : Math.round((normalized[midIdx - 1] + normalized[midIdx]) / 2);
}

/** Score a discovered listing using live local market comps + exact state tax/doc-fee rules. */
function enrichDiscoveredListing(hit, { stateRules, taxRateOverride = null, marketCompMid = null } = {}) {
  const rules = stateRules || getStateAutoRules(hit.location || '');
  const effTaxRate =
    rules.code ? rules.tax_rate : taxRateOverride !== null ? Number(taxRateOverride) : rules.tax_rate;
  const effDocFee =
    hit.source === 'Carvana' || hit.seller_type === 'private' ? 0 : rules.typical_doc_fee;

  const analysis = analyzeListing({
    year: hit.year || 2022,
    make: hit.make,
    model: hit.model,
    trim: hit.trim || '',
    asking_price: Number(hit.asking_price || 24000),
    mileage: Number(hit.mileage || 45000),
    title_status: hit.title_status || 'clean',
    accidents: Number(hit.accidents || 0),
    owners: Number(hit.owners || 1),
    days_on_lot: Number(hit.days_on_lot || 21),
    seller_type: hit.seller_type || 'dealer',
    dealer_name: hit.dealer_name || '',
    source: hit.source || '',
    location: hit.location || '',
    state_code: rules.code || '',
    market_comp_mid: marketCompMid,
    no_extra_dealer_fees: Boolean(hit.no_extra_dealer_fees),
    doc_fee: effDocFee,
    addons_fee: 0,
    tax_rate: effTaxRate,
    listing_text: hit.title || '',
  });
  const guide = getModelGuide(hit.make, hit.model);
  return {
    ...hit,
    doc_fee: effDocFee,
    is_no_haggle: Boolean(analysis.is_no_haggle),
    is_private_party: Boolean(analysis.is_private_party),
    market_calibrated: Boolean(analysis.market_calibrated),
    dealer_reputation: analysis.dealer_reputation,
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

/**
 * Search across ALL live $0-cost inventory sources (TrueCar Dealers + Carvana + Craigslist Local)
 * in parallel for every Model in Consideration around the user's resolved ZIP/City.
 */
export async function findListingsForModels({
  models = [],
  budgetMax = 28000,
  maxMileage = 65000,
  location = '',
  radius = 35,
  taxRate = null,
}) {
  if (!models.length) {
    return {
      engine: 'none',
      resolved_location: await resolveLocation(location),
      listings: [],
      groups: [],
      source_counts: {},
      error: 'Add at least one model to your Models in Consideration list first.',
    };
  }

  const effectiveRadius = Math.max(15, Number(radius || 35));
  const loc = await resolveLocation(location);
  const stateRules = getStateAutoRules(loc.state || loc.label || location);
  const effectiveTaxRate = stateRules.code ? stateRules.tax_rate : Number(taxRate ?? 0.0725);
  const sliced = models.slice(0, 6);

  // Check 5-minute in-memory cache (zero cost & instant repeat filtering)
  const cacheKey = JSON.stringify({
    m: sliced.map((x) => `${x.make}:${x.model}`).sort(),
    loc: loc.zip || loc.label,
    b: Number(budgetMax),
    mi: Number(maxMileage),
    r: effectiveRadius,
  });
  const cached = searchResultCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.data;
  }

  // Search TrueCar Franchise Dealers + Carvana ($0 Delivery) + Craigslist Local in parallel!
  const perModelBatches = await Promise.all(
    sliced.map(async (m) => {
      const [truecarHits, carvanaHits, craigslistHits] = await Promise.all([
        searchTrueCarForModel(m, loc, { budgetMax, maxMileage, radius: effectiveRadius }),
        searchCarvanaForModel(m, loc, { budgetMax, maxMileage, radius: effectiveRadius }),
        searchCraigslistForModel(m, loc, { budgetMax, maxMileage, radius: effectiveRadius }),
      ]);
      return { truecarHits, carvanaHits, craigslistHits };
    })
  );

  const allListings = [];
  const seenVins = new Set();
  const seenUrls = new Set();
  const sourceCounts = {};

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

    const { truecarHits, carvanaHits, craigslistHits } = perModelBatches[idx];
    const combinedRaw = [
      ...filterListingsByRadius(truecarHits, effectiveRadius),
      ...carvanaHits,
      ...filterListingsByRadius(craigslistHits, effectiveRadius),
    ];

    const modelListings = [];
    for (const raw of combinedRaw) {
      if (raw.vin && seenVins.has(raw.vin)) continue;
      if (raw.url && seenUrls.has(raw.url)) continue;
      if (raw.vin) seenVins.add(raw.vin);
      if (raw.url) seenUrls.add(raw.url);

      const marketCompMid = computeLiveMarketCompMid(raw, combinedRaw);
      const enriched = enrichDiscoveredListing(raw, {
        stateRules,
        taxRateOverride: effectiveTaxRate,
        marketCompMid,
      });
      modelListings.push(enriched);
      allListings.push(enriched);
      sourceCounts[enriched.source] = (sourceCounts[enriched.source] || 0) + 1;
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
        target_otd_ceiling: Math.round(fair.fair_value_mid * (1 + effectiveTaxRate) + stateRules.typical_doc_fee + 385),
        avoid_years: entry?.avoid_years || m.avoid_years || [],
        watch_out: entry?.known_notes || m.expert_note || 'Verify clean title, service history, and $0 add-ons.',
        reliability_score: entry?.reliability_score || m.reliability_score || 0,
        safety_award: guide.safety_awards?.iihs || '',
        best_trim_pick: guide.major_reviews?.best_trim_pick || '',
      },
      count: modelListings.length,
    };
  });

  // Sort unified multi-source board by Deal Score descending, then closest distance
  allListings.sort((a, b) => b.deal_score - a.deal_score || (a.distance_miles ?? 999) - (b.distance_miles ?? 999));

  const sourcesSearched = ['TrueCar Dealers', 'Carvana', 'Private Party (CL)', 'Craigslist Local'];

  const payload = {
    engine: 'multi_source_live_free',
    sources_searched: sourcesSearched,
    source_counts: sourceCounts,
    resolved_location: loc,
    state_rules: stateRules,
    search_criteria: { budgetMax, maxMileage, location: loc.label, radius: effectiveRadius },
    total_live_hits: allListings.length,
    listings: allListings,
    groups,
  };

  // Cache for 5 minutes (cap cache size at 50 entries)
  if (searchResultCache.size > 50) {
    const oldest = searchResultCache.keys().next().value;
    searchResultCache.delete(oldest);
  }
  searchResultCache.set(cacheKey, { ts: Date.now(), data: payload });

  return payload;
}
