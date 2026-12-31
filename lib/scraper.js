/** Listing URL scraper & structured vehicle extractor (JSON-LD, OpenGraph, and text heuristics). */

import * as cheerio from 'cheerio';

const KNOWN_MAKES = [
  'Toyota', 'Honda', 'Mazda', 'Subaru', 'Lexus', 'Hyundai', 'Kia', 'Ford', 'Chevrolet',
  'Tesla', 'Nissan', 'Volkswagen', 'BMW', 'Mercedes-Benz', 'Audi', 'Volvo', 'Acura',
  'Jeep', 'GMC', 'Ram', 'Dodge', 'Porsche', 'Genesis', 'Buick', 'Cadillac', 'Rivian',
  'Mini', 'Mitsubishi', 'Infiniti', 'Lincoln', 'Chrysler', 'Land Rover',
];

const SITE_PATTERNS = [
  { name: 'Cars.com', match: /cars\.com/i },
  { name: 'Autotrader', match: /autotrader\.com/i },
  { name: 'CarGurus', match: /cargurus\.com/i },
  { name: 'Carvana', match: /carvana\.com/i },
  { name: 'CarMax', match: /carmax\.com/i },
  { name: 'Edmunds', match: /edmunds\.com/i },
  { name: 'TrueCar', match: /truecar\.com/i },
  { name: 'Craigslist', match: /craigslist\.org/i },
  { name: 'AutoTempest', match: /autotempest\.com/i },
  { name: 'Bring a Trailer', match: /bringatrailer\.com/i },
];

function detectSite(url) {
  for (const s of SITE_PATTERNS) {
    if (s.match.test(url)) return s.name;
  }
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'Listing';
  }
}

function parseIntClean(v) {
  if (v === null || v === undefined) return null;
  const n = Number(String(v).replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

function flattenJsonLd(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const item of node) flattenJsonLd(item, out);
    return out;
  }
  out.push(node);
  if (node['@graph']) flattenJsonLd(node['@graph'], out);
  if (node.mainEntity) flattenJsonLd(node.mainEntity, out);
  return out;
}

function extractTitleVehicle(title) {
  const clean = String(title || '').replace(/\s+/g, ' ').trim();
  const yearMatch = clean.match(/\b(199\d|20[0-2]\d)\b/);
  const year = yearMatch ? Number(yearMatch[1]) : null;

  let make = '';
  for (const m of KNOWN_MAKES) {
    const re = new RegExp(`\\b${m.replace('-', '[- ]?')}\\b`, 'i');
    if (re.test(clean)) {
      make = m;
      break;
    }
  }

  let model = '';
  let trim = '';
  if (make) {
    const afterMake = clean.split(new RegExp(`\\b${make.replace('-', '[- ]?')}\\b`, 'i'))[1] || '';
    const tokens = afterMake
      .replace(/[-|•–—].*$/, '')
      .replace(/\b(for sale|used|certified|pre-owned|near|in\s+[A-Z]{2})\b.*$/i, '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (tokens.length >= 1) {
      // Handle 2-word models like "Model 3", "ES 350", "RX 350", "Ioniq 5", "Bolt EV", "Grand Cherokee"
      if (
        tokens.length >= 2 &&
        (/^(model|es|rx|nx|is|ioniq|bolt|grand)$/i.test(tokens[0]) ||
          /^(ev|3|y|s|x|5|6|350|300h|450h)$/i.test(tokens[1]))
      ) {
        model = `${tokens[0]} ${tokens[1]}`.trim();
        trim = tokens.slice(2, 6).join(' ');
      } else {
        model = tokens[0];
        trim = tokens.slice(1, 5).join(' ');
      }
    }
  }

  return { year, make, model, trim };
}

/** Extract structured vehicle listing fields from raw pasted listing text or HTML text. */
export function parseListingText(rawText, listingUrl = '') {
  const text = String(rawText || '').replace(/\s+/g, ' ').trim();
  const titleParsed = extractTitleVehicle(text.slice(0, 260));

  const vinMatch = text.toUpperCase().match(/\b([A-HJ-NPR-Z0-9]{17})\b/);
  const priceMatch = text.match(/\$\s*([1-9]\d{0,2}(?:,\d{3})+|\d{4,6})\b/);
  const mileageMatch =
    text.match(/\b(\d{1,3}(?:,\d{3})+|\d{4,6})\s*(?:miles|mi\.?|odometer)\b/i) ||
    text.match(/mileage[:\s]+(\d{1,3}(?:,\d{3})+|\d{4,6})/i);
  const docMatch = text.match(/doc(?:umentation)?\s*fee[:\s]*\$?\s*(\d{2,4})/i);
  const addonsMatch = text.match(/(?:protection|appearance|prep|etching|add-?on)[^$\n]{0,40}\$\s*(\d{3,4})/i);
  const emailMatch = text.match(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i);
  const phoneMatch = text.match(/(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/);

  let titleStatus = 'clean';
  if (/\bsalvage\b/i.test(text)) titleStatus = 'salvage';
  else if (/\brebuilt\b/i.test(text)) titleStatus = 'rebuilt';
  else if (/\blemon|buyback\b/i.test(text)) titleStatus = 'lemon';

  let accidents = 0;
  if (/\b(?:2|two|multiple)\s+accidents?\b/i.test(text)) accidents = 2;
  else if (/\b(?:1|one)\s+accident|accident\s+reported\b/i.test(text) && !/no\s+accidents?/i.test(text)) accidents = 1;

  return {
    source_site: listingUrl ? detectSite(listingUrl) : 'Pasted Listing',
    listing_url: listingUrl,
    vin: vinMatch ? vinMatch[1] : '',
    year: titleParsed.year || 2022,
    make: titleParsed.make || '',
    model: titleParsed.model || '',
    trim: titleParsed.trim || '',
    asking_price: priceMatch ? parseIntClean(priceMatch[1]) : null,
    mileage: mileageMatch ? parseIntClean(mileageMatch[1]) : null,
    title_status: titleStatus,
    accidents,
    doc_fee: docMatch ? parseIntClean(docMatch[1]) : 499,
    addons_fee: addonsMatch ? parseIntClean(addonsMatch[1]) : 0,
    dealer_email: emailMatch ? emailMatch[0] : '',
    dealer_phone: phoneMatch ? phoneMatch[0] : '',
    listing_text: text.slice(0, 1200),
  };
}

/**
 * Fetch and parse a vehicle listing URL using JSON-LD Vehicle/Car/Product schema,
 * OpenGraph meta tags, and page text heuristics. Never bypasses bot gates or CAPTCHAs.
 */
export async function scrapeListingUrl(rawUrl) {
  let parsedUrl;
  try {
    parsedUrl = new URL(String(rawUrl || '').trim());
    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      throw new Error('URL must begin with http:// or https://');
    }
  } catch (err) {
    return { ok: false, error: `Invalid listing URL: ${err.message}` };
  }

  // Block private, loopback, and cloud metadata SSRF targets
  const host = parsedUrl.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === 'metadata.google.internal' ||
    host.endsWith('.internal') ||
    host.endsWith('.local') ||
    host.startsWith('10.') ||
    host.startsWith('127.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    /^(?:fc|fd|fe80:)/i.test(host)
  ) {
    return { ok: false, error: 'Private or local network URLs cannot be scraped.' };
  }

  const siteName = detectSite(parsedUrl.toString());
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);

  let html = '';
  try {
    const res = await fetch(parsedUrl.toString(), {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
    if (res.status === 403 || res.status === 429 || res.status === 503) {
      return {
        ok: false,
        blocked: true,
        source_site: siteName,
        error: `${siteName} blocked automated scraping (HTTP ${res.status} anti-bot protection). Paste the listing text below for instant structured extraction instead.`,
      };
    }
    if (!res.ok) {
      return { ok: false, source_site: siteName, error: `Could not fetch ${siteName} (HTTP ${res.status}).` };
    }
    html = await res.text();
  } catch (err) {
    return {
      ok: false,
      source_site: siteName,
      error: `Failed to fetch listing from ${siteName}: ${err.message}`,
    };
  } finally {
    clearTimeout(timer);
  }

  // Detect CAPTCHA / anti-bot HTML pages and refuse gracefully
  if (/(cf-challenge|captcha|verify you are human|perimeterx|datadome|access denied)/i.test(html.slice(0, 6000))) {
    return {
      ok: false,
      blocked: true,
      source_site: siteName,
      error: `${siteName} presented a bot-verification page. Copy and paste the listing text into the Instant Text Extractor instead.`,
    };
  }

  const $ = cheerio.load(html);
  const jsonLdNodes = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const parsed = JSON.parse($(el).text());
      flattenJsonLd(parsed, jsonLdNodes);
    } catch {
      // ignore malformed ld+json
    }
  });

  const vehicleNode = jsonLdNodes.find((n) => {
    const t = Array.isArray(n['@type']) ? n['@type'].join(' ') : String(n['@type'] || '');
    return /(Car|Vehicle|MotorizedBicycle|Product|Offer)/i.test(t);
  });

  const ogTitle = $('meta[property="og:title"]').attr('content') || $('title').text() || '';
  const ogDesc =
    $('meta[property="og:description"]').attr('content') ||
    $('meta[name="description"]').attr('content') ||
    '';
  const bodySnippet = $('body').text().replace(/\s+/g, ' ').trim().slice(0, 5000);
  const fallback = parseListingText(`${ogTitle} ${ogDesc} ${bodySnippet}`, parsedUrl.toString());

  let year = fallback.year;
  let make = fallback.make;
  let model = fallback.model;
  let trim = fallback.trim;
  let vin = fallback.vin;
  let asking_price = fallback.asking_price;
  let mileage = fallback.mileage;
  let dealer_name = '';
  let dealer_email = fallback.dealer_email;
  let dealer_phone = fallback.dealer_phone;
  let location = '';
  let extraction_method = 'html_meta_heuristics';

  if (vehicleNode) {
    extraction_method = 'json_ld_structured';
    const titleGuess = extractTitleVehicle(vehicleNode.name || ogTitle);
    year = parseIntClean(vehicleNode.vehicleModelDate || vehicleNode.modelDate) || titleGuess.year || year;
    const rawBrand =
      typeof vehicleNode.brand === 'object'
        ? vehicleNode.brand?.name
        : vehicleNode.brand || vehicleNode.manufacturer?.name;
    make = rawBrand || titleGuess.make || make;
    model = vehicleNode.model || titleGuess.model || model;
    trim = vehicleNode.vehicleConfiguration || titleGuess.trim || trim;
    vin = vehicleNode.vehicleIdentificationNumber || vehicleNode.vin || vin;

    const odo = vehicleNode.mileageFromOdometer;
    const odoVal = typeof odo === 'object' ? odo?.value : odo;
    mileage = parseIntClean(odoVal) || mileage;

    const offer = Array.isArray(vehicleNode.offers) ? vehicleNode.offers[0] : vehicleNode.offers;
    if (offer) {
      asking_price = parseIntClean(offer.price || offer.lowPrice) || asking_price;
      const seller = offer.seller || vehicleNode.seller;
      if (seller && typeof seller === 'object') {
        dealer_name = seller.name || dealer_name;
        dealer_phone = seller.telephone || dealer_phone;
        dealer_email = seller.email || dealer_email;
        if (seller.address && typeof seller.address === 'object') {
          location = [seller.address.addressLocality, seller.address.addressRegion]
            .filter(Boolean)
            .join(', ');
        }
      }
    }
  }

  // Fallback OpenGraph price & dealer
  const ogPrice = parseIntClean(
    $('meta[property="product:price:amount"]').attr('content') ||
      $('meta[property="og:price:amount"]').attr('content')
  );
  if (!asking_price && ogPrice) asking_price = ogPrice;
  if (!dealer_name) {
    const rawSiteMeta = ($('meta[property="og:site_name"]').attr('content') || '').trim();
    if (/^craigslist$/i.test(rawSiteMeta) || siteName === 'Craigslist') {
      dealer_name = 'Craigslist Seller';
    } else {
      dealer_name = rawSiteMeta || (siteName !== 'Listing' ? `${siteName} Seller` : 'Online Dealer');
    }
  }

  return {
    ok: true,
    source_site: siteName,
    extraction_method,
    listing: {
      listing_url: parsedUrl.toString(),
      vin: String(vin || '').trim().toUpperCase(),
      year: year || 2022,
      make: make || '',
      model: model || '',
      trim: trim || '',
      asking_price: asking_price || 0,
      mileage: mileage || 0,
      title_status: fallback.title_status,
      accidents: fallback.accidents,
      dealer_name,
      dealer_email,
      dealer_phone,
      location,
      doc_fee: fallback.doc_fee,
      addons_fee: fallback.addons_fee,
      listing_text: `${ogTitle}\n${ogDesc}`.trim().slice(0, 1000) || fallback.listing_text,
    },
  };
}
