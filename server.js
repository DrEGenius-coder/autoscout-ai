/** Express production server for AutoScout AI on Cloud Run + Firebase Admin SDK + Firestore Enterprise. */

import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { initializeApp, getApps, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

import { recommendVehicles } from './lib/catalog.js';
import { fullVehicleSafetyCheck } from './lib/nhtsa.js';
import { analyzeListing } from './lib/valuation.js';
import { calculateTcoAndLoan } from './lib/tco.js';
import {
  buildNegotiationPlan,
  compareShortlist,
  evaluateAndDraftCounter,
  runAutonomousMultiDealerArena,
} from './lib/negotiation.js';
import { parseListingText, scrapeListingUrl } from './lib/scraper.js';
import { findListingsForModels, parseHighlightedModel } from './lib/finder.js';
import { harvestDealersBatch } from './lib/dealerHarvester.js';
import { auditDealerQuote } from './lib/quoteAuditor.js';
import { calculateTradeInBreakEven, getStateAutoRules } from './lib/stateRules.js';
import { runAgentTurn } from './lib/agent.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const configPath = path.join(__dirname, 'firebase-applet-config.json');
const firebaseConfig = fs.existsSync(configPath)
  ? JSON.parse(fs.readFileSync(configPath, 'utf8'))
  : {};

let adminApp = null;
let adminAuth = null;
let adminDb = null;

try {
  if (firebaseConfig.projectId) {
    adminApp = getApps().length
      ? getApps()[0]
      : initializeApp({
          projectId: firebaseConfig.projectId,
          credential: applicationDefault(),
        });
    adminAuth = getAuth(adminApp);
    adminDb = getFirestore(adminApp, firebaseConfig.firestoreDatabaseId || 'autoscout-db');
  }
} catch (err) {
  console.warn('Firebase Admin SDK initialization deferred:', err.message);
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

/** Ensure rejected promises in Express 4 async routes never hang or crash the process. */
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Verify Firebase ID Token via Admin SDK when provided in Authorization: Bearer <idToken>. */
async function optionalVerifyUser(req, _res, next) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ') && adminAuth) {
    try {
      const token = authHeader.slice(7).trim();
      req.user = await adminAuth.verifyIdToken(token);
    } catch {
      req.user = null;
    }
  } else {
    req.user = null;
  }
  next();
}

async function requireUser(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ') || !adminAuth) {
    return res.status(401).json({ error: 'Authentication required. Sign in with Google first.' });
  }
  try {
    req.user = await adminAuth.verifyIdToken(authHeader.slice(7).trim());
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

app.use('/api', optionalVerifyUser);

// ---------------- Health & Capabilities ----------------

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    gemini_server_key: Boolean(process.env.GEMINI_API_KEY),
    twilio_server_configured: Boolean(
      process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER
    ),
    oauth_client_id: process.env.VITE_GOOGLE_CLIENT_ID || '',
  });
});

// ---------------- Listing URL Scraper & Text Extractor ----------------

app.post(
  '/api/scrape-listing',
  asyncHandler(async (req, res) => {
    const { url = '', raw_text = '', tax_rate = 0.0825 } = req.body || {};
    if (url && String(url).trim()) {
      const result = await scrapeListingUrl(url);
      if (result.ok && result.listing) {
        const analysis = analyzeListing({
          ...result.listing,
          asking_price: result.listing.asking_price || 24000,
          mileage: result.listing.mileage || 35000,
          tax_rate: Number(tax_rate),
        });
        return res.json({ ...result, analysis });
      }
      return res.status(result.blocked ? 422 : 400).json(result);
    }
    if (raw_text && String(raw_text).trim()) {
      const listing = parseListingText(raw_text);
      const analysis = analyzeListing({
        ...listing,
        asking_price: listing.asking_price || 24000,
        mileage: listing.mileage || 35000,
        tax_rate: Number(tax_rate),
      });
      return res.json({
        ok: true,
        source_site: 'Pasted Listing',
        extraction_method: 'text_parser',
        listing,
        analysis,
      });
    }
    return res.status(400).json({ ok: false, error: 'Provide either a listing URL or pasted listing text.' });
  })
);

// ---------------- Live NHTSA VIN / Recalls / Complaints ----------------

app.post(
  '/api/nhtsa/check',
  asyncHandler(async (req, res) => {
    const { vin = '', make = '', model = '', year = null } = req.body || {};
    const data = await fullVehicleSafetyCheck({ vin, make, model, year });
    res.json(data);
  })
);

// ---------------- Recommendations, Valuation, Comparison, TCO ----------------

app.post('/api/recommend', (req, res) => {
  res.json(recommendVehicles(req.body || {}));
});

app.post('/api/parse-model', (req, res) => {
  const { text = '', budget_max = 28000 } = req.body || {};
  const parsed = parseHighlightedModel(text, Number(budget_max));
  if (!parsed) return res.status(400).json({ error: 'Could not identify a car model from the highlighted text.' });
  return res.json({ ok: true, model: parsed });
});

app.post(
  '/api/find-listings',
  asyncHandler(async (req, res) => {
    const {
      models = [],
      budget_max = 28000,
      max_mileage = 65000,
      location = '',
      radius = 35,
      tax_rate = 0.0825,
      gemini_api_key = '',
      gemini_model = 'gemini-2.5-flash',
    } = req.body || {};
    const effectiveKey = String(gemini_api_key || process.env.GEMINI_API_KEY || '').trim();
    const data = await findListingsForModels({
      models,
      budgetMax: Number(budget_max),
      maxMileage: Number(max_mileage),
      location: String(location || '').trim(),
      radius: Number(radius || 35),
      taxRate: Number(tax_rate ?? 0.0825),
      geminiApiKey: effectiveKey,
      geminiModel: gemini_model,
    });
    return res.json(data);
  })
);

app.post('/api/analyze', (req, res) => {
  try {
    res.json(analyzeListing(req.body || {}));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/compare', (req, res) => {
  const { vehicles = [], profile = {} } = req.body || {};
  res.json(compareShortlist(vehicles, profile));
});

app.post('/api/tco', (req, res) => {
  res.json(calculateTcoAndLoan(req.body || {}));
});

// ---------------- Automatic Dealer Contact Harvester ($0 Cost) ----------------

app.post('/api/dealers/harvest', async (req, res) => {
  const {
    dealers = [],
    gemini_api_key = '',
    gemini_model = 'gemini-2.5-flash',
    hunter_api_key = '',
  } = req.body || {};
  if (!Array.isArray(dealers) || dealers.length === 0) {
    return res.json({ results: [] });
  }
  try {
    const effectiveGeminiKey = String(gemini_api_key || process.env.GEMINI_API_KEY || '').trim();
    const effectiveHunterKey = String(hunter_api_key || process.env.HUNTER_API_KEY || '').trim();
    const results = await harvestDealersBatch(dealers, {
      gemini_api_key: effectiveGeminiKey,
      gemini_model: String(gemini_model || 'gemini-2.5-flash'),
      hunter_api_key: effectiveHunterKey,
    });
    return res.json({ results });
  } catch (err) {
    return res.status(500).json({ error: err.message, results: [] });
  }
});

// ---------------- Buyer's Order Line-Item Quote Auditor & State Rules ----------------

app.post('/api/audit-quote', (req, res) => {
  const {
    quote_text = '',
    location = '',
    vehicle_label = 'vehicle',
    dealer_name = 'Sales Team',
    target_otd = null,
  } = req.body || {};
  if (!String(quote_text || '').trim()) {
    return res.status(400).json({ error: 'Paste a dealer quote or buyer’s order breakdown first.' });
  }
  return res.json(
    auditDealerQuote({
      quoteText: quote_text,
      stateOrLocation: location,
      vehicleLabel: vehicle_label,
      dealerName: dealer_name,
      targetOtd: target_otd,
    })
  );
});

app.get('/api/state-rules', (req, res) => {
  const loc = String(req.query.location || req.query.state || '').trim();
  const cashOffer = Number(req.query.cash_offer || 0);
  const rules = getStateAutoRules(loc);
  return res.json({
    rules,
    trade_in_breakeven: cashOffer > 0 ? calculateTradeInBreakEven({ cashOffer, stateOrLocation: loc }) : null,
  });
});

// ---------------- Autonomous & Live Copilot Negotiation ----------------

app.post('/api/negotiate/plan', (req, res) => {
  const {
    vehicle,
    competing_vehicles = [],
    tax_rate = 0.0825,
    repair_credit = 0,
    aggression = 'balanced',
    style = 'bumble_reverse_bid',
    bid_window_hours = 24,
  } = req.body || {};
  if (!vehicle) return res.status(400).json({ error: 'Vehicle is required.' });
  res.json(
    buildNegotiationPlan({
      vehicle,
      competingVehicles: competing_vehicles,
      taxRate: Number(tax_rate),
      repairCredit: Number(repair_credit),
      aggression,
      style,
      bidWindowHours: Number(bid_window_hours || 24),
    })
  );
});

app.post('/api/negotiate/autonomous', (req, res) => {
  const { vehicles = [], tax_rate = 0.0825, max_rounds = 4, aggression = 'balanced', repair_credits = {} } =
    req.body || {};
  if (!vehicles.length) return res.status(400).json({ error: 'Add at least one shortlisted vehicle first.' });
  res.json(
    runAutonomousMultiDealerArena({
      vehicles,
      taxRate: Number(tax_rate),
      maxRounds: Math.max(1, Math.min(6, Number(max_rounds))),
      aggression,
      repairCredits: repair_credits,
    })
  );
});

app.post('/api/negotiate/reply', (req, res) => {
  const { negotiation, vehicle, dealer_message, competing_quotes = [] } = req.body || {};
  if (!negotiation || !vehicle || !dealer_message) {
    return res.status(400).json({ error: 'negotiation, vehicle, and dealer_message are required.' });
  }
  res.json(
    evaluateAndDraftCounter({
      negotiation,
      vehicle,
      dealerMessage: dealer_message,
      competingQuotes: competing_quotes,
    })
  );
});

// ---------------- Real SMS Outreach (Twilio REST API) ----------------

app.post('/api/outreach/sms', requireUser, async (req, res) => {
  const {
    to,
    body,
    twilio_account_sid,
    twilio_auth_token,
    twilio_from_number,
    negotiation_id,
  } = req.body || {};

  if (!to || !body) {
    return res.status(400).json({ error: 'Recipient phone number (to) and message body are required.' });
  }

  const sid = String(twilio_account_sid || process.env.TWILIO_ACCOUNT_SID || '').trim();
  const token = String(twilio_auth_token || process.env.TWILIO_AUTH_TOKEN || '').trim();
  const from = String(twilio_from_number || process.env.TWILIO_FROM_NUMBER || '').trim();

  if (!sid || !token || !from) {
    return res.status(400).json({
      error:
        'Twilio credentials are not configured yet. Add your Twilio Account SID, Auth Token, and From Number in Outreach Settings, or use the direct mobile SMS link.',
    });
  }

  try {
    const auth = Buffer.from(`${sid}:${token}`).toString('base64');
    const form = new URLSearchParams({ To: String(to).trim(), From: from, Body: String(body).trim() });
    const twilioRes = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });
    const data = await twilioRes.json();
    if (!twilioRes.ok) {
      return res.status(twilioRes.status).json({ error: data.message || `Twilio error (${twilioRes.status})` });
    }

    // Record server-verified SMS audit entry in Firestore if negotiation_id is owned by caller
    if (negotiation_id && adminDb && req.user?.uid) {
      const ref = adminDb.collection('negotiations').doc(String(negotiation_id));
      const snap = await ref.get();
      if (snap.exists && snap.data()?.ownerId === req.user.uid) {
        const existingLog = Array.isArray(snap.data()?.outreach_log) ? snap.data().outreach_log : [];
        await ref.update({
          outreach_log: [
            ...existingLog,
            {
              channel: 'sms',
              action: 'sent_twilio',
              recipient: String(to).trim(),
              sid: data.sid,
              status: data.status || 'queued',
              timestamp: new Date().toISOString(),
            },
          ],
          updatedAt: new Date().toISOString(),
        });
      }
    }

    return res.json({ ok: true, sid: data.sid, status: data.status, to: data.to });
  } catch (err) {
    return res.status(500).json({ error: `Failed to send SMS via Twilio: ${err.message}` });
  }
});

// ---------------- Gemini AI Concierge Chat ----------------

app.post(
  '/api/chat',
  asyncHandler(async (req, res) => {
    const {
      message,
      history = [],
      profile = {},
      vehicles = [],
      considered_models = [],
      gemini_api_key = '',
      gemini_model = 'gemini-2.5-flash',
    } = req.body || {};
    if (!message || !String(message).trim()) {
      return res.status(400).json({ error: 'Message cannot be empty.' });
    }
    const effectiveKey = String(gemini_api_key || process.env.GEMINI_API_KEY || '').trim();
    const result = await runAgentTurn({
      message: String(message).trim(),
      history,
      profile,
      vehicles,
      consideredModels: considered_models,
      geminiApiKey: effectiveKey,
      geminiModel: gemini_model,
    });
    res.json(result);
  })
);

// ---------------- Static Production React Bundle ----------------

const distDir = path.join(__dirname, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// Global JSON error fallback so async route errors never hang or leak stack traces
app.use((err, _req, res, _next) => {
  const status = Number(err?.status || err?.statusCode || 500);
  res.status(status >= 400 && status < 600 ? status : 500).json({
    error: err?.message || 'Unexpected server error.',
  });
});

const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, HOST, () => {
    console.log(`AutoScout AI listening on http://localhost:${PORT}`);
  });
}

export default app;
