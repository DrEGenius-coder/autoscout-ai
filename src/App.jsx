import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  Car,
  MessageSquare,
  Search,
  Scale,
  Calculator,
  ClipboardCheck,
  Mail,
  LogOut,
  ExternalLink,
} from 'lucide-react';
import {
  auth,
  getStandaloneUrl,
  isEmbeddedIframe,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import {
  clearAccessToken,
  hasValidAccessToken,
  resolveGoogleClientId,
  subscribeGmailAuth,
} from './services/googleAuth';
import { extractEmailAddress } from './services/gmailOutreach';
import {
  addChatMessageDoc,
  clearAllVehiclesDocs,
  clearChatMessagesDocs,
  DEFAULT_PROFILE,
  deleteConsideredModelDoc,
  deleteNegotiationDoc,
  deleteVehicleDoc,
  patchNegotiationDoc,
  saveConsideredModelDoc,
  saveInspectionDoc,
  saveNegotiationDoc,
  saveProfileDoc,
  saveVehicleDoc,
  subscribeUserWorkspace,
} from './services/store';
import { api } from './services/api';
import { buildBeatTheLeaderMessage } from '../lib/negotiation';
import ConciergeView from './components/ConciergeView';
import ShortlistView from './components/ShortlistView';
import NegotiationArenaView from './components/NegotiationArenaView';
import TcoLabView from './components/TcoLabView';
import InspectionView from './components/InspectionView';
import SettingsModal from './components/SettingsModal';
import ModelGuideModal from './components/ModelGuideModal';
import GoogleAuthorizeButton from './components/GoogleAuthorizeButton';

const TABS = [
  { id: 'concierge', label: '1. Models', icon: MessageSquare },
  { id: 'shortlist', label: '2. Find', icon: Search },
  { id: 'negotiation', label: '3. Negotiate', icon: Scale },
  { id: 'tools', label: '4. Tools', icon: Calculator },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('concierge');
  const [toolsSubTab, setToolsSubTab] = useState('tco');
  const [inspectionVehicleId, setInspectionVehicleId] = useState('');
  const [guideTarget, setGuideTarget] = useState(null);
  const [autoFindSignal, setAutoFindSignal] = useState(0);
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');
  const [showOpenInBrowser, setShowOpenInBrowser] = useState(isEmbeddedIframe());
  const userClickedTabRef = useRef(false);
  const didSmartResumeRef = useRef(false);

  const [profile, setProfile] = useState(DEFAULT_PROFILE);
  const [consideredModels, setConsideredModels] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [negotiations, setNegotiations] = useState([]);
  const [inspections, setInspections] = useState({});
  const [chatMessages, setChatMessages] = useState([]);
  const [comparison, setComparison] = useState(null);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [gmailConnected, setGmailConnected] = useState(hasValidAccessToken());
  const [runtimeConfig, setRuntimeConfig] = useState({
    geminiApiKey: '',
    geminiModel: 'gemini-2.5-flash',
    hunterApiKey: '',
    googleClientId: resolveGoogleClientId(),
    twilioSid: '',
    twilioToken: '',
    twilioFrom: '',
  });

  useEffect(() => {
    setGmailConnected(hasValidAccessToken());
    return subscribeGmailAuth(setGmailConnected);
  }, []);

  useEffect(() => {
    let unsubWorkspace = null;
    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      unsubWorkspace?.();
      unsubWorkspace = null;
      setUser(currentUser);
      setAuthReady(true);

      if (!currentUser) {
        clearAccessToken();
        setProfile(DEFAULT_PROFILE);
        setConsideredModels([]);
        setVehicles([]);
        setNegotiations([]);
        setInspections({});
        setChatMessages([]);
        setComparison(null);
        return;
      }

      unsubWorkspace = subscribeUserWorkspace(currentUser.uid, {
        onProfile: setProfile,
        onConsideredModels: setConsideredModels,
        onVehicles: setVehicles,
        onNegotiations: setNegotiations,
        onInspections: setInspections,
        onChatMessages: setChatMessages,
      });
    });

    return () => {
      unsubWorkspace?.();
      unsubAuth();
    };
  }, []);

  useEffect(() => {
    if (!didSmartResumeRef.current && !userClickedTabRef.current && negotiations.length > 0) {
      didSmartResumeRef.current = true;
      setActiveTab('negotiation');
    }
  }, [negotiations.length]);

  useEffect(() => {
    if (!vehicles.length) {
      setComparison(null);
      return;
    }
    let active = true;
    api
      .compare({ vehicles, profile })
      .then((res) => {
        if (active) setComparison(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [vehicles, profile]);

  async function ensureSignedIn() {
    if (auth.currentUser) return auth.currentUser;
    setAuthError('');
    try {
      const signedIn = await signInWithGoogle();
      return signedIn;
    } catch (err) {
      const code = err?.code || '';
      if (
        [
          'auth/popup-blocked',
          'auth/popup-closed-by-user',
          'auth/cancelled-popup-request',
          'auth/unauthorized-domain',
        ].includes(code)
      ) {
        setShowOpenInBrowser(true);
      }
      setAuthError(err?.message || 'Sign-in could not complete.');
      throw err;
    }
  }

  async function handleSaveProfile(updates) {
    const u = await ensureSignedIn();
    if (!u) return null;
    return await saveProfileDoc(u.uid, { ...profile, ...updates });
  }

  async function handleAddConsideredModel(modelObj) {
    const u = await ensureSignedIn();
    if (!u) return null;
    const dup = consideredModels.find(
      (m) =>
        m.make.toLowerCase() === String(modelObj.make || '').toLowerCase() &&
        m.model.toLowerCase() === String(modelObj.model || '').toLowerCase()
    );
    if (dup) return dup;
    return await saveConsideredModelDoc(u.uid, modelObj);
  }

  async function handleAddHighlightedModel(rawText) {
    const u = await ensureSignedIn();
    if (!u) return null;
    const res = await api.parseModel({
      text: rawText,
      budget_max: profile.budget_max || 28000,
    });
    if (!res?.ok || !res.model) throw new Error('Could not recognize a car model from selection.');
    return await handleAddConsideredModel(res.model);
  }

  async function handleRemoveConsideredModel(modelId) {
    const u = await ensureSignedIn();
    if (!u) return;
    await deleteConsideredModelDoc(modelId);
  }

  function handleFindCarsForConsidered() {
    setActiveTab('shortlist');
    setAutoFindSignal((n) => n + 1);
    window.scrollTo({ top: 0 });
  }

  async function handleAddVehicle(rawListing) {
    const u = await ensureSignedIn();
    if (!u) return null;
    let nhtsa_data = {};
    let recallCount = 0;
    if (rawListing.vin) {
      nhtsa_data = await api.checkNhtsa({
        vin: rawListing.vin,
        make: rawListing.make,
        model: rawListing.model,
        year: rawListing.year,
      });
      recallCount = nhtsa_data?.recalls?.count || 0;
    }
    const analysis = await api.analyzeListing({
      ...rawListing,
      tax_rate: profile.tax_rate ?? 0.0825,
      recall_count: recallCount,
    });
    return await saveVehicleDoc(u.uid, {
      ...rawListing,
      fair_value_low: analysis.fair_value_low,
      fair_value_high: analysis.fair_value_high,
      estimated_otd: analysis.otd_breakdown.estimated_otd,
      deal_score: analysis.deal_score,
      verdict: analysis.verdict,
      red_flags: analysis.red_flags,
      nhtsa_data,
    });
  }

  async function handleBulkAddAndNegotiate(selectedListings, launchArena = true) {
    const u = await ensureSignedIn();
    if (!u) return;

    // Auto-harvest dealer emails & sales phones in parallel ($0 cost) before creating offers
    const harvestMap = new Map();
    try {
      const toHarvest = selectedListings
        .filter((item) => !item.dealer_email && item.dealer_name)
        .map((item) => ({
          dealer_name: item.dealer_name,
          location: item.location || profile.location || '',
          existing_url: item.url || '',
        }));
      if (toHarvest.length > 0) {
        const res = await api.harvestDealers({
          dealers: toHarvest,
          gemini_api_key: runtimeConfig.geminiApiKey || '',
          gemini_model: runtimeConfig.geminiModel || 'gemini-2.5-flash',
          hunter_api_key: runtimeConfig.hunterApiKey || '',
        });
        for (const r of res?.results || []) {
          if (r?.dealer_name) harvestMap.set(r.dealer_name.toLowerCase(), r);
        }
      }
    } catch {
      // keep going even if harvest partially fails
    }

    const newlySaved = [];
    for (const item of selectedListings) {
      let enriched = null;
      if (item.url && !item.vin) {
        try {
          const scraped = await api.scrapeListing({
            url: item.url,
            tax_rate: profile.tax_rate ?? 0.075,
          });
          if (scraped?.ok && scraped.listing) enriched = scraped.listing;
        } catch {
          // keep already-parsed live fields
        }
      }
      const dealerName = enriched?.dealer_name || item.dealer_name || item.source || 'Local Seller';
      const harvested = harvestMap.get(dealerName.toLowerCase());
      const saved = await handleAddVehicle({
        vin: enriched?.vin || item.vin || '',
        year: enriched?.year || item.year || 2022,
        make: enriched?.make || item.make,
        model: enriched?.model || item.model,
        trim: enriched?.trim || item.trim || '',
        asking_price: Number(enriched?.asking_price || item.asking_price || 24000),
        mileage: Number(enriched?.mileage || item.mileage || 45000),
        title_status: enriched?.title_status || item.title_status || 'clean',
        accidents: enriched?.accidents ?? item.accidents ?? 0,
        owners: item.owners ?? 1,
        seller_type: item.seller_type || 'dealer',
        dealer_name: dealerName,
        dealer_email: enriched?.dealer_email || item.dealer_email || harvested?.email || '',
        dealer_phone: enriched?.dealer_phone || item.dealer_phone || harvested?.phone || '',
        location: enriched?.location || item.location || profile.location || '',
        days_on_lot: item.days_on_lot ?? 21,
        doc_fee: enriched?.doc_fee ?? (item.source === 'Carvana' ? 0 : 499),
        addons_fee: enriched?.addons_fee ?? 0,
        listing_url: item.url || harvested?.contact_url || '',
        listing_text: enriched?.listing_text || item.snippet || item.title || '',
      });
      if (saved) newlySaved.push(saved);
    }

    if (launchArena && newlySaved.length > 0) {
      const combinedPool = [...newlySaved, ...vehicles.filter((v) => !newlySaved.some((n) => n.id === v.id))];
      await handlePrepareRealOpeningOffers('balanced', newlySaved, combinedPool, 'bumble_reverse_bid', 24);
      setActiveTab('negotiation');
      window.scrollTo({ top: 0 });
    }
  }

  async function handleRefreshVehicleNhtsa(vehicle) {
    const u = await ensureSignedIn();
    if (!u) return;
    const nhtsa_data = await api.checkNhtsa({
      vin: vehicle.vin || '',
      make: vehicle.make,
      model: vehicle.model,
      year: vehicle.year,
    });
    const recallCount = nhtsa_data?.recalls?.count || 0;
    const analysis = await api.analyzeListing({
      ...vehicle,
      tax_rate: profile.tax_rate ?? 0.0825,
      recall_count: recallCount,
    });
    await saveVehicleDoc(u.uid, {
      ...vehicle,
      deal_score: analysis.deal_score,
      verdict: analysis.verdict,
      red_flags: analysis.red_flags,
      nhtsa_data,
    });
  }

  async function handleDeleteVehicle(vehicleId) {
    const u = await ensureSignedIn();
    if (!u) return;
    await deleteVehicleDoc(vehicleId, u.uid);
  }

  async function handleClearShortlist() {
    const u = await ensureSignedIn();
    if (!u) return;
    await clearAllVehiclesDocs(u.uid);
  }

  async function handlePrepareRealOpeningOffers(
    aggression = 'balanced',
    targetList = null,
    allVehiclesPool = null,
    style = 'bumble_reverse_bid',
    bidWindowHours = 24
  ) {
    const u = await ensureSignedIn();
    if (!u) return;
    const pool = allVehiclesPool || vehicles;
    const targets = targetList || vehicles;
    for (const vehicle of targets) {
      const others = pool.filter((v) => v.id !== vehicle.id);
      const repairCredit = Number(inspections[vehicle.id]?.estimated_repair_credit || 0);
      const plan = await api.createPlan({
        vehicle,
        competing_vehicles: others,
        tax_rate: profile.tax_rate ?? 0.075,
        repair_credit: repairCredit,
        aggression,
        style,
        bid_window_hours: bidWindowHours,
      });
      const existing = negotiations.find((n) => n.vehicle_id === vehicle.id);
      await saveNegotiationDoc(u.uid, {
        id: existing?.id,
        vehicle_id: vehicle.id,
        vehicle_label: plan.vehicle_label,
        dealer_name: plan.dealer_name,
        dealer_email: existing?.dealer_email || plan.dealer_email || '',
        dealer_phone: existing?.dealer_phone || plan.dealer_phone || '',
        status: 'drafting',
        mode: 'copilot',
        initial_otd: plan.initial_otd,
        current_dealer_otd: plan.initial_otd,
        target_otd: plan.target_otd,
        walk_away_otd: plan.walk_away_otd,
        dealer_reserve_otd: plan.dealer_reserve_otd,
        rounds_completed: 0,
        savings_achieved: 0,
        strategy_summary: plan.strategy_summary,
        leverage_points: plan.leverage_points,
        outreach_log: existing?.outreach_log || [],
        messages: [
          {
            round: 1,
            sender: 'agent',
            action: style === 'bumble_reverse_bid' ? 'reverse_bid_invite' : 'opening_offer_draft',
            offer_otd: plan.opening_otd,
            bid_window_hours: plan.bid_window_hours || bidWindowHours,
            rationale: plan.strategy_summary,
            content: plan.opening_message,
            timestamp: new Date().toISOString(),
          },
        ],
      });
    }
  }

  async function handleAutoHarvestEmails(targetThreads, { replaceBouncedIds = new Set() } = {}) {
    const u = await ensureSignedIn();
    if (!u || !Array.isArray(targetThreads) || targetThreads.length === 0) return {};
    const dealerRequests = targetThreads.map((t) => {
      const veh = vehicles.find((v) => v.id === t.vehicle_id);
      return {
        dealer_name: t.dealer_name,
        location: veh?.location || profile.location || '',
        existing_url: veh?.listing_url || '',
      };
    });
    const res = await api.harvestDealers({
      dealers: dealerRequests,
      gemini_api_key: runtimeConfig.geminiApiKey || '',
      gemini_model: runtimeConfig.geminiModel || 'gemini-2.5-flash',
      hunter_api_key: runtimeConfig.hunterApiKey || '',
    });
    const byUrl = new Map();
    const byName = new Map();
    for (const r of res?.results || []) {
      if (r?.existing_url) byUrl.set(r.existing_url, r);
      if (r?.dealer_name) byName.set(r.dealer_name.toLowerCase(), r);
    }

    const metaByThreadId = {};
    for (const thread of targetThreads) {
      const veh = vehicles.find((v) => v.id === thread.vehicle_id);
      const match =
        (veh?.listing_url && byUrl.get(veh.listing_url)) ||
        byName.get(String(thread.dealer_name || '').toLowerCase());
      if (!match) continue;
      metaByThreadId[thread.id] = match;
      const canReplaceEmail = !String(thread.dealer_email || '').trim() || replaceBouncedIds.has(thread.id);
      const nextEmail = canReplaceEmail && match.email ? match.email : thread.dealer_email || '';
      const nextPhone = thread.dealer_phone || match.phone || '';
      if (
        (nextEmail && nextEmail !== (thread.dealer_email || '')) ||
        (nextPhone && nextPhone !== (thread.dealer_phone || ''))
      ) {
        if (thread.id) {
          await patchNegotiationDoc(thread.id, {
            dealer_email: nextEmail,
            dealer_phone: nextPhone,
          });
        } else {
          await saveNegotiationDoc(u.uid, {
            ...thread,
            dealer_email: nextEmail,
            dealer_phone: nextPhone,
          });
        }
      }
    }
    return metaByThreadId;
  }

  async function handleRunAutonomous({ maxRounds, aggression }) {
    const u = await ensureSignedIn();
    if (!u) return null;
    const repairCredits = {};
    Object.values(inspections).forEach((insp) => {
      repairCredits[insp.vehicle_id] = Number(insp.estimated_repair_credit || 0);
    });
    const res = await api.runAutonomous({
      vehicles,
      tax_rate: profile.tax_rate ?? 0.075,
      max_rounds: maxRounds,
      aggression,
      repair_credits: repairCredits,
    });
    for (const neg of res.negotiations || []) {
      const existing = negotiations.find((n) => n.vehicle_id === neg.vehicle_id);
      await saveNegotiationDoc(u.uid, {
        ...neg,
        id: existing?.id,
        dealer_email: existing?.dealer_email || neg.dealer_email || '',
        dealer_phone: existing?.dealer_phone || neg.dealer_phone || '',
        outreach_log: existing?.outreach_log || [],
      });
    }
    return res;
  }

  async function handleInitCopilotPlan(vehicle, aggression, style = 'bumble_reverse_bid') {
    await handlePrepareRealOpeningOffers(aggression, [vehicle], vehicles, style, 24);
  }

  async function handleSubmitDealerReply(thread, dealerMessage, meta = {}) {
    const u = await ensureSignedIn();
    if (!u) return thread;
    const vehicle = vehicles.find((v) => v.id === thread.vehicle_id) || {
      id: thread.vehicle_id,
      year: 2022,
      make: '',
      model: thread.vehicle_label,
    };
    const competingQuotes = negotiations
      .filter((n) => n.vehicle_id !== thread.vehicle_id)
      .map((n) => ({
        vehicle_id: n.vehicle_id,
        dealer_name: n.dealer_name,
        current_dealer_otd: n.current_dealer_otd,
      }));
    const evalRes = await api.replyCopilot({
      negotiation: thread,
      vehicle,
      dealer_message: dealerMessage,
      competing_quotes: competingQuotes,
    });
    const nextMessages = [
      ...(thread.messages || []),
      {
        round: evalRes.round,
        sender: 'dealer',
        action: meta.source === 'gmail_sync' ? 'gmail_dealer_reply' : 'dealer_quote',
        offer_otd: evalRes.parsed_dealer_otd,
        content: dealerMessage,
        ...(meta.gmailMessageId ? { gmail_message_id: meta.gmailMessageId } : {}),
        ...(meta.source ? { source: meta.source } : {}),
        timestamp: new Date().toISOString(),
      },
      {
        round: evalRes.round,
        sender: 'agent',
        action: evalRes.decision,
        offer_otd: evalRes.recommended_offer_otd,
        tactics_detected: evalRes.tactics_detected,
        rationale: evalRes.rationale,
        content: evalRes.buyer_reply,
        timestamp: new Date().toISOString(),
      },
    ];
    const nextOutreachLog = meta.gmailMessageId
      ? [
          ...(thread.outreach_log || []),
          {
            channel: 'gmail',
            action: 'reply_synced',
            recipient: meta.from || thread.dealer_email || thread.dealer_name,
            id: meta.gmailMessageId,
            gmail_message_id: meta.gmailMessageId,
            threadId: meta.threadId || '',
            rfcMessageId: meta.rfcMessageId || '',
            subject: meta.subject || '',
            timestamp: new Date().toISOString(),
          },
        ]
      : thread.outreach_log || [];

    // Auto-learn the real human sales rep's email from synced Gmail replies (replaces blank or bounced addresses!)
    const repFromEmail = meta.source === 'gmail_sync' ? extractEmailAddress(meta.from || '') : '';
    const userLow = String(u.email || '').trim().toLowerCase();
    const isUsableRepEmail =
      repFromEmail &&
      repFromEmail !== userLow &&
      !/(noreply|no-reply|donotreply|do-not-reply|mailer-daemon|postmaster@)/i.test(repFromEmail);
    const resolvedDealerEmail = isUsableRepEmail
      ? repFromEmail
      : meta.dealerEmail || thread.dealer_email || '';

    return await saveNegotiationDoc(u.uid, {
      ...thread,
      ...(resolvedDealerEmail ? { dealer_email: resolvedDealerEmail } : {}),
      current_dealer_otd: evalRes.parsed_dealer_otd,
      rounds_completed: evalRes.round,
      status: evalRes.status,
      savings_achieved: Math.max(0, thread.initial_otd - evalRes.parsed_dealer_otd),
      messages: nextMessages.slice(-60),
      outreach_log: nextOutreachLog.slice(-60),
    });
  }

  async function handleRecordOutreach(thread, entry, extraUpdates = {}) {
    const u = await ensureSignedIn();
    if (!u) return thread;
    const nextLog = [...(thread.outreach_log || []), entry].slice(-60);
    if (thread?.id) {
      const patched = await patchNegotiationDoc(thread.id, {
        ...extraUpdates,
        outreach_log: nextLog,
      });
      return {
        ...thread,
        ...extraUpdates,
        outreach_log: nextLog,
        updatedAt: patched?.updatedAt || new Date().toISOString(),
      };
    }
    return await saveNegotiationDoc(u.uid, {
      ...thread,
      ...extraUpdates,
      outreach_log: nextLog,
    });
  }

  async function handleUpdateNegotiationContact(thread, updates) {
    const u = await ensureSignedIn();
    if (!u) return thread;
    if (thread?.id) {
      const patched = await patchNegotiationDoc(thread.id, updates);
      return {
        ...thread,
        ...updates,
        updatedAt: patched?.updatedAt || new Date().toISOString(),
      };
    }
    return await saveNegotiationDoc(u.uid, {
      ...thread,
      ...updates,
    });
  }

  async function handleStageBeatTheLeader(leaderThread, challengerThreads) {
    const u = await ensureSignedIn();
    if (!u || !leaderThread || !challengerThreads?.length) return 0;
    let staged = 0;
    for (const thread of challengerThreads) {
      const { beat_target_otd, message } = buildBeatTheLeaderMessage({
        dealerName: thread.dealer_name,
        vehicleLabel: thread.vehicle_label,
        leaderOtd: leaderThread.current_dealer_otd,
      });
      const nextRound = Math.max(1, Number(thread.rounds_completed || 0)) + 1;
      const nextMessages = [
        ...(thread.messages || []),
        {
          round: nextRound,
          sender: 'agent',
          action: 'beat_the_leader_counter',
          offer_otd: beat_target_otd,
          rationale: `Final-round Reverse-Bid challenge using ${leaderThread.dealer_name}'s $${Number(leaderThread.current_dealer_otd).toLocaleString()} OTD quote as leverage.`,
          content: message,
          timestamp: new Date().toISOString(),
        },
      ];
      await saveNegotiationDoc(u.uid, {
        ...thread,
        status: 'countered',
        messages: nextMessages.slice(-60),
      });
      staged += 1;
    }
    return staged;
  }

  async function handleDeleteNegotiation(threadId) {
    const u = await ensureSignedIn();
    if (!u || !threadId) return;
    await deleteNegotiationDoc(threadId);
  }

  async function handleSaveEditedDraft(thread, newContent, newTargetOtd = null) {
    const u = await ensureSignedIn();
    if (!u || !thread) return thread;
    const msgs = [...(thread.messages || [])];
    let lastAgentIdx = -1;
    for (let i = msgs.length - 1; i >= 0; i -= 1) {
      if (msgs[i].sender === 'agent') {
        lastAgentIdx = i;
        break;
      }
    }
    if (lastAgentIdx >= 0) {
      msgs[lastAgentIdx] = {
        ...msgs[lastAgentIdx],
        content: String(newContent || '').trim() || msgs[lastAgentIdx].content,
        ...(newTargetOtd && Number(newTargetOtd) > 0 ? { offer_otd: Math.round(Number(newTargetOtd)) } : {}),
        timestamp: new Date().toISOString(),
      };
    }
    return await saveNegotiationDoc(u.uid, {
      ...thread,
      ...(newTargetOtd && Number(newTargetOtd) > 0 ? { target_otd: Math.round(Number(newTargetOtd)) } : {}),
      messages: msgs.slice(-60),
    });
  }

  async function handleStageNudge(thread) {
    const u = await ensureSignedIn();
    if (!u || !thread) return thread;
    const nextRound = Math.max(1, Number(thread.rounds_completed || 0)) + 1;
    const targetStr = `$${Math.round(Number(thread.target_otd || thread.current_dealer_otd)).toLocaleString()}`;
    const nudgeText = `Hi ${thread.dealer_name},\n\nFollowing up on my 24-hour Out-The-Door bid request for the ${thread.vehicle_label}. I am finalizing my decision in the next 12 hours and moving forward with the lowest clean written OTD quote.\n\nIf you want a shot at earning my deposit, please reply by email with your best itemized OTD number (targeting ~${targetStr} OTD, $0 add-ons) within 12 hours. Otherwise I'll close with a competing store — thanks!`;
    const nextMessages = [
      ...(thread.messages || []),
      {
        round: nextRound,
        sender: 'agent',
        action: 'final_12h_nudge',
        offer_otd: thread.target_otd,
        bid_window_hours: 12,
        rationale: '24-hour Reverse-Bid window expired without a dealer quote — sending final 12-hour FOMO nudge.',
        content: nudgeText,
        timestamp: new Date().toISOString(),
      },
    ];
    return await saveNegotiationDoc(u.uid, {
      ...thread,
      status: 'countered',
      messages: nextMessages.slice(-60),
    });
  }

  async function handleStageAuditCounter(thread, auditRes) {
    const u = await ensureSignedIn();
    if (!u || !thread || !auditRes?.strike_out_reply) return thread;
    const nextRound = Math.max(1, Number(thread.rounds_completed || 0)) + 1;
    const quoted = Number(auditRes.summary?.quoted_otd || 0);
    const cleanTarget = Number(auditRes.summary?.clean_otd || thread.target_otd);
    const nextMessages = [
      ...(thread.messages || []),
      {
        round: nextRound,
        sender: 'agent',
        action: 'quote_audit_strikeout',
        offer_otd: cleanTarget,
        rationale: `Buyer's Order Audit exposed $${Number(auditRes.summary?.total_savings_found || 0).toLocaleString()} in removable junk add-ons / fee excess.`,
        content: auditRes.strike_out_reply,
        timestamp: new Date().toISOString(),
      },
    ];
    return await saveNegotiationDoc(u.uid, {
      ...thread,
      ...(quoted > 0 ? { current_dealer_otd: quoted } : {}),
      status: 'countered',
      messages: nextMessages.slice(-60),
    });
  }

  async function handleApplyRepairCredit(vehicle, repairCredit, flaggedItems = []) {
    const u = await ensureSignedIn();
    if (!u || !vehicle || !repairCredit) return;
    let thread = negotiations.find((n) => n.vehicle_id === vehicle.id);
    if (!thread) {
      await handlePrepareRealOpeningOffers('balanced', [vehicle], vehicles, 'bumble_reverse_bid', 24);
      thread = negotiations.find((n) => n.vehicle_id === vehicle.id);
    }
    if (!thread) {
      userClickedTabRef.current = true;
      setActiveTab('negotiation');
      window.scrollTo({ top: 0 });
      return;
    }
    const baseOtd = Number(thread.current_dealer_otd || thread.initial_otd || 0);
    const revisedOtd = Math.max(1000, Math.round((baseOtd - Number(repairCredit)) / 50) * 50);
    const bulletLines = flaggedItems
      .slice(0, 6)
      .map((i) => `• ${i.item}${i.repair_credit > 0 ? ` (~$${Number(i.repair_credit).toLocaleString()})` : ''}`)
      .join('\n');
    const msg = `Hi ${thread.dealer_name},\n\nFollowing our pre-purchase inspection of the ${thread.vehicle_label}, the inspection identified ${flaggedItems.length} item${flaggedItems.length === 1 ? '' : 's'} needing immediate attention (~$${Number(repairCredit).toLocaleString()} total):\n\n${bulletLines}\n\nI'm still ready to close today if we apply a $${Number(repairCredit).toLocaleString()} repair credit, bringing our written Out-The-Door total to $${revisedOtd.toLocaleString()} OTD (or if your shop fixes these items in writing prior to delivery). Please confirm by email.`;
    const nextRound = Math.max(1, Number(thread.rounds_completed || 0)) + 1;
    await saveNegotiationDoc(u.uid, {
      ...thread,
      target_otd: Math.min(thread.target_otd, revisedOtd),
      status: 'countered',
      messages: [
        ...(thread.messages || []),
        {
          round: nextRound,
          sender: 'agent',
          action: 'ppi_repair_credit_counter',
          offer_otd: revisedOtd,
          rationale: `Applied $${Number(repairCredit).toLocaleString()} Pre-Purchase Inspection repair credit from ${flaggedItems.length} flagged defect(s).`,
          content: msg,
          timestamp: new Date().toISOString(),
        },
      ].slice(-60),
    });
    userClickedTabRef.current = true;
    setActiveTab('negotiation');
    window.scrollTo({ top: 0 });
  }

  function handleOpenInspectionForVehicle(vehicleId) {
    setInspectionVehicleId(vehicleId || '');
    userClickedTabRef.current = true;
    setToolsSubTab('inspection');
    setActiveTab('tools');
    window.scrollTo({ top: 0 });
  }

  async function handleSaveInspection(inspectionPayload) {
    const u = await ensureSignedIn();
    if (!u) return;
    await saveInspectionDoc(u.uid, inspectionPayload);
  }

  async function handleSendChat(text) {
    const u = await ensureSignedIn();
    if (!u) return;
    await addChatMessageDoc(u.uid, { role: 'user', content: text, tool_calls: [], suggested_models: [] });
    const res = await api.sendChat({
      message: text,
      history: chatMessages.slice(-10),
      profile,
      vehicles,
      considered_models: consideredModels,
      gemini_api_key: runtimeConfig.geminiApiKey,
      gemini_model: runtimeConfig.geminiModel,
    });
    if (res.negotiations?.length) {
      for (const neg of res.negotiations) {
        const existing = negotiations.find((n) => n.vehicle_id === neg.vehicle_id);
        await saveNegotiationDoc(u.uid, {
          ...neg,
          id: existing?.id,
          outreach_log: existing?.outreach_log || [],
        });
      }
    }
    await addChatMessageDoc(u.uid, {
      role: 'assistant',
      content: res.content,
      tool_calls: res.tool_calls || [],
      suggested_models: res.suggested_models || [],
    });
  }

  async function handleClearChat() {
    if (!user) return;
    await clearChatMessagesDocs(user.uid);
  }

  const standaloneUrl = useMemo(() => getStandaloneUrl(), []);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              <Car size={17} />
            </span>
            <div>
              <p className="brand-title">AutoScout AI</p>
              <span className="brand-sub">Used-Car Concierge &amp; Negotiation Agent</span>
            </div>
          </div>

          <nav className="nav-tabs" aria-label="Workspace views">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const badge =
                tab.id === 'concierge' && consideredModels.length > 0
                  ? consideredModels.length
                  : tab.id === 'shortlist' && vehicles.length > 0
                  ? vehicles.length
                  : tab.id === 'negotiation' && negotiations.length > 0
                  ? negotiations.length
                  : null;
              return (
                <button
                  key={tab.id}
                  id={`tab-${tab.id}`}
                  className={`nav-tab ${activeTab === tab.id ? 'active' : ''}`}
                  onClick={() => {
                    userClickedTabRef.current = true;
                    setActiveTab(tab.id);
                    window.scrollTo({ top: 0 });
                  }}
                >
                  <Icon size={15} />
                  <span>{tab.label}</span>
                  {badge !== null && <span className="tab-count">{badge}</span>}
                </button>
              );
            })}
          </nav>

          <div className="topbar-actions">
            <button
              id="btn-settings"
              className="status-btn"
              onClick={() => setSettingsOpen(true)}
            >
              <span className={`status-dot ${gmailConnected ? 'connected' : ''}`} />
              <Mail size={14} />
              <span>{gmailConnected ? 'Gmail Connected' : 'Connect Gmail'}</span>
            </button>

            {authReady &&
              (user ? (
                <button
                  id="btn-sign-out"
                  className="status-btn"
                  title={`Signed in as ${user.email}`}
                  onClick={signOutUser}
                >
                  <span className="status-dot connected" />
                  <span>{user.displayName?.split(' ')[0] || user.email}</span>
                  <LogOut size={13} />
                </button>
              ) : (
                <GoogleAuthorizeButton
                  id="btn-sign-in-google"
                  label="Sign in with Google"
                  onClick={() => ensureSignedIn().catch(() => {})}
                />
              ))}
          </div>
        </div>
      </header>

      <main className="main-content">
        {(authError || showOpenInBrowser) && !user && (
          <div role="alert" className="alert-banner info">
            <span>
              {authError
                ? `Sign-in notice: ${authError}`
                : 'Sign in with Google to save your models in consideration, shortlisted cars, and dealer negotiations.'}
            </span>
            <a
              href={standaloneUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary btn-sm"
            >
              <ExternalLink size={13} /> Open in Browser to Sign In
            </a>
          </div>
        )}

        {activeTab === 'concierge' && (
          <ConciergeView
            user={user}
            profile={profile}
            vehicles={vehicles}
            consideredModels={consideredModels}
            messages={chatMessages}
            runtimeConfig={runtimeConfig}
            onSaveProfile={handleSaveProfile}
            onSendChat={handleSendChat}
            onClearChat={handleClearChat}
            onAddConsideredModel={handleAddConsideredModel}
            onAddHighlightedModel={handleAddHighlightedModel}
            onRemoveConsideredModel={handleRemoveConsideredModel}
            onFindCarsForConsidered={handleFindCarsForConsidered}
            onOpenModelGuide={(make, model, trim = '') => setGuideTarget({ make, model, trim })}
          />
        )}

        {activeTab === 'shortlist' && (
          <ShortlistView
            vehicles={vehicles}
            consideredModels={consideredModels}
            comparison={comparison}
            profile={profile}
            runtimeConfig={runtimeConfig}
            autoFindSignal={autoFindSignal}
            onSaveProfile={handleSaveProfile}
            onAddVehicle={handleAddVehicle}
            onBulkAddAndNegotiate={handleBulkAddAndNegotiate}
            onDeleteVehicle={handleDeleteVehicle}
            onClearShortlist={handleClearShortlist}
            onRefreshNhtsa={handleRefreshVehicleNhtsa}
            onAddHighlightedModel={handleAddHighlightedModel}
            onRemoveConsideredModel={handleRemoveConsideredModel}
            onOpenModelGuide={(make, model, trim = '') => setGuideTarget({ make, model, trim })}
            onOpenNegotiation={() => {
              setActiveTab('negotiation');
              window.scrollTo({ top: 0 });
            }}
            onOpenConcierge={() => {
              setActiveTab('concierge');
              window.scrollTo({ top: 0 });
            }}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}

        {activeTab === 'negotiation' && (
          <NegotiationArenaView
            userEmail={user?.email || ''}
            profile={profile}
            vehicles={vehicles}
            negotiations={negotiations}
            runtimeConfig={runtimeConfig}
            onPrepareOpeningOffers={handlePrepareRealOpeningOffers}
            onRunAutonomous={handleRunAutonomous}
            onInitCopilotPlan={handleInitCopilotPlan}
            onSubmitDealerReply={handleSubmitDealerReply}
            onRecordOutreach={handleRecordOutreach}
            onUpdateContact={handleUpdateNegotiationContact}
            onAutoHarvestEmails={handleAutoHarvestEmails}
            onStageBeatTheLeader={handleStageBeatTheLeader}
            onSaveEditedDraft={handleSaveEditedDraft}
            onDeleteNegotiation={handleDeleteNegotiation}
            onStageNudge={handleStageNudge}
            onStageAuditCounter={handleStageAuditCounter}
            onOpenInspection={handleOpenInspectionForVehicle}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}

        {activeTab === 'tools' && (
          <div>
            <div className="subview-switcher" style={{ marginBottom: 18 }}>
              <button
                id="subtab-tools-tco"
                type="button"
                className={`seg-btn ${toolsSubTab === 'tco' ? 'active' : ''}`}
                onClick={() => setToolsSubTab('tco')}
              >
                <Calculator size={14} /> 5-Year TCO &amp; Trade-In
              </button>
              <button
                id="subtab-tools-inspect"
                type="button"
                className={`seg-btn ${toolsSubTab === 'inspection' ? 'active' : ''}`}
                onClick={() => setToolsSubTab('inspection')}
              >
                <ClipboardCheck size={14} /> Pre-Purchase Inspection
              </button>
            </div>

            {toolsSubTab === 'tco' ? (
              <TcoLabView vehicles={vehicles} negotiations={negotiations} profile={profile} />
            ) : (
              <InspectionView
                vehicles={vehicles}
                inspections={inspections}
                initialVehicleId={inspectionVehicleId}
                onSaveInspection={handleSaveInspection}
                onApplyRepairCredit={handleApplyRepairCredit}
              />
            )}
          </div>
        )}
      </main>

      <SettingsModal
        open={settingsOpen}
        runtimeConfig={runtimeConfig}
        onSave={setRuntimeConfig}
        onClose={() => setSettingsOpen(false)}
      />

      <ModelGuideModal target={guideTarget} onClose={() => setGuideTarget(null)} />
    </div>
  );
}
