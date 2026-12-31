import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Zap,
  Trophy,
  Copy,
  Check,
  Send,
  ShieldAlert,
  TrendingDown,
  MessageSquare,
  Mail,
  FileEdit,
  Smartphone,
  RefreshCw,
  Link2,
  CalendarClock,
  Shield,
  ChevronDown,
  ChevronUp,
  ListChecks,
  Sparkles,
  Clock,
  ExternalLink,
  SlidersHorizontal,
  Flame,
  Globe,
  ShieldCheck,
  FileSearch,
  Trash2,
  Pencil,
  Wallet,
  Bell,
} from 'lucide-react';
import { api, fmtMoney } from '../services/api';
import {
  DEALER_GAMES_PLAYBOOK,
  getDealerTimingIntelligence,
  PRIVATE_PARTY_FRAUD_SHIELD,
} from '../../lib/negotiation';
import {
  analyzeThreadOutreach,
  createGmailDraft,
  fetchNewDealerReplies,
  getThreadSyncContext,
  sendGmailMessage,
} from '../services/gmailOutreach';
import { getAccessToken, hasValidAccessToken, subscribeGmailAuth } from '../services/googleAuth';
import ConfirmActionModal from './ConfirmActionModal';
import WebFormAssistModal from './WebFormAssistModal';
import QuoteAuditorModal from './QuoteAuditorModal';
import ClosingWalletModal from './ClosingWalletModal';
import GoogleAuthorizeButton from './GoogleAuthorizeButton';

function statusBadge(thread) {
  if (thread.mode === 'autonomous_sim') return 'badge-amber';
  if (thread.status === 'accepted') return 'badge-green';
  if (thread.status === 'walked_away') return 'badge-red';
  if (thread.status === 'drafting') return 'badge-neutral';
  return 'badge-amber';
}

function statusLabel(thread) {
  if (thread.mode === 'autonomous_sim') return 'Practice Sim';
  if (thread.status === 'drafting') return 'Draft Ready';
  if (thread.status === 'active') return 'Awaiting Reply';
  if (thread.status === 'countered') return 'Counter Ready';
  if (thread.status === 'accepted') return 'Deal Won';
  if (thread.status === 'walked_away') return 'Passed';
  return String(thread.status || 'active').replace('_', ' ');
}

function formatDealerDisplayName(raw = '') {
  const name = String(raw || '').trim();
  if (!name) return 'Local Seller';
  if (/^craigslist$/i.test(name)) return 'Craigslist Seller';
  return name;
}

/** Compute remaining Bumble 24h Reverse-Bid match countdown from last sent Gmail, Web-Form, or SMS entry. */
function getBidCountdown(thread, forceActive = false) {
  if (thread.mode === 'autonomous_sim' || (!forceActive && thread.status !== 'active')) return null;
  const sentEntries = (thread.outreach_log || []).filter(
    (e) =>
      ((e.channel === 'gmail' && (e.action === 'sent_email' || e.action === 'replied_in_thread')) ||
        e.channel === 'webform' ||
        e.channel === 'sms') &&
      e.timestamp
  );
  if (!sentEntries.length) return null;
  const lastSentMs = Date.parse(sentEntries[sentEntries.length - 1].timestamp);
  if (!Number.isFinite(lastSentMs)) return null;

  const firstAgentMsg = (thread.messages || []).find((m) => m.sender === 'agent');
  const hours = Number(firstAgentMsg?.bid_window_hours || 24);
  const deadlineMs = lastSentMs + hours * 3600 * 1000;
  const diffMs = deadlineMs - Date.now();
  if (diffMs <= 0) {
    return { expired: true, label: `${hours}h window expired` };
  }
  const hrsLeft = Math.floor(diffMs / 3600000);
  const minsLeft = Math.floor((diffMs % 3600000) / 60000);
  return { expired: false, label: `${hrsLeft}h ${minsLeft}m left` };
}

export default function NegotiationArenaView({
  userEmail = '',
  profile = {},
  vehicles,
  negotiations,
  runtimeConfig,
  onPrepareOpeningOffers,
  onRunAutonomous,
  onInitCopilotPlan,
  onSubmitDealerReply,
  onRecordOutreach,
  onUpdateContact,
  onAutoHarvestEmails,
  onStageBeatTheLeader,
  onSaveEditedDraft,
  onDeleteNegotiation,
  onStageNudge,
  onStageAuditCounter,
  onOpenInspection,
  onOpenSettings,
}) {
  const [negotiationStyle, setNegotiationStyle] = useState('bumble_reverse_bid');
  const [aggression, setAggression] = useState('balanced');
  const [preparingReal, setPreparingReal] = useState(false);
  const [running, setRunning] = useState(false);
  const [arenaBanner, setArenaBanner] = useState(null);
  const [replyInputs, setReplyInputs] = useState({});
  const [dealerEmails, setDealerEmails] = useState({});
  const [dealerPhones, setDealerPhones] = useState({});
  const [submittingId, setSubmittingId] = useState(null);
  const [copiedKey, setCopiedKey] = useState('');
  const [gmailAuthed, setGmailAuthed] = useState(hasValidAccessToken());
  const [syncingAll, setSyncingAll] = useState(false);
  const [syncingThreadId, setSyncingThreadId] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState('');
  const [freshCounterIds, setFreshCounterIds] = useState({});
  const [recentlySentIds, setRecentlySentIds] = useState({});
  const [smsOpenedIds, setSmsOpenedIds] = useState({});
  const [harvestingEmails, setHarvestingEmails] = useState(false);
  const [harvestMeta, setHarvestMeta] = useState({});
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [playbookOpen, setPlaybookOpen] = useState(false);
  const [fraudShieldOpen, setFraudShieldOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [expandedCardIds, setExpandedCardIds] = useState({});
  const [showAllCards, setShowAllCards] = useState(false);
  const [webFormModal, setWebFormModal] = useState(null);
  const [savingWebForm, setSavingWebForm] = useState(false);
  const [auditModalTarget, setAuditModalTarget] = useState(null);
  const [closingWalletThread, setClosingWalletThread] = useState(null);
  const [editingDraftId, setEditingDraftId] = useState('');
  const [draftEditText, setDraftEditText] = useState('');
  const [draftEditTargetOtd, setDraftEditTargetOtd] = useState('');
  const [savingDraft, setSavingDraft] = useState(false);
  const [stagingBeatLeader, setStagingBeatLeader] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);
  const [executingOutreach, setExecutingOutreach] = useState(false);
  const [batchProgress, setBatchProgress] = useState('');
  const [outreachBanner, setOutreachBanner] = useState(null);

  const autoSyncedRef = useRef(false);
  const harvestedIdsRef = useRef(new Set());
  const timing = useMemo(() => getDealerTimingIntelligence(), []);

  useEffect(() => {
    setGmailAuthed(hasValidAccessToken());
    return subscribeGmailAuth(setGmailAuthed);
  }, []);

  const activeThreads = negotiations || [];

  function getLatestAgentMessage(thread) {
    const agentMsgs = (thread.messages || []).filter((m) => m.sender === 'agent');
    return agentMsgs[agentMsgs.length - 1] || null;
  }

  function getThreadEmail(thread) {
    return (dealerEmails[thread.id] ?? thread.dealer_email ?? '').trim();
  }

  function getThreadOutreachState(thread) {
    return analyzeThreadOutreach(thread, getThreadEmail(thread));
  }

  function isReadyToSend(thread) {
    if (thread.mode === 'autonomous_sim') return false;
    if (!getLatestAgentMessage(thread)) return false;
    if (recentlySentIds[thread.id]) return false;
    const st = getThreadOutreachState(thread);
    if (st.isBounced) return false;
    if (st.alreadySentCurrentDraft) return false;
    if (st.looksLikeAutoAckHistory) return false;
    return (
      thread.status === 'drafting' ||
      thread.status === 'countered' ||
      Boolean(freshCounterIds[thread.id])
    );
  }

  // Automatically harvest missing or bounced dealer emails in the background ($0 cost) as soon as threads appear!
  const runAutoHarvest = useCallback(
    async (targetThreads, { silent = false } = {}) => {
      if (!onAutoHarvestEmails || !targetThreads.length) return;
      setHarvestingEmails(true);
      try {
        const replaceBouncedIds = new Set(
          targetThreads
            .filter((t) => analyzeThreadOutreach(t, dealerEmails[t.id] ?? t.dealer_email ?? '').isBounced)
            .map((t) => t.id)
        );
        const meta = await onAutoHarvestEmails(targetThreads, { replaceBouncedIds });
        if (meta && Object.keys(meta).length > 0) {
          setHarvestMeta((prev) => ({ ...prev, ...meta }));
          // Clear stale local input overrides for any bounced thread that got upgraded to a verified email
          setDealerEmails((prev) => {
            const next = { ...prev };
            for (const tid of replaceBouncedIds) {
              if (meta[tid]?.email) delete next[tid];
            }
            return next;
          });
          const foundCount = Object.values(meta).filter((m) => m?.found && m?.email).length;
          const formCount = Object.values(meta).filter((m) => !m?.found && !m?.no_haggle && m?.contact_url).length;
          if (!silent || foundCount > 0) {
            setOutreachBanner({
              type: foundCount > 0 ? 'success' : 'info',
              text:
                foundCount > 0
                  ? `Found ${foundCount} verified dealer email${foundCount === 1 ? '' : 's'}${
                      formCount > 0
                        ? ` (${formCount} dealer${formCount === 1 ? ' uses' : 's use'} a web contact form — quick-send & staff page links added)`
                        : ''
                    }. Ready for 1-tap send!`
                  : `Checked ${targetThreads.length} dealer site${targetThreads.length === 1 ? '' : 's'} — ${
                      formCount > 0
                        ? `${formCount} use web contact forms (use "Web-Form Quick-Send" or "Open Staff Page" below).`
                        : 'enter email manually or open the dealer staff page.'
                    }`,
            });
          }
        }
      } catch (err) {
        if (!silent) {
          setOutreachBanner({ type: 'error', text: err.message });
        }
      } finally {
        setHarvestingEmails(false);
      }
    },
    [onAutoHarvestEmails, dealerEmails]
  );

  useEffect(() => {
    const needLookup = activeThreads.filter((t) => {
      if (t.mode === 'autonomous_sim' || harvestedIdsRef.current.has(t.id)) return false;
      const missingEmail = !String(t.dealer_email || '').trim();
      const bouncedEmail = analyzeThreadOutreach(t, t.dealer_email || '').isBounced;
      return missingEmail || bouncedEmail;
    });
    if (needLookup.length === 0) return;
    needLookup.forEach((t) => harvestedIdsRef.current.add(t.id));
    runAutoHarvest(needLookup, { silent: true });
  }, [activeThreads, runAutoHarvest]);

  const syncSingleThread = useCallback(
    async (thread, { interactive = true } = {}) => {
      const emailOverride = (dealerEmails[thread.id] ?? thread.dealer_email ?? '').trim();
      const {
        threadId,
        replies = [],
        bounces = [],
        autoReplies = [],
        checked,
      } = await fetchNewDealerReplies({
        negotiation: thread,
        dealerEmailOverride: emailOverride,
        userEmail,
        interactive,
      });

      let currentDoc = thread;
      let importedCount = 0;
      let relevantBounceCount = 0;
      const currentEmailLow = emailOverride.toLowerCase();

      // Record delivery bounces cleanly (never send them to counter-offer evaluator)
      for (const b of bounces) {
        const bouncedAddr = String(b.bouncedEmail || '').trim().toLowerCase();
        const affectsCurrentEmail =
          !bouncedAddr || !currentEmailLow || bouncedAddr === currentEmailLow;
        if (affectsCurrentEmail) relevantBounceCount += 1;
        currentDoc = await onRecordOutreach(
          currentDoc,
          {
            channel: 'gmail',
            action: 'bounced',
            bounced_email: bouncedAddr,
            recipient: bouncedAddr || emailOverride || b.from || thread.dealer_email || thread.dealer_name,
            id: b.gmailMessageId,
            gmail_message_id: b.gmailMessageId,
            threadId: b.threadId || threadId,
            subject: b.subject,
            timestamp: new Date().toISOString(),
          },
          affectsCurrentEmail ? { status: 'drafting' } : {}
        );
      }
      if (relevantBounceCount > 0) {
        setRecentlySentIds((prev) => {
          if (!prev[thread.id]) return prev;
          const next = { ...prev };
          delete next[thread.id];
          return next;
        });
      }

      // Record dealership CRM auto-acknowledgements without flipping status back to 'countered'
      for (const ar of autoReplies) {
        currentDoc = await onRecordOutreach(
          currentDoc,
          {
            channel: 'gmail',
            action: 'auto_reply_ignored',
            recipient: ar.from || emailOverride || thread.dealer_name,
            id: ar.gmailMessageId,
            gmail_message_id: ar.gmailMessageId,
            threadId: ar.threadId || threadId,
            subject: ar.subject,
            timestamp: new Date().toISOString(),
          },
          {}
        );
      }

      // Only genuine human / price replies advance the negotiation and draft a counter-offer
      for (const reply of replies) {
        setRecentlySentIds((prev) => {
          if (!prev[thread.id]) return prev;
          const next = { ...prev };
          delete next[thread.id];
          return next;
        });
        currentDoc = await onSubmitDealerReply(currentDoc, reply.body, {
          source: 'gmail_sync',
          gmailMessageId: reply.gmailMessageId,
          threadId: reply.threadId || threadId,
          rfcMessageId: reply.rfcMessageId,
          subject: reply.subject,
          from: reply.from,
          dealerEmail: emailOverride || undefined,
        });
        importedCount += 1;
      }

      return {
        importedCount,
        bounceCount: relevantBounceCount,
        autoReplyCount: autoReplies.length,
        checked,
        threadId,
      };
    },
    [dealerEmails, userEmail, onRecordOutreach, onSubmitDealerReply]
  );

  const handleSyncAllReplies = useCallback(
    async ({ interactive = true, silentIfNone = false } = {}) => {
      const threads = negotiations || [];
      if (!threads.length) {
        if (!silentIfNone) {
          setOutreachBanner({ type: 'info', text: 'No active dealer threads to sync yet.' });
        }
        return;
      }
      setSyncingAll(true);
      if (!silentIfNone) setOutreachBanner(null);
      try {
        let totalNew = 0;
        let totalBounces = 0;
        let totalAutoReplies = 0;
        let checkedCount = 0;
        const newlyUpdated = {};

        for (const t of threads) {
          const ctx = getThreadSyncContext(t);
          const hasEmail = Boolean((dealerEmails[t.id] ?? t.dealer_email ?? '').trim());
          if (!ctx.threadId && !hasEmail) continue;

          const res = await syncSingleThread(t, { interactive });
          if (res.checked) checkedCount += 1;
          if (res.bounceCount > 0) totalBounces += res.bounceCount;
          if (res.autoReplyCount > 0) totalAutoReplies += res.autoReplyCount;
          if (res.importedCount > 0) {
            totalNew += res.importedCount;
            newlyUpdated[t.id] = res.importedCount;
          }
        }

        const timeLabel = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        setLastSyncedAt(timeLabel);
        if (totalNew > 0) {
          setFreshCounterIds((prev) => ({ ...prev, ...newlyUpdated }));
          setOutreachBanner({
            type: 'success',
            text: `Synced ${totalNew} new dealer bid${totalNew === 1 ? '' : 's'} from Gmail and drafted updated counter-offer${totalNew === 1 ? '' : 's'}${
              totalBounces > 0 ? ` (${totalBounces} other email bounced — check Needs Email)` : ''
            }.`,
          });
        } else if (totalBounces > 0) {
          setOutreachBanner({
            type: 'error',
            text: `${totalBounces} dealer email${totalBounces === 1 ? '' : 's'} bounced (invalid address) — enter another email or use Web-Form Quick-Send.`,
          });
        } else if (totalAutoReplies > 0 && !silentIfNone) {
          setOutreachBanner({
            type: 'info',
            text: `Checked ${checkedCount} thread${checkedCount === 1 ? '' : 's'} at ${timeLabel} — ignored ${totalAutoReplies} automated dealership receipt${totalAutoReplies === 1 ? '' : 's'} (still awaiting real OTD bid).`,
          });
        } else if (!silentIfNone) {
          setOutreachBanner({
            type: 'info',
            text:
              checkedCount > 0
                ? `Checked ${checkedCount} Gmail thread${checkedCount === 1 ? '' : 's'} at ${timeLabel} — no new dealer replies yet.`
                : 'Send your first offers via Gmail so AutoScout AI can automatically track incoming dealer bids.',
          });
        }
      } catch (err) {
        if (!silentIfNone) {
          setOutreachBanner({ type: 'error', text: err.message });
        }
      } finally {
        setSyncingAll(false);
      }
    },
    [negotiations, dealerEmails, syncSingleThread]
  );

  // Silently sync dealer replies on mount + auto-poll every 2 minutes while tab is open
  useEffect(() => {
    if (!gmailAuthed || activeThreads.length === 0) return undefined;
    if (!autoSyncedRef.current) {
      autoSyncedRef.current = true;
      handleSyncAllReplies({ interactive: false, silentIfNone: true });
    }
    const timer = setInterval(() => {
      handleSyncAllReplies({ interactive: false, silentIfNone: true });
    }, 120000);
    return () => clearInterval(timer);
  }, [gmailAuthed, activeThreads.length, handleSyncAllReplies]);

  async function handleSyncCard(thread) {
    setSyncingThreadId(thread.id);
    setOutreachBanner(null);
    try {
      const res = await syncSingleThread(thread, { interactive: true });
      const timeLabel = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      setLastSyncedAt(timeLabel);
      if (res.importedCount > 0) {
        setFreshCounterIds((prev) => ({ ...prev, [thread.id]: res.importedCount }));
        setOutreachBanner({
          type: 'success',
          text: `Imported ${res.importedCount} new reply from ${thread.dealer_name} and drafted your counter-offer.`,
        });
      } else if (res.bounceCount > 0) {
        setOutreachBanner({
          type: 'error',
          text: `Email to ${thread.dealer_name} bounced (address rejected) — try a different email or use Web-Form Quick-Send.`,
        });
      } else if (res.autoReplyCount > 0) {
        setOutreachBanner({
          type: 'info',
          text: `${thread.dealer_name} sent an automated CRM receipt (ignored) — still awaiting their real OTD bid.`,
        });
      } else if (!res.checked) {
        setOutreachBanner({
          type: 'info',
          text: `Send your opening email to ${thread.dealer_name} first to link the Gmail thread.`,
        });
      } else {
        setOutreachBanner({
          type: 'info',
          text: `No new Gmail replies from ${thread.dealer_name} as of ${timeLabel}.`,
        });
      }
    } catch (err) {
      setOutreachBanner({ type: 'error', text: err.message });
    } finally {
      setSyncingThreadId('');
    }
  }

  async function handlePrepareRealOffers(styleOverride = negotiationStyle) {
    setPreparingReal(true);
    setArenaBanner(null);
    setOutreachBanner(null);
    try {
      await onPrepareOpeningOffers?.(aggression, null, null, styleOverride, 24);
      setRecentlySentIds({});
      setOutreachBanner({
        type: 'success',
        text:
          styleOverride === 'bumble_reverse_bid'
            ? `Drafted 24-Hour Reverse-Bid invites for ${vehicles.length} dealer${vehicles.length === 1 ? '' : 's'} (email-only, lowest clean OTD wins). Tap Send All Ready when set.`
            : `Drafted Direct Round-1 OTD offers for ${vehicles.length} dealer${vehicles.length === 1 ? '' : 's'}. Tap Send All Ready when set.`,
      });
    } catch (err) {
      setOutreachBanner({ type: 'error', text: err.message });
    } finally {
      setPreparingReal(false);
    }
  }

  async function handleRunAutonomous() {
    setRunning(true);
    setOutreachBanner(null);
    try {
      const res = await onRunAutonomous({ maxRounds: 4, aggression });
      if (res?.summary) setArenaBanner(res);
    } catch (err) {
      setOutreachBanner({ type: 'error', text: err.message });
    } finally {
      setRunning(false);
    }
  }

  async function handleDealerReply(thread) {
    const text = (replyInputs[thread.vehicle_id] || '').trim();
    if (!text) return;
    setSubmittingId(thread.vehicle_id);
    setOutreachBanner(null);
    try {
      setRecentlySentIds((prev) => {
        if (!prev[thread.id]) return prev;
        const next = { ...prev };
        delete next[thread.id];
        return next;
      });
      await onSubmitDealerReply(thread, text, { source: 'manual' });
      setReplyInputs((prev) => ({ ...prev, [thread.vehicle_id]: '' }));
    } catch (err) {
      setOutreachBanner({ type: 'error', text: err.message });
    } finally {
      setSubmittingId(null);
    }
  }

  function copyMessage(key, text) {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
  }

  async function handleSaveEmailOnBlur(thread, rawValue) {
    const trimmed = String(rawValue || '').trim();
    const existing = String(thread.dealer_email || '').trim();
    if (trimmed === existing) return;
    try {
      await onUpdateContact?.(thread, { dealer_email: trimmed });
    } catch {
      // keep in local input state
    }
  }

  async function handleSavePhoneOnBlur(thread, rawValue) {
    const trimmed = String(rawValue || '').trim();
    const existing = String(thread.dealer_phone || '').trim();
    if (trimmed === existing) return;
    try {
      await onUpdateContact?.(thread, { dealer_phone: trimmed });
    } catch {
      // keep in local input state
    }
  }

  function toggleStatusFilter(key) {
    setStatusFilter((prev) => (prev === key ? 'all' : key));
  }

  function toggleExpandCard(threadId) {
    setExpandedCardIds((prev) => ({ ...prev, [threadId]: !prev[threadId] }));
  }

  async function handleAuthorizeGmailInline() {
    setOutreachBanner(null);
    try {
      await getAccessToken({ interactive: true, prompt: 'consent' });
      setGmailAuthed(true);
      setOutreachBanner({
        type: 'success',
        text: 'Gmail connected — you can now send all offers in one tap and auto-sync dealer replies.',
      });
    } catch (err) {
      setOutreachBanner({ type: 'error', text: err.message });
    }
  }

  function openOutreachConfirmation(channel, thread) {
    const latest = getLatestAgentMessage(thread);
    if (!latest) return;
    const email = getThreadEmail(thread);
    const phone = (dealerPhones[thread.id] ?? thread.dealer_phone ?? '').trim();
    const ctx = getThreadSyncContext(thread);
    const outreachState = getThreadOutreachState(thread);
    const startFreshThread = outreachState.emailChangedSinceSend;
    const effectiveThreadId = startFreshThread ? '' : ctx.threadId;
    const effectiveInReplyTo = startFreshThread ? '' : ctx.lastRfcMessageId;
    const isReverseBid = latest.action === 'reverse_bid_invite';
    const subject =
      (!startFreshThread && ctx.lastSubject) ||
      (isReverseBid
        ? `24-Hour OTD Bid Request — ${thread.vehicle_label}`
        : `Out-The-Door Offer — ${thread.vehicle_label}`);

    if ((channel === 'gmail_draft' || channel === 'gmail_send') && !email) {
      setOutreachBanner({ type: 'error', text: `Enter a dealer email address for ${thread.dealer_name} first.` });
      return;
    }
    if (channel === 'sms_twilio' && !phone) {
      setOutreachBanner({ type: 'error', text: `Enter a dealer phone number for ${thread.dealer_name} first.` });
      return;
    }

    const isInThread = Boolean(effectiveThreadId);
    setPendingAction({
      channel,
      thread,
      target: channel === 'sms_twilio' ? phone : email,
      subject: channel === 'sms_twilio' ? '' : subject,
      body: latest.content,
      threadId: effectiveThreadId,
      inReplyTo: effectiveInReplyTo,
      itemCount: 1,
      title:
        channel === 'gmail_send'
          ? isInThread
            ? 'Confirm Send Reply in Gmail Thread'
            : 'Confirm Send Email via Gmail'
          : channel === 'gmail_draft'
          ? isInThread
            ? 'Confirm Save Reply Draft in Gmail Thread'
            : 'Confirm Create Gmail Draft'
          : 'Confirm Send SMS via Twilio',
      actionLabel:
        channel === 'gmail_send'
          ? isInThread
            ? 'Send reply inside existing Gmail dealer thread'
            : 'Send real email from your Gmail account'
          : channel === 'gmail_draft'
          ? 'Save draft in your Gmail Drafts folder'
          : 'Send real SMS message via Twilio',
    });
  }

  function openBatchOutreachConfirmation(mode, readyThreads) {
    if (!readyThreads.length) {
      setOutreachBanner({
        type: 'info',
        text: 'No dealers with emails are ready to send yet. Tap "Auto-Find Emails" or add an email below.',
      });
      return;
    }

    const items = readyThreads.map((thread) => {
      const latest = getLatestAgentMessage(thread);
      const target = getThreadEmail(thread);
      const ctx = getThreadSyncContext(thread);
      const outreachState = getThreadOutreachState(thread);
      const startFreshThread = outreachState.emailChangedSinceSend;
      const isReverseBid = latest?.action === 'reverse_bid_invite';
      const subject =
        (!startFreshThread && ctx.lastSubject) ||
        (isReverseBid
          ? `24-Hour OTD Bid Request — ${thread.vehicle_label}`
          : `Out-The-Door Offer — ${thread.vehicle_label}`);
      const offerOtd = latest?.offer_otd || thread.target_otd;
      return {
        thread,
        target,
        subject,
        body: latest.content,
        threadId: startFreshThread ? '' : ctx.threadId,
        inReplyTo: startFreshThread ? '' : ctx.lastRfcMessageId,
        offerLabel: offerOtd ? `${fmtMoney(offerOtd)} OTD` : 'Tailored Bid',
      };
    });

    const recipientsList = items.map((item) => ({
      dealerName: item.thread.dealer_name,
      vehicleLabel: item.thread.vehicle_label,
      email: item.target,
      offerLabel: item.offerLabel,
    }));

    const isSend = mode === 'batch_gmail_send';
    setPendingAction({
      channel: mode,
      items,
      recipientsList,
      itemCount: items.length,
      target: `${items.length} dealer${items.length === 1 ? '' : 's'}`,
      subject: items.length === 1 ? items[0].subject : 'Tailored OTD Bid Request per Dealer',
      body: items[0].body,
      title: isSend
        ? `Confirm Send All Ready Emails (${items.length})`
        : `Confirm Save All Ready Drafts (${items.length})`,
      actionLabel: isSend
        ? `Send ${items.length} tailored negotiation email${items.length === 1 ? '' : 's'} from your Gmail account`
        : `Save ${items.length} tailored draft${items.length === 1 ? '' : 's'} in your Gmail Drafts folder`,
    });
  }

  async function confirmOutreach() {
    if (!pendingAction) return;
    setExecutingOutreach(true);
    setBatchProgress('');
    setOutreachBanner(null);
    try {
      const { channel, thread, target, subject, body, threadId, inReplyTo } = pendingAction;
      if (channel === 'batch_gmail_send' || channel === 'batch_gmail_draft') {
        const isSend = channel === 'batch_gmail_send';
        const items = pendingAction.items || [];
        let okCount = 0;
        const failures = [];

        for (let i = 0; i < items.length; i += 1) {
          const item = items[i];
          setBatchProgress(`${isSend ? 'Sending' : 'Drafting'} ${i + 1} of ${items.length}…`);
          try {
            if (isSend) {
              const res = await sendGmailMessage({
                to: item.target,
                subject: item.subject,
                bodyText: item.body,
                threadId: item.threadId,
                inReplyTo: item.inReplyTo,
              });
              setGmailAuthed(true);
              setRecentlySentIds((prev) => ({ ...prev, [item.thread.id]: true }));
              await onRecordOutreach(
                item.thread,
                {
                  channel: 'gmail',
                  action: item.threadId ? 'replied_in_thread' : 'sent_email',
                  recipient: item.target,
                  id: res?.id || '',
                  threadId: res?.threadId || item.threadId || '',
                  subject: item.subject,
                  timestamp: new Date().toISOString(),
                },
                {
                  dealer_email: item.target,
                  ...(item.thread.status !== 'accepted' && item.thread.status !== 'walked_away'
                    ? { status: 'active' }
                    : {}),
                }
              );
              setFreshCounterIds((prev) => {
                const next = { ...prev };
                delete next[item.thread.id];
                return next;
              });
            } else {
              const res = await createGmailDraft({
                to: item.target,
                subject: item.subject,
                bodyText: item.body,
                threadId: item.threadId,
                inReplyTo: item.inReplyTo,
              });
              setGmailAuthed(true);
              await onRecordOutreach(
                item.thread,
                {
                  channel: 'gmail',
                  action: 'draft_created',
                  recipient: item.target,
                  id: res?.messageId || res?.id || '',
                  threadId: res?.threadId || item.threadId || '',
                  subject: item.subject,
                  timestamp: new Date().toISOString(),
                },
                { dealer_email: item.target }
              );
            }
            okCount += 1;
          } catch (itemErr) {
            failures.push(`${item.thread.dealer_name}: ${itemErr.message}`);
          }
        }

        if (failures.length === 0) {
          setOutreachBanner({
            type: 'success',
            text: isSend
              ? `Sent ${okCount} email${okCount === 1 ? '' : 's'} via Gmail! Your 24-hour Reverse-Bid clock is running — incoming dealer bids will auto-sync right here.`
              : `Saved ${okCount} draft${okCount === 1 ? '' : 's'} in your Gmail Drafts folder.`,
          });
        } else if (okCount > 0) {
          setOutreachBanner({
            type: 'error',
            text: `${isSend ? 'Sent' : 'Drafted'} ${okCount} of ${items.length}. Failed: ${failures.join(' | ')}`,
          });
        } else {
          setOutreachBanner({
            type: 'error',
            text: `Batch ${isSend ? 'send' : 'draft'} failed: ${failures.join(' | ')}`,
          });
        }
      } else if (channel === 'gmail_draft') {
        const res = await createGmailDraft({
          to: target,
          subject,
          bodyText: body,
          threadId,
          inReplyTo,
        });
        setGmailAuthed(true);
        await onRecordOutreach(
          thread,
          {
            channel: 'gmail',
            action: 'draft_created',
            recipient: target,
            id: res?.messageId || res?.id || '',
            threadId: res?.threadId || threadId || '',
            subject,
            timestamp: new Date().toISOString(),
          },
          { dealer_email: target }
        );
        setOutreachBanner({
          type: 'success',
          text: `Saved Gmail draft to ${target}.`,
        });
      } else if (channel === 'gmail_send') {
        const res = await sendGmailMessage({
          to: target,
          subject,
          bodyText: body,
          threadId,
          inReplyTo,
        });
        setGmailAuthed(true);
        setRecentlySentIds((prev) => ({ ...prev, [thread.id]: true }));
        await onRecordOutreach(
          thread,
          {
            channel: 'gmail',
            action: threadId ? 'replied_in_thread' : 'sent_email',
            recipient: target,
            id: res?.id || '',
            threadId: res?.threadId || threadId || '',
            subject,
            timestamp: new Date().toISOString(),
          },
          {
            dealer_email: target,
            ...(thread.status !== 'accepted' && thread.status !== 'walked_away'
              ? { status: 'active' }
              : {}),
          }
        );
        setFreshCounterIds((prev) => {
          const next = { ...prev };
          delete next[thread.id];
          return next;
        });
        setOutreachBanner({
          type: 'success',
          text: `Sent email to ${target} via Gmail. Replies will auto-sync in-thread.`,
        });
      } else if (channel === 'sms_twilio') {
        const res = await api.sendSms({
          to: target,
          body,
          negotiation_id: thread.id,
          twilio_account_sid: runtimeConfig.twilioSid,
          twilio_auth_token: runtimeConfig.twilioToken,
          twilio_from_number: runtimeConfig.twilioFrom,
        });
        await onRecordOutreach(
          thread,
          {
            channel: 'sms',
            action: 'sent_twilio',
            recipient: target,
            id: res?.sid || '',
            timestamp: new Date().toISOString(),
          },
          { dealer_phone: target }
        );
        setOutreachBanner({
          type: 'success',
          text: `Sent SMS via Twilio to ${target}.`,
        });
      }
      setPendingAction(null);
    } catch (err) {
      setOutreachBanner({ type: 'error', text: err.message });
    } finally {
      setExecutingOutreach(false);
      setBatchProgress('');
    }
  }

  function isThreadNoHaggle(t) {
    return (
      Boolean(harvestMeta[t.id]?.no_haggle) ||
      /\b(carvana|carmax|echopark|driveway)\b/i.test(t.dealer_name || '')
    );
  }

  function getVehicleForThread(t) {
    return (vehicles || []).find((v) => v.id === t.vehicle_id) || null;
  }

  function isThreadCraigslist(t) {
    const veh = getVehicleForThread(t);
    return (
      harvestMeta[t.id]?.channel_hint === 'craigslist' ||
      /craigslist\.org/i.test(veh?.listing_url || '') ||
      /^(?:local listing\s*\(|private seller\s*\(|craigslist\b)/i.test(t.dealer_name || '')
    );
  }

  function isThreadPrivate(t) {
    const veh = getVehicleForThread(t);
    return (
      String(veh?.seller_type || '').toLowerCase() === 'private' ||
      /^private seller\s*\(/i.test(t.dealer_name || '')
    );
  }

  function buildShortSmsMessage(thread, isPrivate, isCl) {
    const target = fmtMoney(thread.target_otd);
    if (isPrivate || isCl) {
      return `Hi — I'm a serious local buyer interested in your ${thread.vehicle_label}. I'm comparing a few cars over the next 24h and can move fast with bank-verified funds around ${target}. Quick check: is the clean title in hand in your name, and are you open to a quick mechanic inspection?${userEmail ? ` You can also email me at ${userEmail}.` : ''}`;
    }
    return `Hi — I'm a serious, pre-approved local buyer interested in your ${thread.vehicle_label}. I'm comparing a few quotes over the next 24h and ready to move quickly around ${target} out-the-door (no add-ons). What is your best itemized OTD price?${userEmail ? ` Email: ${userEmail}` : ''}`;
  }

  async function handleMarkSmsSent(thread, phone) {
    setOutreachBanner(null);
    try {
      setRecentlySentIds((prev) => ({ ...prev, [thread.id]: true }));
      await onRecordOutreach(
        thread,
        {
          channel: 'sms',
          action: 'sent_mobile_sms',
          recipient: phone || thread.dealer_name,
          timestamp: new Date().toISOString(),
        },
        {
          ...(phone ? { dealer_phone: phone } : {}),
          ...(thread.status !== 'accepted' && thread.status !== 'walked_away'
            ? { status: 'active' }
            : {}),
        }
      );
      setFreshCounterIds((prev) => {
        const next = { ...prev };
        delete next[thread.id];
        return next;
      });
      setOutreachBanner({
        type: 'success',
        text: `Marked ${thread.dealer_name} as texted (${phone}) — 24h clock started!`,
      });
    } catch (err) {
      setOutreachBanner({ type: 'error', text: err.message });
    }
  }

  async function handleMarkWebFormSent({ thread, contactUrl, subject, isCraigslist }) {
    setSavingWebForm(true);
    setOutreachBanner(null);
    try {
      setRecentlySentIds((prev) => ({ ...prev, [thread.id]: true }));
      await onRecordOutreach(
        thread,
        {
          channel: 'webform',
          action: isCraigslist ? 'submitted_craigslist' : 'submitted_webform',
          recipient: contactUrl || thread.dealer_name,
          subject: subject || `24-Hour OTD Bid Request — ${thread.vehicle_label}`,
          timestamp: new Date().toISOString(),
        },
        {
          ...(thread.status !== 'accepted' && thread.status !== 'walked_away'
            ? { status: 'active' }
            : {}),
        }
      );
      setFreshCounterIds((prev) => {
        const next = { ...prev };
        delete next[thread.id];
        return next;
      });
      setWebFormModal(null);
      setOutreachBanner({
        type: 'success',
        text: `Marked ${thread.dealer_name} as sent via ${
          isCraigslist ? 'Craigslist' : 'Web Form'
        } — 24h clock started and Gmail Sync will watch for their reply!`,
      });
    } catch (err) {
      setOutreachBanner({ type: 'error', text: err.message });
    } finally {
      setSavingWebForm(false);
    }
  }

  const hasSimulatedThreads = activeThreads.some((t) => t.mode === 'autonomous_sim');
  const readyWithEmail = activeThreads.filter(
    (t) => !isThreadNoHaggle(t) && isReadyToSend(t) && Boolean(getThreadEmail(t))
  );
  const needsEmailThreads = activeThreads.filter((t) => {
    if (isThreadNoHaggle(t) || t.mode === 'autonomous_sim') return false;
    const st = getThreadOutreachState(t);
    if (st.isBounced) return true;
    return isReadyToSend(t) && !getThreadEmail(t);
  });
  const autoHarvestableThreads = needsEmailThreads.filter(
    (t) => !(isThreadCraigslist(t) && harvestMeta[t.id])
  );
  const awaitingThreads = activeThreads.filter((t) => {
    if (t.mode === 'autonomous_sim') return false;
    const st = getThreadOutreachState(t);
    if (st.isBounced) return false;
    const isEffActive =
      t.status === 'active' ||
      Boolean(recentlySentIds[t.id]) ||
      st.alreadySentCurrentDraft ||
      st.looksLikeAutoAckHistory;
    return isEffActive && !freshCounterIds[t.id];
  });
  const closedThreads = activeThreads.filter(
    (t) => t.status === 'accepted' || t.status === 'walked_away'
  );
  const filteredThreads =
    statusFilter === 'ready'
      ? readyWithEmail
      : statusFilter === 'needs_email'
      ? needsEmailThreads
      : statusFilter === 'awaiting'
      ? awaitingThreads
      : statusFilter === 'closed'
      ? closedThreads
      : activeThreads;

  // Live Reverse-Bid Leaderboard: dealers who have submitted real bids
  const realBidThreads = [...activeThreads]
    .filter((t) => t.mode !== 'autonomous_sim' && (t.rounds_completed > 0 || t.savings_achieved > 0))
    .sort((a, b) => a.current_dealer_otd - b.current_dealer_otd);
  const topBidThread = realBidThreads[0] || null;
  const beatLeaderChallengers = topBidThread
    ? activeThreads.filter(
        (t) =>
          t.id !== topBidThread.id &&
          t.mode !== 'autonomous_sim' &&
          t.status !== 'walked_away' &&
          t.status !== 'accepted' &&
          Boolean(getThreadEmail(t))
      )
    : [];

  async function handleRunBeatTheLeader() {
    if (!topBidThread || !beatLeaderChallengers.length || !onStageBeatTheLeader) return;
    setStagingBeatLeader(true);
    setOutreachBanner(null);
    try {
      const staged = await onStageBeatTheLeader(topBidThread, beatLeaderChallengers);
      setRecentlySentIds((prev) => {
        const next = { ...prev };
        beatLeaderChallengers.forEach((c) => delete next[c.id]);
        return next;
      });
      setOutreachBanner({
        type: 'success',
        text: `Drafted "Beat ${fmtMoney(topBidThread.current_dealer_otd)} OTD" final-round challenge for ${staged} competing dealer${staged === 1 ? '' : 's'} — tap Send All Ready to fire!`,
      });
    } catch (err) {
      setOutreachBanner({ type: 'error', text: err.message });
    } finally {
      setStagingBeatLeader(false);
    }
  }

  const visibleDetailCards = showAllCards
    ? filteredThreads
    : filteredThreads.filter((t) => expandedCardIds[t.id] || freshCounterIds[t.id]);

  return (
    <section>
      {/* Clean Single-Row Header */}
      <div className="step-action-bar">
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="step-kicker">Step 3 of 3 · Reverse-Bid &amp; Async Gmail</div>
          <h1 className="page-title" style={{ marginBottom: 2 }}>
            Let Dealers Bid for You
          </h1>
          <p className="page-subtitle">
            Dealer emails are harvested automatically. Set your 24h Reverse-Bid rules, tap{' '}
            <strong>Send All Ready</strong>, and watch bids auto-sync.
          </p>
        </div>

        <div className="arena-controls">
          {!gmailAuthed ? (
            <GoogleAuthorizeButton
              id="btn-auth-gmail-bar"
              label="Connect Gmail"
              onClick={handleAuthorizeGmailInline}
            />
          ) : (
            <button
              id="btn-sync-all-gmail"
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={syncingAll || activeThreads.length === 0}
              onClick={() => handleSyncAllReplies({ interactive: true })}
            >
              <RefreshCw size={13} />
              {syncingAll
                ? 'Syncing…'
                : lastSyncedAt
                ? `Synced ${lastSyncedAt}`
                : 'Sync Replies'}
            </button>
          )}
          <button
            id="btn-open-quote-auditor"
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setAuditModalTarget({ thread: topBidThread || activeThreads[0] || null })}
          >
            <FileSearch size={13} /> Audit Quote
          </button>
          <button
            id="btn-toggle-arena-options"
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setOptionsOpen((v) => !v)}
          >
            <SlidersHorizontal size={13} />
            Playbook &amp; Options
            {optionsOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
        </div>
      </div>

      {/* Bumble Reverse-Bid vs Classic OTD Mode Pill Bar */}
      <div className="reverse-bid-bar">
        <div className="reverse-bid-toggle-group">
          <button
            id="btn-mode-reverse-bid"
            type="button"
            className={`seg-btn ${negotiationStyle === 'bumble_reverse_bid' ? 'active' : ''}`}
            onClick={() => {
              setNegotiationStyle('bumble_reverse_bid');
              if (vehicles.length > 0) handlePrepareRealOffers('bumble_reverse_bid');
            }}
            disabled={preparingReal}
          >
            <Clock size={13} /> Reverse-Bid (24h Clock)
          </button>
          <button
            id="btn-mode-direct-otd"
            type="button"
            className={`seg-btn ${negotiationStyle === 'direct_otd' ? 'active' : ''}`}
            onClick={() => {
              setNegotiationStyle('direct_otd');
              if (vehicles.length > 0) handlePrepareRealOffers('direct_otd');
            }}
            disabled={preparingReal}
          >
            <Mail size={13} /> Direct OTD Offer
          </button>
        </div>
        <div className="reverse-bid-hint">
          {negotiationStyle === 'bumble_reverse_bid' ? (
            <span>
              <strong>Bumble Mode:</strong> You make the first move — dealers get 24h to reply by
              email with their lowest OTD bid (no spam calls).
            </span>
          ) : (
            <span>
              <strong>Direct Mode:</strong> Opens with a firm itemized OTD anchor offer for each car.
            </span>
          )}
        </div>
      </div>

      {/* Collapsible Playbook, Timing & Advanced Options Drawer */}
      {optionsOpen && (
        <div className="panel" style={{ marginBottom: 16 }}>
          <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <select
                  id="arena-aggression"
                  className="select responsive-select"
                  value={aggression}
                  onChange={(e) => setAggression(e.target.value)}
                >
                  <option value="gentle">Gentle Target</option>
                  <option value="balanced">Balanced Target</option>
                  <option value="aggressive">Aggressive Target</option>
                </select>

                <button
                  id="btn-prepare-real-offers"
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={preparingReal || vehicles.length === 0}
                  onClick={() => handlePrepareRealOffers(negotiationStyle)}
                >
                  <Mail size={13} />
                  {preparingReal ? 'Redrafting…' : `Redraft All (${vehicles.length})`}
                </button>

                <button
                  id="btn-run-autonomous"
                  type="button"
                  className="btn btn-secondary btn-sm"
                  title="Dry-run simulation only — does not email dealers"
                  disabled={running || vehicles.length === 0}
                  onClick={handleRunAutonomous}
                >
                  <Zap size={13} />
                  {running ? 'Simulating…' : 'Practice Sim'}
                </button>

                <button
                  id="btn-open-outreach-settings"
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={onOpenSettings}
                >
                  Gmail / SMS Settings
                </button>
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  id="btn-toggle-dealer-playbook"
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setPlaybookOpen((v) => !v)}
                >
                  <Shield size={13} />
                  Dealer Playbook ({DEALER_GAMES_PLAYBOOK.length})
                  {playbookOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </button>
                <button
                  id="btn-toggle-fraud-shield"
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setFraudShieldOpen((v) => !v)}
                >
                  <ShieldCheck size={13} />
                  Private-Party Fraud Shield ({PRIVATE_PARTY_FRAUD_SHIELD.length})
                  {fraudShieldOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </button>
              </div>
            </div>

            <div className="inline-note" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <CalendarClock size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
              <span>
                <strong>{timing.window_label}</strong> ·{' '}
                <span className="mono">Leverage {timing.leverage_score}/100</span> ·{' '}
                {timing.days_left_in_month}d to Month-End · {timing.days_left_in_quarter}d to
                Quarter-End
              </span>
            </div>

            {fraudShieldOpen && (
              <div className="playbook-grid">
                {PRIVATE_PARTY_FRAUD_SHIELD.map((item) => (
                  <div key={item.id} className="playbook-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                      <h4>{item.title}</h4>
                      <span className="badge badge-red">{item.risk}</span>
                    </div>
                    <p className="playbook-detail">{item.rule}</p>
                  </div>
                ))}
              </div>
            )}

            {playbookOpen && (
              <div className="playbook-grid">
                {DEALER_GAMES_PLAYBOOK.map((game) => {
                  const targetStr = activeThreads[0]?.target_otd
                    ? fmtMoney(activeThreads[0].target_otd)
                    : 'my target OTD';
                  const vehStr = activeThreads[0]?.vehicle_label || 'vehicle';
                  const script = game.buildScript(targetStr, vehStr);
                  const copyId = `playbook-${game.id}`;
                  return (
                    <div key={game.id} className="playbook-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                        <h4>{game.title}</h4>
                        <span className="badge badge-neutral">{game.category}</span>
                      </div>
                      <p className="playbook-detail">
                        <strong>Counter:</strong> {game.counter_move}
                      </p>
                      <div className="playbook-script">&ldquo;{script}&rdquo;</div>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'auto' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => copyMessage(copyId, script)}
                        >
                          {copiedKey === copyId ? (
                            <>
                              <Check size={12} /> Copied
                            </>
                          ) : (
                            <>
                              <Copy size={12} /> Copy Script
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {hasSimulatedThreads && (
        <div
          role="alert"
          className="alert-banner"
          style={{
            background: 'var(--amber-soft)',
            color: 'var(--amber)',
            border: '1px solid rgba(161, 92, 7, 0.28)',
          }}
        >
          <span>
            <strong>Practice Simulation Shown (No Emails Sent):</strong> Switch back to real
            Reverse-Bid invites to email dealers.
          </span>
          <button
            id="btn-reset-sim-to-real"
            type="button"
            className="btn btn-primary btn-sm"
            disabled={preparingReal}
            onClick={() => handlePrepareRealOffers(negotiationStyle)}
          >
            <Mail size={13} />
            {preparingReal ? 'Resetting…' : 'Switch All to Real Invites'}
          </button>
        </div>
      )}

      {outreachBanner && (
        <div role="alert" className={`alert-banner ${outreachBanner.type}`}>
          <span>{outreachBanner.text}</span>
        </div>
      )}

      {/* Live Reverse-Bid Leader + 1-Tap "Beat #1" Final Round */}
      {topBidThread ? (
        <div className="winner-banner">
          <div style={{ minWidth: 0, flex: 1 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 12,
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                opacity: 0.85,
                marginBottom: 4,
              }}
            >
              <Trophy size={14} /> #1 Lowest Real OTD Bid
            </div>
            <h2>
              {topBidThread.dealer_name} — {topBidThread.vehicle_label}
            </h2>
            <p>
              Down from {fmtMoney(topBidThread.initial_otd)} OTD across {realBidThreads.length}{' '}
              responding dealer{realBidThreads.length === 1 ? '' : 's'}.
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
              <button
                id="btn-open-closing-wallet-leader"
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setClosingWalletThread(topBidThread)}
              >
                <Wallet size={13} /> Closing-Day Deal Wallet
              </button>
              {beatLeaderChallengers.length > 0 && (
                <button
                  id="btn-beat-the-leader"
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={stagingBeatLeader}
                  onClick={handleRunBeatTheLeader}
                >
                  <Flame size={13} />
                  {stagingBeatLeader
                    ? 'Drafting Final Round…'
                    : `Challenge ${beatLeaderChallengers.length} Other Dealer${
                        beatLeaderChallengers.length === 1 ? '' : 's'
                      } to Beat ${fmtMoney(topBidThread.current_dealer_otd)}`}
                </button>
              )}
            </div>
          </div>
          <div className="winner-figures">
            <div className="winner-stat">
              <span>#1 Real OTD</span>
              <strong>{fmtMoney(topBidThread.current_dealer_otd)}</strong>
            </div>
            <div className="winner-stat">
              <span>Saved</span>
              <strong style={{ color: '#a7f3d0' }}>
                -{fmtMoney(Math.max(0, topBidThread.initial_otd - topBidThread.current_dealer_otd))}
              </strong>
            </div>
          </div>
        </div>
      ) : (
        arenaBanner?.winner && (
          <div className="winner-banner">
            <div>
              <div style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.08em', opacity: 0.85, marginBottom: 4 }}>
                <Trophy size={13} /> Practice Simulation Forecast (Not Sent)
              </div>
              <h2>
                {arenaBanner.winner.dealer_name} — {arenaBanner.winner.vehicle_label}
              </h2>
              <p>{arenaBanner.summary}</p>
            </div>
            <div className="winner-figures">
              <div className="winner-stat">
                <span>Projected OTD</span>
                <strong>{fmtMoney(arenaBanner.winner.final_otd)}</strong>
              </div>
            </div>
          </div>
        )
      )}

      {activeThreads.length === 0 ? (
        <div className="panel panel-pad" style={{ textAlign: 'center', padding: '40px 20px' }}>
          <h2
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 28,
              fontWeight: 400,
              margin: '0 0 8px',
            }}
          >
            Ready to invite {vehicles.length} dealer{vehicles.length === 1 ? '' : 's'} to bid
          </h2>
          <p style={{ color: 'var(--ink-secondary)', maxWidth: 540, margin: '0 auto 20px' }}>
            We&apos;ll automatically harvest dealer emails and draft 24-hour Reverse-Bid invites so
            dealers compete for your business—nothing is sent until you tap Confirm.
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            {vehicles.length > 0 && (
              <button
                id="btn-draft-all-empty"
                type="button"
                className="btn btn-primary"
                disabled={preparingReal}
                onClick={() => handlePrepareRealOffers(negotiationStyle)}
              >
                <Sparkles size={15} />
                {preparingReal
                  ? 'Drafting Invites…'
                  : `Draft 24h Reverse-Bid Invites (${vehicles.length})`}
              </button>
            )}
            {vehicles.map((v) => (
              <button
                key={v.id}
                id={`btn-init-plan-${v.id}`}
                className="btn btn-secondary btn-sm"
                onClick={() => onInitCopilotPlan(v, aggression, negotiationStyle)}
              >
                <MessageSquare size={14} /> {v.year} {v.make} {v.model}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* Simple Status Tracker + Auto-Harvest + 1-Tap Send All Ready */}
          <div className="panel" style={{ marginBottom: 16 }}>
            <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
              <div style={{ minWidth: 0 }}>
                <h2 className="panel-title">
                  <ListChecks size={16} /> Simple Status Tracker
                </h2>
                <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                  {harvestingEmails
                    ? 'Harvesting dealer emails from dealership websites…'
                    : 'Tap any dealer row to inspect or edit their email draft.'}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                {autoHarvestableThreads.length > 0 && (
                  <button
                    id="btn-auto-harvest-emails"
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={harvestingEmails}
                    onClick={() => runAutoHarvest(autoHarvestableThreads, { silent: false })}
                  >
                    <Sparkles size={13} />
                    {harvestingEmails
                      ? 'Finding Emails…'
                      : `Auto-Find Emails (${autoHarvestableThreads.length})`}
                  </button>
                )}
                <button
                  id="btn-send-all-ready"
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={readyWithEmail.length === 0 || executingOutreach}
                  onClick={() => openBatchOutreachConfirmation('batch_gmail_send', readyWithEmail)}
                >
                  <Send size={13} />
                  Send All Ready ({readyWithEmail.length})
                </button>
                <button
                  id="btn-draft-all-ready"
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={readyWithEmail.length === 0 || executingOutreach}
                  onClick={() => openBatchOutreachConfirmation('batch_gmail_draft', readyWithEmail)}
                >
                  <FileEdit size={13} />
                  Draft All ({readyWithEmail.length})
                </button>
              </div>
            </div>

            <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="tracker-stats-grid">
                <button
                  id="tracker-filter-ready"
                  type="button"
                  className={`tracker-stat-tile ${statusFilter === 'ready' ? 'active' : ''}`}
                  onClick={() => toggleStatusFilter('ready')}
                >
                  <span>Ready to Send</span>
                  <strong style={{ color: readyWithEmail.length > 0 ? 'var(--success)' : undefined }}>
                    {readyWithEmail.length}
                  </strong>
                </button>
                <button
                  id="tracker-filter-needs-email"
                  type="button"
                  className={`tracker-stat-tile ${statusFilter === 'needs_email' ? 'active' : ''}`}
                  onClick={() => toggleStatusFilter('needs_email')}
                >
                  <span>Needs Email</span>
                  <strong style={{ color: needsEmailThreads.length > 0 ? 'var(--amber)' : undefined }}>
                    {needsEmailThreads.length}
                  </strong>
                </button>
                <button
                  id="tracker-filter-awaiting"
                  type="button"
                  className={`tracker-stat-tile ${statusFilter === 'awaiting' ? 'active' : ''}`}
                  onClick={() => toggleStatusFilter('awaiting')}
                >
                  <span>Awaiting Bid</span>
                  <strong>{awaitingThreads.length}</strong>
                </button>
                <button
                  id="tracker-filter-closed"
                  type="button"
                  className={`tracker-stat-tile ${statusFilter === 'closed' ? 'active' : ''}`}
                  onClick={() => toggleStatusFilter('closed')}
                >
                  <span>Closed / Won</span>
                  <strong>{closedThreads.length}</strong>
                </button>
              </div>

              <div className="tracker-rows">
                {filteredThreads.map((thread) => {
                  const rowEmail = dealerEmails[thread.id] ?? thread.dealer_email ?? '';
                  const trimmedEmail = rowEmail.trim();
                  const outreachState = getThreadOutreachState(thread);
                  const ready = isReadyToSend(thread);
                  const hMeta = harvestMeta[thread.id];
                  const veh = getVehicleForThread(thread);
                  const isEffActive =
                    !outreachState.isBounced &&
                    (thread.status === 'active' ||
                      Boolean(recentlySentIds[thread.id]) ||
                      outreachState.alreadySentCurrentDraft ||
                      outreachState.looksLikeAutoAckHistory);
                  const countdown = getBidCountdown(thread, isEffActive);
                  const isExpanded = Boolean(showAllCards || expandedCardIds[thread.id]);
                  const latestAgent = getLatestAgentMessage(thread);
                  const isNoHaggle = isThreadNoHaggle(thread);
                  const isCl = isThreadCraigslist(thread);
                  const isPrivate = isThreadPrivate(thread);
                  const contactUrl = hMeta?.contact_url || veh?.listing_url || '';
                  const rowPhone = (dealerPhones[thread.id] ?? thread.dealer_phone ?? hMeta?.phone ?? '').trim();
                  const isAutoAck = outreachState.hasAutoAckOnly || outreachState.looksLikeAutoAckHistory;

                  const rowBadgeClass =
                    thread.mode === 'autonomous_sim'
                      ? 'badge-amber'
                      : isNoHaggle
                      ? 'badge-neutral'
                      : outreachState.isBounced
                      ? 'badge-red'
                      : ready && !trimmedEmail
                      ? 'badge-amber'
                      : ready && trimmedEmail
                      ? 'badge-green'
                      : countdown?.expired
                      ? 'badge-red'
                      : isEffActive
                      ? 'badge-amber'
                      : statusBadge(thread);

                  const rowBadgeText =
                    thread.mode === 'autonomous_sim'
                      ? 'Practice Sim'
                      : isNoHaggle
                      ? 'Fixed Benchmark'
                      : outreachState.isBounced
                      ? 'Email Bounced'
                      : ready && !trimmedEmail
                      ? isCl
                        ? 'Craigslist Form'
                        : contactUrl
                        ? 'Web Form'
                        : 'Needs Email'
                      : ready && trimmedEmail
                      ? outreachState.sentCount > 0
                        ? `Counter Ready · Sent ${outreachState.sentCount}×`
                        : 'Ready to Send'
                      : countdown
                      ? isAutoAck
                        ? `${countdown.label} · Auto-Ack`
                        : countdown.label
                      : isEffActive
                      ? isAutoAck
                        ? 'Awaiting Bid · Auto-Ack'
                        : 'Sent · Awaiting Bid'
                      : statusLabel(thread);

                  return (
                    <div key={`tracker-${thread.id}`} className="tracker-row">
                      <div className="tracker-row-dealer">
                        <strong>
                          {formatDealerDisplayName(thread.dealer_name)}
                          {hMeta?.dealer_rating ? ` · ${hMeta.dealer_rating.toFixed(1)}★` : ''}
                        </strong>
                        <span>
                          {thread.vehicle_label}
                          {outreachState.isBounced ? (
                            <span style={{ color: 'var(--danger)', fontWeight: 600 }}>
                              {' '}
                              · {outreachState.bouncedEmail || 'Address'} bounced — try another email or Web Form
                            </span>
                          ) : isAutoAck ? (
                            ' · CRM auto-receipt ignored (awaiting real bid)'
                          ) : isPrivate ? (
                            ' · Private Party (Fraud Shield)'
                          ) : hMeta?.email_role && trimmedEmail ? (
                            ` · ${hMeta.email_role}`
                          ) : (
                            ''
                          )}
                        </span>
                      </div>

                      <div className="tracker-email-cell">
                        {isNoHaggle ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                            <span>No-Haggle · Use as OTD Ceiling</span>
                            {contactUrl && (
                              <a
                                href={contactUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn btn-ghost btn-sm"
                                style={{ fontSize: 11.5, padding: '2px 7px' }}
                              >
                                <ExternalLink size={11} /> View Listing
                              </a>
                            )}
                          </div>
                        ) : (
                          <>
                            <input
                              id={`tracker-email-${thread.id}`}
                              type="email"
                              className="input tracker-email-input"
                              placeholder={
                                isCl
                                  ? 'Craigslist relay (or use Quick-Send below)…'
                                  : harvestingEmails
                                  ? 'Finding dealer email…'
                                  : 'Dealer email (auto-saved)…'
                              }
                              value={rowEmail}
                              onChange={(e) =>
                                setDealerEmails((prev) => ({ ...prev, [thread.id]: e.target.value }))
                              }
                              onBlur={(e) => handleSaveEmailOnBlur(thread, e.target.value)}
                            />
                            {((!trimmedEmail && (contactUrl || hMeta?.staff_url || rowPhone || isCl)) ||
                              (outreachState.isBounced && latestAgent && (contactUrl || hMeta?.staff_url || rowPhone || isCl))) && (
                              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                                {rowPhone && (
                                  <a
                                    id={`btn-card-sms-${thread.id}`}
                                    href={`sms:${encodeURIComponent(rowPhone)}?body=${encodeURIComponent(
                                      buildShortSmsMessage(thread, isPrivate, isCl)
                                    )}`}
                                    className="btn btn-primary btn-sm"
                                    style={{ fontSize: 11.5, padding: '3px 8px' }}
                                    onClick={() =>
                                      setSmsOpenedIds((prev) => ({ ...prev, [thread.id]: true }))
                                    }
                                  >
                                    <Smartphone size={11} /> Text {isCl || isPrivate ? 'Seller' : 'Sales'} ({rowPhone})
                                  </a>
                                )}
                                {rowPhone && smsOpenedIds[thread.id] && !isEffActive && (
                                  <button
                                    id={`btn-mark-sms-sent-${thread.id}`}
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    style={{ fontSize: 11.5, padding: '3px 8px' }}
                                    onClick={() => handleMarkSmsSent(thread, rowPhone)}
                                  >
                                    <Check size={11} /> Mark SMS Sent
                                  </button>
                                )}
                                {latestAgent && (contactUrl || isCl) && (
                                  <button
                                    id={`btn-open-webform-${thread.id}`}
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    style={{ fontSize: 11.5, padding: '3px 8px' }}
                                    onClick={() =>
                                      setWebFormModal({
                                        thread,
                                        contactUrl,
                                        staffUrl: hMeta?.staff_url || '',
                                        phone: rowPhone,
                                        isCraigslist: isCl,
                                        isPrivateParty: isPrivate,
                                        messageText: latestAgent.content,
                                        subject: `24-Hour OTD Bid Request — ${thread.vehicle_label}`,
                                      })
                                    }
                                  >
                                    <Globe size={11} />
                                    {isCl ? 'Craigslist Quick-Send' : 'Web-Form Quick-Send'}
                                  </button>
                                )}
                                {!isCl && !isPrivate && hMeta?.staff_url && (
                                  <a
                                    id={`btn-open-staff-${thread.id}`}
                                    href={hMeta.staff_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="btn btn-secondary btn-sm"
                                    style={{ fontSize: 11.5, padding: '3px 8px' }}
                                  >
                                    <ExternalLink size={11} /> Open Staff Page
                                  </a>
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      <div className="tracker-row-otd">
                        <div>
                          <strong>{fmtMoney(thread.current_dealer_otd)}</strong>
                        </div>
                        <div style={{ fontSize: 11, color: isNoHaggle ? 'var(--ink-muted)' : 'var(--success)' }}>
                          {isNoHaggle ? 'Fixed OTD' : `Target ${fmtMoney(thread.target_otd)}`}
                        </div>
                      </div>

                      <div className="tracker-row-actions">
                        <span className={`badge ${rowBadgeClass}`}>{rowBadgeText}</span>
                        {ready && outreachState.sentCount > 0 && onUpdateContact && (
                          <button
                            id={`btn-mark-waiting-${thread.id}`}
                            type="button"
                            className="btn btn-secondary btn-sm"
                            title="Already sent — move to Awaiting Bid without re-sending"
                            style={{ padding: '3px 8px', fontSize: 11.5 }}
                            onClick={async () => {
                              setRecentlySentIds((prev) => ({ ...prev, [thread.id]: true }));
                              setFreshCounterIds((prev) => {
                                const next = { ...prev };
                                delete next[thread.id];
                                return next;
                              });
                              await onUpdateContact(thread, { status: 'active' });
                              setOutreachBanner({
                                type: 'info',
                                text: `Moved ${thread.dealer_name} to Awaiting Bid — it won't prompt to resend until a real dealer reply arrives.`,
                              });
                            }}
                          >
                            <Check size={11} /> Already Sent · Wait
                          </button>
                        )}
                        {countdown?.expired && onStageNudge && (
                          <button
                            id={`btn-nudge-${thread.id}`}
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '3px 8px', fontSize: 11.5 }}
                            onClick={async () => {
                              setRecentlySentIds((prev) => {
                                if (!prev[thread.id]) return prev;
                                const next = { ...prev };
                                delete next[thread.id];
                                return next;
                              });
                              await onStageNudge(thread);
                              setOutreachBanner({
                                type: 'success',
                                text: `Drafted final 12-hour nudge for ${thread.dealer_name} — tap Send All Ready to fire!`,
                              });
                            }}
                          >
                            <Bell size={11} /> 12h Nudge
                          </button>
                        )}
                        <button
                          id={`btn-toggle-card-${thread.id}`}
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ padding: '4px 8px', fontSize: 12 }}
                          onClick={() => toggleExpandCard(thread.id)}
                        >
                          {isExpanded ? (
                            <>
                              Hide <ChevronUp size={13} />
                            </>
                          ) : (
                            <>
                              Draft <ChevronDown size={13} />
                            </>
                          )}
                        </button>
                        {onDeleteNegotiation && (
                          <button
                            id={`btn-remove-thread-${thread.id}`}
                            type="button"
                            className="btn btn-ghost btn-sm"
                            title="Pass / Remove this dealer from tracker"
                            aria-label={`Remove ${thread.dealer_name}`}
                            style={{ padding: '4px 6px', color: 'var(--ink-muted)' }}
                            onClick={() => onDeleteNegotiation(thread.id)}
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  flexWrap: 'wrap',
                  paddingTop: 4,
                }}
              >
                <span style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                  {statusFilter !== 'all'
                    ? `Filtered: showing ${filteredThreads.length} of ${activeThreads.length} dealers`
                    : `${activeThreads.length} active dealer${activeThreads.length === 1 ? '' : 's'} tracked`}
                </span>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {statusFilter !== 'all' && (
                    <button
                      id="btn-clear-status-filter"
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setStatusFilter('all')}
                    >
                      Show All ({activeThreads.length})
                    </button>
                  )}
                  <button
                    id="btn-toggle-all-cards"
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setShowAllCards((v) => !v)}
                  >
                    {showAllCards
                      ? 'Collapse All Email Drafts'
                      : `Inspect All Email Drafts (${filteredThreads.length})`}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Expanded Dealer Cards (on-demand — keeps mobile clean & scannable!) */}
          {visibleDetailCards.length > 0 && (
            <div className="arena-grid">
              {visibleDetailCards.map((thread) => {
                const isSimulated = thread.mode === 'autonomous_sim';
                const saved = Math.max(0, thread.initial_otd - thread.current_dealer_otd);
                const latestAgent = getLatestAgentMessage(thread);
                const currentEmail = dealerEmails[thread.id] ?? thread.dealer_email ?? '';
                const currentPhone = dealerPhones[thread.id] ?? thread.dealer_phone ?? '';
                const syncCtx = getThreadSyncContext(thread);
                const isLinked = Boolean(syncCtx.threadId);
                const hasFreshCounter = Boolean(freshCounterIds[thread.id]);
                const outreachState = getThreadOutreachState(thread);
                const isCl = isThreadCraigslist(thread);
                const isPrivate = isThreadPrivate(thread);
                const isEffActive =
                  !outreachState.isBounced &&
                  (thread.status === 'active' ||
                    Boolean(recentlySentIds[thread.id]) ||
                    outreachState.alreadySentCurrentDraft ||
                    outreachState.looksLikeAutoAckHistory);
                const countdown = getBidCountdown(thread, isEffActive);
                const smsHref =
                  currentPhone && latestAgent
                    ? `sms:${encodeURIComponent(currentPhone)}?body=${encodeURIComponent(
                        buildShortSmsMessage(thread, isPrivate, isCl)
                      )}`
                    : null;
                const cardBadgeClass = outreachState.isBounced
                  ? 'badge-red'
                  : isEffActive
                  ? 'badge-amber'
                  : statusBadge(thread);
                const cardBadgeLabel = outreachState.isBounced
                  ? 'Email Bounced'
                  : isEffActive
                  ? 'Awaiting Bid'
                  : statusLabel(thread);

                return (
                  <article key={thread.id} className="panel thread-card">
                    <div className="panel-header">
                      <div style={{ minWidth: 0 }}>
                        <h3 className="panel-title">{formatDealerDisplayName(thread.dealer_name)}</h3>
                        <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                          {thread.vehicle_label} ·{' '}
                          {isSimulated
                            ? `Simulated ${thread.rounds_completed}-round preview`
                            : outreachState.isBounced
                            ? `${outreachState.bouncedEmail || 'Email'} bounced`
                            : thread.rounds_completed > 0
                            ? `${thread.rounds_completed} real round${thread.rounds_completed === 1 ? '' : 's'}`
                            : outreachState.sentCount > 0 || isEffActive
                            ? `Sent ${Math.max(1, outreachState.sentCount)}× · awaiting dealer bid`
                            : 'Round 1 (ready to send)'}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                        {countdown && (
                          <span className={`badge ${countdown.expired ? 'badge-red' : 'badge-amber'}`}>
                            <Clock size={11} /> {countdown.label}
                          </span>
                        )}
                        {isLinked && (
                          <span className="badge badge-green" title="Linked to your Gmail thread">
                            <Link2 size={11} /> Thread Linked
                          </span>
                        )}
                        {!isSimulated && saved > 0 && (
                          <span className="badge badge-green mono">
                            <TrendingDown size={12} /> -{fmtMoney(saved)}
                          </span>
                        )}
                        <span className={`badge ${cardBadgeClass}`}>{cardBadgeLabel}</span>
                      </div>
                    </div>

                    {hasFreshCounter && (
                      <div
                        style={{
                          padding: '8px 16px',
                          background: 'var(--success-soft)',
                          color: 'var(--success)',
                          fontSize: 12.5,
                          fontWeight: 600,
                          borderBottom: '1px solid var(--border-hairline)',
                        }}
                      >
                        New dealer bid synced — counter-offer drafted below.
                      </div>
                    )}

                    <div className="otd-ladder">
                      <div className="otd-step">
                        <span>Initial OTD</span>
                        <strong>{fmtMoney(thread.initial_otd)}</strong>
                      </div>
                      <div className="otd-step">
                        <span>Current OTD</span>
                        <strong style={{ color: 'var(--accent)' }}>
                          {fmtMoney(thread.current_dealer_otd)}
                        </strong>
                      </div>
                      <div className="otd-step">
                        <span>Target OTD</span>
                        <strong style={{ color: 'var(--success)' }}>{fmtMoney(thread.target_otd)}</strong>
                      </div>
                      <div className="otd-step">
                        <span>Walk-Away</span>
                        <strong style={{ color: 'var(--danger)' }}>
                          {fmtMoney(thread.walk_away_otd)}
                        </strong>
                      </div>
                    </div>

                    <div className="transcript">
                      {(thread.messages || []).map((msg, idx) => {
                        const copyId = `${thread.id}-${idx}`;
                        return (
                          <div key={idx} className={`turn-box ${msg.sender}`}>
                            <div className="turn-meta">
                              <span>
                                <strong>
                                  {msg.sender === 'agent' ? 'AutoScout Agent' : thread.dealer_name}
                                </strong>{' '}
                                · Round {msg.round} ·{' '}
                                <span className="mono">{(msg.action || '').replace(/_/g, ' ')}</span>
                                {msg.source === 'gmail_sync' && (
                                  <span className="badge badge-green" style={{ marginLeft: 6 }}>
                                    Synced from Gmail
                                  </span>
                                )}
                              </span>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                {msg.offer_otd && (
                                  <strong className="mono">{fmtMoney(msg.offer_otd)} OTD</strong>
                                )}
                                {msg.sender === 'agent' && (
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    style={{ padding: '2px 6px' }}
                                    onClick={() => copyMessage(copyId, msg.content)}
                                  >
                                    {copiedKey === copyId ? <Check size={12} /> : <Copy size={12} />}
                                  </button>
                                )}
                              </span>
                            </div>
                            <div style={{ whiteSpace: 'pre-wrap' }}>{msg.content}</div>
                            {msg.tactics_detected && msg.tactics_detected.length > 0 && (
                              <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                                {msg.tactics_detected.map((t, ti) => (
                                  <span key={ti} className="badge badge-red">
                                    <ShieldAlert size={11} /> {t}
                                  </span>
                                ))}
                              </div>
                            )}
                            {msg.rationale && <div className="turn-rationale">{msg.rationale}</div>}
                          </div>
                        );
                      })}
                    </div>

                    {latestAgent && (
                      <div className="outreach-bar">
                        {editingDraftId === thread.id && (
                          <div
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 8,
                              padding: 10,
                              borderRadius: 8,
                              background: 'var(--bg-surface)',
                              border: '1px solid var(--border-strong)',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                              <strong style={{ fontSize: 12.5 }}>Edit Email Draft &amp; Target OTD</strong>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <label htmlFor={`edit-target-${thread.id}`} style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                                  Target OTD ($):
                                </label>
                                <input
                                  id={`edit-target-${thread.id}`}
                                  type="number"
                                  className="input mono tracker-email-input"
                                  style={{ width: 110 }}
                                  value={draftEditTargetOtd}
                                  onChange={(e) => setDraftEditTargetOtd(e.target.value)}
                                />
                              </div>
                            </div>
                            <textarea
                              id={`edit-draft-text-${thread.id}`}
                              className="textarea"
                              rows={6}
                              value={draftEditText}
                              onChange={(e) => setDraftEditText(e.target.value)}
                            />
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => setEditingDraftId('')}
                                disabled={savingDraft}
                              >
                                Cancel
                              </button>
                              <button
                                id={`btn-save-draft-edit-${thread.id}`}
                                type="button"
                                className="btn btn-primary btn-sm"
                                disabled={savingDraft || !draftEditText.trim()}
                                onClick={async () => {
                                  setSavingDraft(true);
                                  try {
                                    await onSaveEditedDraft?.(
                                      thread,
                                      draftEditText,
                                      draftEditTargetOtd ? Number(draftEditTargetOtd) : null
                                    );
                                    setEditingDraftId('');
                                    setOutreachBanner({
                                      type: 'success',
                                      text: `Saved edited draft for ${thread.dealer_name}.`,
                                    });
                                  } catch (err) {
                                    setOutreachBanner({ type: 'error', text: err.message });
                                  } finally {
                                    setSavingDraft(false);
                                  }
                                }}
                              >
                                <Check size={13} /> {savingDraft ? 'Saving…' : 'Save Draft'}
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="field-grid" style={{ gap: 8 }}>
                          <input
                            id={`email-${thread.id}`}
                            type="email"
                            className="input tracker-email-input"
                            placeholder="Dealer email"
                            value={currentEmail}
                            onChange={(e) =>
                              setDealerEmails((prev) => ({ ...prev, [thread.id]: e.target.value }))
                            }
                            onBlur={(e) => handleSaveEmailOnBlur(thread, e.target.value)}
                          />
                          <input
                            id={`phone-${thread.id}`}
                            type="tel"
                            className="input mono tracker-email-input"
                            placeholder="Dealer phone (auto-saved)"
                            value={currentPhone}
                            onChange={(e) =>
                              setDealerPhones((prev) => ({ ...prev, [thread.id]: e.target.value }))
                            }
                            onBlur={(e) => handleSavePhoneOnBlur(thread, e.target.value)}
                          />
                        </div>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            id={`btn-gmail-send-${thread.id}`}
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => openOutreachConfirmation('gmail_send', thread)}
                          >
                            <Mail size={13} /> {isLinked ? 'Send Reply in Thread' : 'Send via Gmail'}
                          </button>
                          {onSaveEditedDraft && editingDraftId !== thread.id && (
                            <button
                              id={`btn-edit-draft-${thread.id}`}
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setEditingDraftId(thread.id);
                                setDraftEditText(latestAgent.content || '');
                                setDraftEditTargetOtd(String(thread.target_otd || ''));
                              }}
                            >
                              <Pencil size={13} /> Edit Draft
                            </button>
                          )}
                          <button
                            id={`btn-audit-card-${thread.id}`}
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setAuditModalTarget({ thread })}
                          >
                            <FileSearch size={13} /> Audit Quote
                          </button>
                          <button
                            id={`btn-wallet-card-${thread.id}`}
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setClosingWalletThread(thread)}
                          >
                            <Wallet size={13} /> Closing Wallet
                          </button>
                          <button
                            id={`btn-gmail-draft-${thread.id}`}
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => openOutreachConfirmation('gmail_draft', thread)}
                          >
                            <FileEdit size={13} /> Gmail Draft
                          </button>
                          <button
                            id={`btn-sync-thread-${thread.id}`}
                            type="button"
                            className="btn btn-ghost btn-sm"
                            disabled={syncingThreadId === thread.id}
                            onClick={() => handleSyncCard(thread)}
                          >
                            <RefreshCw size={13} />
                            {syncingThreadId === thread.id ? 'Syncing…' : 'Sync'}
                          </button>
                          {smsHref && (
                            <a href={smsHref} className="btn btn-ghost btn-sm">
                              <Smartphone size={13} /> SMS
                            </a>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="copilot-box">
                      <details>
                        <summary
                          style={{
                            cursor: 'pointer',
                            fontSize: 12.5,
                            fontWeight: 600,
                            color: 'var(--ink-secondary)',
                          }}
                        >
                          Log a phone call or text quote manually
                        </summary>
                        <div className="responsive-row-form" style={{ marginTop: 10 }}>
                          <input
                            id={`copilot-input-${thread.vehicle_id}`}
                            className="input"
                            placeholder="e.g., Dealer called with $26,800 OTD..."
                            value={replyInputs[thread.vehicle_id] || ''}
                            onChange={(e) =>
                              setReplyInputs((prev) => ({
                                ...prev,
                                [thread.vehicle_id]: e.target.value,
                              }))
                            }
                          />
                          <button
                            id={`btn-copilot-send-${thread.vehicle_id}`}
                            className="btn btn-primary btn-sm"
                            disabled={
                              submittingId === thread.vehicle_id ||
                              !(replyInputs[thread.vehicle_id] || '').trim()
                            }
                            onClick={() => handleDealerReply(thread)}
                          >
                            <Send size={13} /> Draft Counter
                          </button>
                        </div>
                      </details>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      <ConfirmActionModal
        open={Boolean(pendingAction)}
        title={pendingAction?.title || ''}
        actionLabel={pendingAction?.actionLabel || ''}
        target={pendingAction?.target || ''}
        subject={pendingAction?.subject || ''}
        itemCount={pendingAction?.itemCount || 1}
        recipientsList={pendingAction?.recipientsList || null}
        bodyPreview={pendingAction?.body || ''}
        busy={executingOutreach}
        busyLabel={batchProgress || 'Executing…'}
        onConfirm={confirmOutreach}
        onCancel={() => setPendingAction(null)}
      />

      <WebFormAssistModal
        open={Boolean(webFormModal)}
        thread={webFormModal?.thread || null}
        contactUrl={webFormModal?.contactUrl || ''}
        staffUrl={webFormModal?.staffUrl || ''}
        phone={webFormModal?.phone || ''}
        isCraigslist={Boolean(webFormModal?.isCraigslist)}
        isPrivateParty={Boolean(webFormModal?.isPrivateParty)}
        userEmail={userEmail}
        messageText={webFormModal?.messageText || ''}
        subject={webFormModal?.subject || ''}
        busy={savingWebForm}
        onMarkSent={handleMarkWebFormSent}
        onClose={() => setWebFormModal(null)}
      />

      <QuoteAuditorModal
        open={Boolean(auditModalTarget)}
        thread={auditModalTarget?.thread || null}
        location={profile?.location || ''}
        onInsertCounter={async (thread, auditRes) => {
          setRecentlySentIds((prev) => {
            if (!prev[thread.id]) return prev;
            const next = { ...prev };
            delete next[thread.id];
            return next;
          });
          await onStageAuditCounter?.(thread, auditRes);
          setOutreachBanner({
            type: 'success',
            text: `Staged line-by-line strike-out counter for ${formatDealerDisplayName(thread.dealer_name)} — tap Send All Ready to fire!`,
          });
        }}
        onClose={() => setAuditModalTarget(null)}
      />

      <ClosingWalletModal
        open={Boolean(closingWalletThread)}
        thread={closingWalletThread}
        vehicle={closingWalletThread ? getVehicleForThread(closingWalletThread) : null}
        onOpenInspection={onOpenInspection}
        onClose={() => setClosingWalletThread(null)}
      />
    </section>
  );
}
