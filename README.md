# AutoScout AI — Used Car Buying & Autonomous Negotiation Agent

A full-stack AI agent built with **Google Gemini (`@google/genai`)**, **Node.js (Express)**, **React (Vite)**, **Firebase Authentication**, **Cloud Firestore**, and **Google Cloud Run** to help you research, scrape, inspect, compare, and autonomously negotiate a used car purchase — including real **Gmail** and **SMS** dealer outreach.

## Key Capabilities

1. **AI Buying Concierge (`@google/genai`)** — Multi-turn Gemini agent with native function calling over 6 automotive tools (recommendations, URL scraping, live NHTSA VIN/recall checks, shortlist comparison, TCO modeling, and autonomous negotiation) plus a local deterministic fallback mode.
2. **Listing URL Scraper & Instant Text Extractor** — Extracts Year, Make, Model, Trim, Asking Price, Mileage, VIN, Dealer Email/Phone, and fee disclosures from Cars.com, Autotrader, CarGurus, CarMax, Carvana, Edmunds, Craigslist, and dealership pages via JSON-LD, OpenGraph, and structured text parsing.
3. **Live U.S. DOT NHTSA Safety Checks** — Decodes 17-character VINs (`vpic.nhtsa.dot.gov`) and retrieves official open safety recalls and consumer complaint trends (`api.nhtsa.gov`).
4. **Fair-Price, OTD & Red-Flag Analyzer** — Scores listings (0–100), breaks down itemized Out-The-Door (OTD) costs, and flags salvage/rebuilt titles, inflated doc fees, mandatory dealer add-ons, and high-risk phrasing.
5. **Autonomous Multi-Dealer Negotiation Arena + Live Copilot** — Pits shortlisted dealers against each other simultaneously across rounds, stripping bogus add-ons, cross-leveraging competing OTD quotes, enforcing walk-away ceilings, and copiloting pasted real dealer replies.
6. **Real Gmail Draft/Send & SMS Outreach** — Authorizes your Google account via client-side Google Identity Services (narrow `gmail.compose` & `gmail.send` scopes) to save real Gmail drafts or send real negotiation emails, plus optional Twilio SMS delivery and mobile `sms:` handoff — always gated behind an explicit confirmation dialog.
7. **Total Cost of Ownership (TCO) & Financing Lab** — Projects 3/5/7-year depreciation, fuel/charging, insurance, maintenance, cost-per-mile, and Credit Union pre-approval savings vs. dealer APR markups.
8. **Pre-Purchase Inspection (PPI) Tracker** — Powertrain-aware (Gas / Hybrid / EV) inspection checklist whose flagged defects automatically feed repair credits into negotiation plans.

## Running Locally

```bash
cp .env.example .env
# Optional: configure GEMINI_API_KEY, VITE_GOOGLE_CLIENT_ID, and TWILIO_* in .env
npm install
npm run build
npm start
```

Run tests:
```bash
npm test
```
