/** Google Gemini (@google/genai) multi-tool AI agent with local tool-router fallback. */

import { GoogleGenAI, Type } from '@google/genai';
import { recommendVehicles, VEHICLE_CATALOG } from './catalog.js';
import { fullVehicleSafetyCheck } from './nhtsa.js';
import { analyzeListing } from './valuation.js';
import { calculateTcoAndLoan } from './tco.js';
import { buildInspectionChecklist } from './inspection.js';
import { compareShortlist, runAutonomousMultiDealerArena } from './negotiation.js';
import { scrapeListingUrl } from './scraper.js';
import { parseHighlightedModel } from './finder.js';

function detectModelsInText(text = '', budgetMax = 28000) {
  const low = String(text || '').toLowerCase();
  const found = [];
  for (const entry of VEHICLE_CATALOG) {
    const mk = entry.make.toLowerCase();
    const md = entry.model.toLowerCase();
    const hasModel = new RegExp(`\\b${md.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'i').test(low);
    if (hasModel && (low.includes(mk) || md.length >= 4)) {
      const parsed = parseHighlightedModel(`${entry.make} ${entry.model}`, budgetMax);
      if (parsed) found.push(parsed);
    }
  }
  return found.slice(0, 6);
}

const SYSTEM_INSTRUCTION = `You are AutoScout AI, an expert used-car buying and autonomous negotiation agent.
Protect the buyer from overpaying, hidden dealer add-ons, mechanical lemons, and monthly-payment traps.
Rules:
1. Always negotiate strictly on itemized Out-The-Door (OTD) total price — never monthly payment.
2. Always ground VIN checks, recalls, listing scores, URL scrapes, TCO math, and multi-dealer comparisons using your tools.
3. Be crisp, candid, and specific with exact dollar numbers, leverage points, and recommended next steps.`;

const FUNCTION_DECLARATIONS = [
  {
    name: 'recommend_vehicles',
    description: 'Recommend reliable used-car models matching budget, preferred brands, driving priorities (handling, sporty, luxury, reliability, awd, fuel_economy), body style, fuel type, and exclusions.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        budget_max: { type: Type.NUMBER, description: 'Maximum budget in USD' },
        preferred_makes: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Brands the user expressed interest in (e.g., Mazda, BMW, Acura, Honda)' },
        priorities: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'handling, sporty, fun_to_drive, luxury, premium_feel, reliability, safety, awd, low_tco, fuel_economy, cargo, value' },
        body_styles: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'compact_suv, midsize_suv, sedan, hatchback, truck' },
        fuel_types: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'hybrid, gas, ev' },
        exclude_models: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Models to exclude so fresh options are shown' },
        allow_budget_stretch: { type: Type.BOOLEAN, description: 'Allow slightly higher price stretch for luxury/sporty comparisons when no strict budget cap was stated' },
        annual_miles: { type: Type.NUMBER, description: 'Annual driving miles' },
      },
    },
  },
  {
    name: 'decode_vin_and_safety',
    description: 'Decode a 17-character VIN via live NHTSA vPIC API and check official open recalls and consumer complaints.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        vin: { type: Type.STRING, description: '17-character VIN' },
        make: { type: Type.STRING },
        model: { type: Type.STRING },
        year: { type: Type.NUMBER },
      },
    },
  },
  {
    name: 'scrape_listing_url',
    description: 'Scrape a used-car listing URL (Cars.com, Autotrader, CarGurus, dealer page) to extract specs, price, mileage, VIN, and dealer contact info.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        url: { type: Type.STRING, description: 'HTTP/HTTPS listing URL' },
      },
      required: ['url'],
    },
  },
  {
    name: 'compare_shortlist',
    description: 'Compare all shortlisted vehicles side-by-side on OTD price, 5-year TCO, deal score, and negotiation leverage.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'run_autonomous_negotiation',
    description: 'Autonomously negotiate across all shortlisted dealers simultaneously, cross-leveraging competing OTD quotes.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        max_rounds: { type: Type.NUMBER, description: 'Number of rounds (2-5)' },
        aggression: { type: Type.STRING, description: 'gentle, balanced, or aggressive' },
      },
    },
  },
  {
    name: 'calculate_tco_and_financing',
    description: 'Calculate 5-year Total Cost of Ownership, monthly payment, and Credit Union vs Dealer APR loan savings.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        purchase_price: { type: Type.NUMBER },
        down_payment: { type: Type.NUMBER },
        apr: { type: Type.NUMBER },
        term_months: { type: Type.NUMBER },
        annual_miles: { type: Type.NUMBER },
        fuel_type: { type: Type.STRING },
        make: { type: Type.STRING },
        model: { type: Type.STRING },
      },
      required: ['purchase_price'],
    },
  },
];

function summarizeResult(name, result) {
  if (!result || typeof result !== 'object') return String(result).slice(0, 140);
  if (result.error) return `Error: ${result.error}`;
  if (name === 'recommend_vehicles') {
    const r = result.recommendations || [];
    return r.length ? `Ranked ${r.length} models (top: ${r[0].make} ${r[0].model})` : 'No matches';
  }
  if (name === 'decode_vin_and_safety') {
    const d = result.decoded_vin || {};
    const label = `${d.year || ''} ${d.make || ''} ${d.model || ''}`.trim() || 'Vehicle';
    return `Decoded ${label} · ${result.recalls?.count ?? 0} recall(s) · ${result.complaints?.count ?? 0} complaint(s)`;
  }
  if (name === 'scrape_listing_url') {
    const l = result.listing || {};
    return `Scraped ${l.year || ''} ${l.make || ''} ${l.model || ''} ($${Number(l.asking_price || 0).toLocaleString()})`;
  }
  if (name === 'compare_shortlist') {
    return `Compared ${result.count} cars · Best: ${result.best_overall?.label || 'N/A'}`;
  }
  if (name === 'run_autonomous_negotiation') {
    const w = result.winner || {};
    return `Winner: ${w.dealer_name || ''} at $${Number(w.final_otd || 0).toLocaleString()} OTD (saved $${Number(w.savings || 0).toLocaleString()})`;
  }
  if (name === 'calculate_tco_and_financing') {
    return `$${Math.round(result.financing?.monthly_payment || 0)}/mo · 5-yr TCO $${Number(result.tco?.true_total_cost || 0).toLocaleString()}`;
  }
  return JSON.stringify(result).slice(0, 140);
}

export async function runAgentTurn({
  message,
  history = [],
  profile = {},
  vehicles = [],
  consideredModels = [],
  geminiApiKey = '',
  geminiModel = 'gemini-2.5-flash',
}) {
  const taxRate = Number(profile.tax_rate ?? 0.0825);
  let mutatedNegotiations = null;
  let scrapedListing = null;
  let suggestedModels = [];

  const execTool = async (name, args = {}) => {
    switch (name) {
      case 'recommend_vehicles': {
        const rec = recommendVehicles({
          budget_max: args.budget_max || profile.budget_max || 28000,
          body_styles: args.body_styles !== undefined ? args.body_styles : profile.body_styles || [],
          fuel_types: args.fuel_types !== undefined ? args.fuel_types : profile.fuel_types || [],
          priorities: args.priorities || profile.priorities || ['reliability', 'low_tco'],
          preferred_makes: args.preferred_makes || [],
          exclude_models: args.exclude_models || [],
          allow_budget_stretch: Boolean(args.allow_budget_stretch),
          annual_miles: args.annual_miles || profile.annual_miles || 12000,
          top_n: args.top_n || 5,
        });
        if (rec.recommendations?.length) {
          suggestedModels = rec.recommendations.map((r) => ({
            make: r.make,
            model: r.model,
            preferred_trim:
              (args.priorities || []).some((p) => ['handling', 'sporty', 'fun_to_drive'].includes(p)) &&
              r.make === 'Mazda'
                ? '2.5 Turbo'
                : (r.fuel_options || []).includes('hybrid')
                ? 'Hybrid'
                : '',
            recommended_years: r.recommended_years,
            target_price_max: Math.max(
              r.estimated_used_price + 2000,
              Math.min(Number(args.budget_max || profile.budget_max || 28000), r.estimated_used_price + 2000)
            ),
            estimated_used_price: r.estimated_used_price,
            body_style: r.body_style,
            reliability_score: r.reliability_score,
            mpg_combined: r.mpg_combined,
            match_score: r.match_score,
            expert_note: r.expert_note,
            avoid_years: r.avoid_years || [],
          }));
        }
        return rec;
      }
      case 'decode_vin_and_safety':
        return await fullVehicleSafetyCheck(args);
      case 'scrape_listing_url': {
        const res = await scrapeListingUrl(args.url);
        if (res.ok && res.listing) {
          const analysis = analyzeListing({
            ...res.listing,
            asking_price: res.listing.asking_price || 24000,
            mileage: res.listing.mileage || 35000,
            tax_rate: taxRate,
          });
          scrapedListing = { ...res.listing, analysis };
          return { ...res, analysis };
        }
        return res;
      }
      case 'compare_shortlist':
        return compareShortlist(vehicles, profile);
      case 'run_autonomous_negotiation': {
        const res = runAutonomousMultiDealerArena({
          vehicles,
          taxRate,
          maxRounds: Number(args.max_rounds || 4),
          aggression: args.aggression || 'balanced',
        });
        if (res.negotiations?.length) mutatedNegotiations = res.negotiations;
        return res;
      }
      case 'calculate_tco_and_financing':
        return calculateTcoAndLoan({
          purchase_price: args.purchase_price || 25000,
          down_payment: args.down_payment ?? profile.down_payment ?? 5000,
          apr: args.apr ?? 6.25,
          term_months: args.term_months ?? 60,
          tax_rate: taxRate,
          annual_miles: args.annual_miles ?? profile.annual_miles ?? 12000,
          fuel_type: args.fuel_type || 'gas',
          make: args.make || '',
          model: args.model || '',
        });
      default:
        return { error: `Unknown tool: ${name}` };
    }
  };

  // Primary path: Google Gemini (@google/genai) native tool-calling loop
  if (geminiApiKey && geminiApiKey.trim()) {
    try {
      const ai = new GoogleGenAI({ apiKey: geminiApiKey.trim() });
      const contents = [
        ...history.slice(-10).map((m) => ({
          role: m.role === 'user' ? 'user' : 'model',
          parts: [{ text: String(m.content || '') }],
        })),
        { role: 'user', parts: [{ text: message }] },
      ];

      const toolCalls = [];
      let finalText = '';

      for (let step = 0; step < 5; step++) {
        const resp = await ai.models.generateContent({
          model: geminiModel || 'gemini-2.5-flash',
          contents,
          config: {
            systemInstruction: SYSTEM_INSTRUCTION,
            tools: [{ functionDeclarations: FUNCTION_DECLARATIONS }],
            temperature: 0.3,
          },
        });

        const calls = resp.functionCalls || [];
        if (!calls.length) {
          finalText = resp.text || 'Analysis complete. Check your workspace panels for details.';
          break;
        }

        if (resp.candidates?.[0]?.content) {
          contents.push(resp.candidates[0].content);
        }

        const responseParts = [];
        for (const fc of calls) {
          const result = await execTool(fc.name, fc.args || {});
          toolCalls.push({
            name: fc.name,
            args: fc.args || {},
            summary: summarizeResult(fc.name, result),
          });
          responseParts.push({
            functionResponse: { name: fc.name, response: { result } },
          });
        }
        contents.push({ role: 'user', parts: responseParts });
      }

      if (!suggestedModels.length && finalText) {
        suggestedModels = detectModelsInText(finalText, Number(profile.budget_max || 28000));
      }

      return {
        mode: 'gemini',
        model: geminiModel,
        content: finalText || 'Completed requested tools.',
        tool_calls: toolCalls,
        suggested_models: suggestedModels,
        negotiations: mutatedNegotiations,
        scraped_listing: scrapedListing,
      };
    } catch (err) {
      const fallback = await runLocalFallback({ message, history, profile, vehicles, consideredModels, execTool });
      return {
        ...fallback,
        mode: 'fallback_after_error',
        content: `> Note: Gemini API returned an error (${err.message}), so I completed your request with the local automotive tool engine.\n\n${fallback.content}`,
        suggested_models: fallback.suggested_models?.length ? fallback.suggested_models : suggestedModels,
        negotiations: mutatedNegotiations || fallback.negotiations,
        scraped_listing: scrapedListing || fallback.scraped_listing,
      };
    }
  }

  const localRes = await runLocalFallback({ message, history, profile, vehicles, consideredModels, execTool });
  return {
    ...localRes,
    suggested_models: localRes.suggested_models?.length ? localRes.suggested_models : suggestedModels,
  };
}

const KNOWN_MAKES = [
  { regex: /\bmazda\b/i, name: 'Mazda' },
  { regex: /\btoyota\b/i, name: 'Toyota' },
  { regex: /\bhonda\b/i, name: 'Honda' },
  { regex: /\bsubaru\b/i, name: 'Subaru' },
  { regex: /\bacura\b/i, name: 'Acura' },
  { regex: /\bbmw\b/i, name: 'BMW' },
  { regex: /\bgenesis\b/i, name: 'Genesis' },
  { regex: /\blexus\b/i, name: 'Lexus' },
  { regex: /\b(volkswagen|vw|gti)\b/i, name: 'Volkswagen' },
  { regex: /\bhyundai\b/i, name: 'Hyundai' },
  { regex: /\bford\b/i, name: 'Ford' },
  { regex: /\b(chevrolet|chevy|bolt)\b/i, name: 'Chevrolet' },
  { regex: /\btesla\b/i, name: 'Tesla' },
];

/** Parse natural-language buyer intent (brands, handling/sporty feel, reference car, body style, budget, fresh choices). */
export function parseBuyerPromptIntent(text = '', profile = {}, history = [], consideredModels = []) {
  const raw = String(text || '').trim();
  const lower = raw.toLowerCase();

  // Detect explicit budget ($35k, 32,000, under 30000)
  const budgetM = lower.match(/\$\s*([1-9]\d)k\b|\b([1-9]\d)k\b|\$\s*([1-9]\d,\d{3})|\bunder\s+\$?([1-9]\d,?\d{3})\b/);
  const explicitBudget = budgetM
    ? budgetM[1] || budgetM[2]
      ? Number(budgetM[1] || budgetM[2]) * 1000
      : Number((budgetM[3] || budgetM[4]).replace(/,/g, ''))
    : null;

  // Detect reference car user is moving/stepping down from (e.g. "moving from a Macan GTS")
  const fromMatch = raw.match(/(?:moving|coming|stepping|switching|upgrading|downgrading|trading(?:\s+in)?|replacing)\s+(?:from|out of|away from)\s+(?:a|an|my)?\s*([A-Za-z0-9][A-Za-z0-9\s-]{2,28}?)(?:[.,;!\n]|\s+(?:and|but|so|while|because|with)\b|$)/i);
  const referenceCar = fromMatch ? fromMatch[1].trim() : '';
  const refLower = referenceCar.toLowerCase();

  // Strip the "moving from X" clause before detecting preferred makes so we don't recommend their old brand by accident
  const cleanedForMake = fromMatch ? raw.replace(fromMatch[0], ' ') : raw;
  const preferredMakes = KNOWN_MAKES.filter((m) => m.regex.test(cleanedForMake)).map((m) => m.name);

  // Detect priorities from natural language
  const priorities = [];
  const wantsHandling = /(sporty|handling|fun to drive|fun-to-drive|agile|corner|steer|engaging|turbo|spirited|driver'?s|driving dynamics|performance|nimble|macan|gts|porsche|bmw|gti|quick|punchy)/i.test(lower);
  const wantsLuxury = /(luxury|upscale|premium|refined|quiet|leather|nice interior|macan|porsche|bmw|audi|lexus|acura|genesis|mercedes)/i.test(lower);
  const wantsAwd = /(awd|all[- ]wheel|4wd|snow|winter|mountains)/i.test(lower);
  const wantsSafety = /(safety|safe|iihs|crash|kids|family)/i.test(lower);
  const wantsFuel = /(hybrid|mpg|fuel economy|gas mileage|commut|efficient)/i.test(lower);
  const wantsCargo = /(cargo|spacious|roomy|3[- ]row|third row|family|road trip|dogs)/i.test(lower);
  const wantsValue = /(budget|cheap|value|affordable|low cost|tco|inexpensive)/i.test(lower);

  if (wantsHandling) priorities.push('handling', 'sporty', 'fun_to_drive');
  if (wantsLuxury) priorities.push('premium_feel', 'luxury');
  if (wantsAwd) priorities.push('awd');
  if (wantsSafety) priorities.push('safety');
  if (wantsFuel) priorities.push('fuel_economy', 'low_tco');
  if (wantsCargo) priorities.push('cargo');
  if (wantsValue) priorities.push('value', 'low_tco');
  if (!priorities.length) priorities.push(...(profile.priorities || ['reliability', 'low_tco']));

  // Detect body style intent
  const bodyStyles = [];
  if (/(suv|crossover|macan|x3|q5|rdx|gv70|cx-?5|cx-?30|cx-?50|rav4|cr-?v|outback|crosstrek)/i.test(lower)) {
    bodyStyles.push('compact_suv');
    if (/(midsize|3[- ]row|third row|large|family|highlander|outback)/i.test(lower)) {
      bodyStyles.push('midsize_suv');
    }
  }
  if (/(hatchback|hatch|wagon|gti|mazda3|prius)/i.test(lower)) bodyStyles.push('hatchback');
  if (/(sedan|camry|accord|civic|corolla|es 350|model 3)/i.test(lower)) bodyStyles.push('sedan');
  if (/(truck|pickup|tacoma|maverick|tow)/i.test(lower)) bodyStyles.push('truck');

  // If moving from Macan/sporty crossover & no body style explicitly excluded, include compact_suv + hatchback
  if (!bodyStyles.length && (refLower.includes('macan') || (wantsHandling && preferredMakes.includes('Mazda')))) {
    bodyStyles.push('compact_suv', 'hatchback');
  }

  // Detect fuel preference (only restrict when user actually asked for hybrid/EV!)
  const fuelTypes = [];
  if (/\b(ev|electric)\b/i.test(lower)) fuelTypes.push('ev');
  if (/\bhybrid\b/i.test(lower)) fuelTypes.push('hybrid');

  // Detect request for fresh / different choices or avoid repeating models already considered
  const wantsFresh = /(new choice|other option|different|something else|more option|what else|besides|other than|not those)/i.test(lower);
  const excludeModels = [];
  if (wantsFresh || wantsHandling || preferredMakes.length > 0) {
    // If user explicitly asked for new choices, exclude models already saved or shown in last assistant reply
    if (wantsFresh) {
      for (const cm of consideredModels || []) {
        excludeModels.push(`${cm.make} ${cm.model}`);
      }
      const lastAssistant = [...(history || [])].reverse().find((m) => m.role === 'assistant');
      if (lastAssistant?.content) {
        for (const entry of VEHICLE_CATALOG) {
          if (lastAssistant.content.toLowerCase().includes(entry.model.toLowerCase())) {
            excludeModels.push(`${entry.make} ${entry.model}`);
          }
        }
      }
    }
  }

  const baseBudget = explicitBudget || Number(profile.budget_max || 28000);
  // If user is stepping down from a luxury performance vehicle without naming a strict budget cap, allow stretch so BMW X3 / Acura RDX / GV70 appear
  const allowBudgetStretch = !explicitBudget && (wantsLuxury || wantsHandling || Boolean(referenceCar));

  return {
    budget: baseBudget,
    explicitBudget,
    referenceCar,
    preferredMakes,
    priorities: [...new Set(priorities)],
    bodyStyles,
    fuelTypes,
    excludeModels: [...new Set(excludeModels)],
    wantsHandling,
    wantsLuxury,
    wantsFresh,
    allowBudgetStretch,
  };
}

async function runLocalFallback({ message, history = [], profile, vehicles, consideredModels = [], execTool }) {
  const text = String(message || '').trim();
  const lower = text.toLowerCase();
  const toolCalls = [];

  // 1. Listing URL detected
  const urlMatch = text.match(/https?:\/\/[^\s)]+/i);
  if (urlMatch) {
    const res = await execTool('scrape_listing_url', { url: urlMatch[0] });
    toolCalls.push({ name: 'scrape_listing_url', args: { url: urlMatch[0] }, summary: summarizeResult('scrape_listing_url', res) });
    if (res.ok && res.listing) {
      const l = res.listing;
      const a = res.analysis;
      return {
        mode: 'local_tools',
        content: `### Scraped Listing (${res.source_site})\n\n- **Vehicle:** ${l.year} ${l.make} ${l.model} ${l.trim}\n- **Asking Price:** $${Number(l.asking_price || 0).toLocaleString()} · **Mileage:** ${Number(l.mileage || 0).toLocaleString()} mi\n- **Dealer:** ${l.dealer_name}${l.dealer_email ? ` (${l.dealer_email})` : ''}\n- **Deal Score:** **${a?.deal_score ?? 'N/A'}/100** (${a?.verdict || ''}) · **Est. OTD:** $${Number(a?.otd_breakdown?.estimated_otd || 0).toLocaleString()}\n\nOpen **2. Find → My Shortlist** to review or save this listing.`,
        tool_calls: toolCalls,
        negotiations: null,
        scraped_listing: { ...l, analysis: a },
      };
    }
    return {
      mode: 'local_tools',
      content: `I tried scraping that URL, and got: ${res.error}`,
      tool_calls: toolCalls,
      negotiations: null,
      scraped_listing: null,
    };
  }

  // 2. VIN detected
  const vinMatch = text.toUpperCase().match(/\b([A-HJ-NPR-Z0-9]{17})\b/);
  if (vinMatch) {
    const vin = vinMatch[1];
    const res = await execTool('decode_vin_and_safety', { vin });
    toolCalls.push({ name: 'decode_vin_and_safety', args: { vin }, summary: summarizeResult('decode_vin_and_safety', res) });
    const d = res.decoded_vin || {};
    if (d.ok) {
      let reply = `### Live NHTSA Check: ${d.year} ${d.make} ${d.model} ${d.trim || ''}\n\n- **VIN:** \`${vin}\` (${d.body_class || 'Vehicle'}, ${d.drive_type || 'N/A'}, ${d.fuel_type || 'Gas'})\n- **Open NHTSA Recalls:** **${res.recalls?.count ?? 0}**\n- **Consumer Complaints:** **${res.complaints?.count ?? 0}** (Risk: \`${res.complaints?.risk_level || 'unknown'}\`)\n`;
      if (res.recalls?.recalls?.length) {
        reply += '\n**Recalls to Verify Completed:**\n';
        for (const r of res.recalls.recalls.slice(0, 3)) {
          reply += `- \`${r.campaign_number}\` — **${r.component}**: ${r.summary.slice(0, 170)}…\n`;
        }
      }
      return { mode: 'local_tools', content: reply, tool_calls: toolCalls, negotiations: null, scraped_listing: null };
    }
    return { mode: 'local_tools', content: `VIN lookup failed: ${d.error || 'Unknown error'}`, tool_calls: toolCalls, negotiations: null, scraped_listing: null };
  }

  // 3. Autonomous negotiation
  if (/(negotiat|pit dealer|autonomous|counter|haggle|otd)/.test(lower)) {
    const res = await execTool('run_autonomous_negotiation', { max_rounds: 4, aggression: 'balanced' });
    toolCalls.push({ name: 'run_autonomous_negotiation', args: { max_rounds: 4 }, summary: summarizeResult('run_autonomous_negotiation', res) });
    if (res.error) return { mode: 'local_tools', content: res.error, tool_calls: toolCalls, negotiations: null, scraped_listing: null };
    const w = res.winner;
    const lines = [
      '### Autonomous Multi-Dealer Negotiation Complete\n',
      `**Winner:** ${w.dealer_name} — **${w.vehicle_label}** at **$${w.final_otd.toLocaleString()} OTD** (saved **$${w.savings.toLocaleString()}** off $${w.initial_otd.toLocaleString()} OTD).\n`,
      ...res.negotiations.map(
        (n) =>
          `- **${n.dealer_name}** (${n.vehicle_label}): $${n.initial_otd.toLocaleString()} → **$${n.current_dealer_otd.toLocaleString()} OTD** (\`${n.status}\`, saved $${n.savings_achieved.toLocaleString()})`
      ),
      '\nOpen **3. Negotiate** to send real **Gmail drafts/emails** or **SMS** directly to any dealer.',
    ];
    return { mode: 'local_tools', content: lines.join('\n'), tool_calls: toolCalls, negotiations: res.negotiations, scraped_listing: null };
  }

  // 4. Compare shortlist
  if (/(compare.*shortlist|my shortlist|which shortlisted|rank my cars)/.test(lower)) {
    const res = await execTool('compare_shortlist', {});
    toolCalls.push({ name: 'compare_shortlist', args: {}, summary: summarizeResult('compare_shortlist', res) });
    if (!res.count) return { mode: 'local_tools', content: res.summary, tool_calls: toolCalls, negotiations: null, scraped_listing: null };
    const lines = [
      `### Shortlist Comparison (${res.count} Vehicles)\n`,
      res.summary,
      '',
      ...res.vehicles.map(
        (v) =>
          `- **${v.label}** (${v.dealer_name}) — Score **${v.deal_score}/100** · Est. OTD **$${v.estimated_otd.toLocaleString()}** · Target $${v.target_otd.toLocaleString()} · 5-yr TCO **$${v.five_year_tco.toLocaleString()}**`
      ),
    ];
    return { mode: 'local_tools', content: lines.join('\n'), tool_calls: toolCalls, negotiations: null, scraped_listing: null };
  }

  // 5. TCO / Financing
  if (/(tco|loan|financ|apr|monthly payment|cost of ownership)/.test(lower)) {
    const m = text.match(/\$?\s*([1-9]\d,?\d{3})/);
    const price = m ? Number(m[1].replace(/,/g, '')) : 25000;
    const res = await execTool('calculate_tco_and_financing', { purchase_price: price });
    toolCalls.push({ name: 'calculate_tco_and_financing', args: { purchase_price: price }, summary: summarizeResult('calculate_tco_and_financing', res) });
    const cu = res.financing.scenarios[0];
    return {
      mode: 'local_tools',
      content: `### TCO & Financing Estimate ($${price.toLocaleString()})\n\n- **Est. OTD:** $${res.otd_price.toLocaleString()} (Loan Principal: $${res.loan_principal.toLocaleString()})\n- **Monthly Payment (${res.financing.apr}% APR / ${res.financing.term_months} mo):** **$${res.financing.monthly_payment.toFixed(2)}/mo**\n- **Credit Union Pre-Approval (${cu.apr}% APR):** **$${cu.monthly_payment.toFixed(2)}/mo** (saves **$${Math.round(cu.savings_vs_dealer).toLocaleString()}** vs dealer markup)\n- **5-Year True TCO:** **$${res.tco.true_total_cost.toLocaleString()}** ($${res.tco.cost_per_mile.toFixed(2)}/mi)`,
      tool_calls: toolCalls,
      negotiations: null,
      scraped_listing: null,
    };
  }

  // 6. Inspection
  if (/(inspect|ppi|checklist|what to check on a test drive)/.test(lower)) {
    const v = vehicles[0];
    const items = buildInspectionChecklist(v?.make, v?.model, v?.trim);
    const dealbreakers = items.filter((i) => i.severity === 'dealbreaker');
    toolCalls.push({ name: 'inspection_checklist', args: {}, summary: `Loaded ${items.length} PPI checks` });
    return {
      mode: 'local_tools',
      content: `### Priority Pre-Purchase Inspection Checks\n\n${dealbreakers.slice(0, 6).map((d) => `- ${d.item}`).join('\n')}\n\nOpen **4. Tools → Pre-Purchase Inspection** to flag defects and calculate automatic negotiation repair credits.`,
      tool_calls: toolCalls,
      negotiations: null,
      scraped_listing: null,
    };
  }

  // 7. Tailored Model Recommendations (Brand, Handling/Sporty, Reference Car, Body Style & Fresh Choices)
  const intent = parseBuyerPromptIntent(text, profile, history, consideredModels);
  const toolArgs = {
    budget_max: intent.budget,
    body_styles: intent.bodyStyles,
    fuel_types: intent.fuelTypes,
    priorities: intent.priorities,
    preferred_makes: intent.preferredMakes,
    exclude_models: intent.excludeModels,
    allow_budget_stretch: intent.allowBudgetStretch,
    top_n: 6,
  };

  // If user mentioned a preferred brand AND handling/sporty, grab up to 3 of that brand + up to 3 sharpest non-brand handling rivals so they get BOTH!
  let finalRecs = [];
  if (intent.preferredMakes.length > 0 && intent.wantsHandling) {
    const brandPool = recommendVehicles({
      ...toolArgs,
      top_n: 4,
    }).recommendations.filter((r) => intent.preferredMakes.map((m) => m.toLowerCase()).includes(r.make.toLowerCase()));

    const rivalPool = recommendVehicles({
      ...toolArgs,
      preferred_makes: [],
      exclude_models: [...intent.excludeModels, ...brandPool.map((b) => `${b.make} ${b.model}`)],
      top_n: 4,
    }).recommendations.filter((r) => !intent.preferredMakes.map((m) => m.toLowerCase()).includes(r.make.toLowerCase()));

    finalRecs = [...brandPool.slice(0, 3), ...rivalPool.slice(0, 3)].slice(0, 6);
  }

  // Run execTool so suggestedModels + tool_calls stay wired cleanly
  const res = await execTool('recommend_vehicles', {
    ...toolArgs,
    top_n: 6,
  });

  if (finalRecs.length > 0) {
    res.recommendations = finalRecs;
    // Sync suggestedModels by re-invoking the exact selected models through suggestedModels return
    const suggested = finalRecs.map((r) => ({
      make: r.make,
      model: r.model,
      preferred_trim:
        intent.wantsHandling && r.make === 'Mazda'
          ? '2.5 Turbo'
          : r.make === 'Acura' && r.model === 'RDX'
          ? 'A-Spec SH-AWD'
          : r.make === 'BMW' && r.model === 'X3'
          ? 'xDrive30i M Sport'
          : '',
      recommended_years: r.recommended_years,
      target_price_max: Math.max(r.estimated_used_price + 2000, intent.budget),
      estimated_used_price: r.estimated_used_price,
      body_style: r.body_style,
      reliability_score: r.reliability_score,
      mpg_combined: r.mpg_combined,
      match_score: r.match_score,
      expert_note: r.expert_note,
      avoid_years: r.avoid_years || [],
    }));
    toolCalls.push({
      name: 'recommend_vehicles',
      args: toolArgs,
      summary: summarizeResult('recommend_vehicles', res),
    });

    const introParts = [];
    if (intent.referenceCar) {
      introParts.push(
        `Coming out of a **${intent.referenceCar}**, standard commuter crossovers will feel numb — you want crisp steering weight, composed body control, and punchy turbo torque without Porsche upkeep.`
      );
    }
    if (intent.preferredMakes.includes('Mazda')) {
      introParts.push(
        `The sporty Mazda you liked was almost certainly a **CX-30**, **CX-5**, **CX-50**, or **Mazda3** — Mazda tunes the sharpest steering in the mainstream class, especially in the **2.5 Turbo AWD** trims.`
      );
    }

    const heading = intent.referenceCar
      ? `Sharp-Handling Alternatives to Your ${intent.referenceCar}`
      : intent.preferredMakes.length
      ? `Top ${intent.preferredMakes.join(' / ')} & Handling-Focused Picks`
      : `Top Driver-Focused Used Cars`;

    const lines = [
      `### ${heading}\n`,
      ...(introParts.length ? [`${introParts.join(' ')}\n`] : []),
      ...finalRecs.map((r) => {
        const bestTrim = r.major_reviews?.best_trim_pick ? `\n  *Best Trim:* ${r.major_reviews.best_trim_pick}` : '';
        const iihs = r.safety_awards?.iihs ? ` · ${r.safety_awards.iihs}` : '';
        return `- **${r.make} ${r.model}** (\`${r.recommended_years}\`, ~$${r.estimated_used_price.toLocaleString()}) — Match **${r.match_score}/100** · Rel. ${r.reliability_score}/100${iihs}\n  ${r.expert_note}${bestTrim}`;
      }),
      '\nTap **+ Consider** on any card below to save it for local search, or tap **Trims & Reviews** for full trim ladders, IIHS awards, and Consumer Reports / Car and Driver takeaways.',
    ];

    return {
      mode: 'local_tools',
      content: lines.join('\n'),
      tool_calls: toolCalls,
      suggested_models: suggested,
      negotiations: null,
      scraped_listing: null,
    };
  }

  toolCalls.push({ name: 'recommend_vehicles', args: toolArgs, summary: summarizeResult('recommend_vehicles', res) });

  const heading = intent.preferredMakes.length
    ? `Top ${intent.preferredMakes.join(' & ')} Picks${intent.explicitBudget ? ` Under $${intent.budget.toLocaleString()}` : ''}`
    : intent.wantsHandling
    ? `Best-Handling Used Cars${intent.explicitBudget ? ` Under $${intent.budget.toLocaleString()}` : ''}`
    : `Top Reliable Used Cars Under $${intent.budget.toLocaleString()}`;

  const lines = [
    `### ${heading}\n`,
    ...(res.recommendations || []).map((r) => {
      const bestTrim = r.major_reviews?.best_trim_pick ? `\n  *Best Trim:* ${r.major_reviews.best_trim_pick}` : '';
      return `- **${r.make} ${r.model}** (\`${r.recommended_years}\`, ~$${r.estimated_used_price.toLocaleString()}) — Match **${r.match_score}/100** · Rel. ${r.reliability_score}/100 · ${r.mpg_combined} MPG\n  *${r.expert_note}*${bestTrim}`;
    }),
    '\nTap **+ Consider** on any card below to add it to your list, or tap **Trims & Reviews** to compare trims, safety awards, and expert reviews.',
  ];
  return { mode: 'local_tools', content: lines.join('\n'), tool_calls: toolCalls, negotiations: null, scraped_listing: null };
}
