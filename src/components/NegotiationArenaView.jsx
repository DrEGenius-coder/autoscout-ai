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
  Inbox,
  CalendarClock,
  Shield,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { api, fmtMoney } from '../services/api';
import { DEALER_GAMES_PLAYBOOK, getDealerTimingIntelligence } from '../../lib/negotiation';
import {
  createGmailDraft,
  fetchNewDealerReplies,
  getThreadSyncContext,
  sendGmailMessage,
} from '../services/gmailOutreach';
import { getAccessToken, hasValidAccessToken, subscribeGmailAuth } from '../services/googleAuth';
import ConfirmActionModal from './ConfirmActionModal';
import GoogleAuthorizeButton from './GoogleAuthorizeButton';

function statusBadge(thread) {
  if (thread.mode === 'autonomous_sim') return 'badge-amber';
  if (thread.status === 'accepted') return 'badge-green';
  if (thread.status === 'walked_away') return 'badge-red';
  if (thread.status === 'drafting') return 'badge-neutral';
  return 'badge-amber';
}

function statusLabel(thread) {
  if (thread.mode === 'autonomous_sim') return 'Practice Sim (Not Sent)';
  if (thread.status === 'drafting') return 'Opening Offer Ready';
  if (thread.status === 'active') return 'Sent · Awaiting Reply';
  if (thread.status === 'countered') return 'Counter-Offer Ready';
  if (thread.status === 'accepted') return 'Deal Accepted';
  if (thread.status === 'walked_away') return 'Walked Away';
  return String(thread.status || 'active').replace('_', ' ');
}

export default function NegotiationArenaView({
  userEmail = '',
  vehicles,
  negotiations,
  runtimeConfig,
  onPrepareOpeningOffers,
  onRunAutonomous,
  onInitCopilotPlan,
  onSubmitDealerReply,
  onRecordOutreach,
  onOpenSettings,
}) {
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
  const [playbookOpen, setPlaybookOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);
  const [executingOutreach, setExecutingOutreach] = useState(false);
  const [outreachBanner, setOutreachBanner] = useState(null);
  const autoSyncedRef = useRef(false);
  const timing = useMemo(() => getDealerTimingIntelligence(), []);

  useEffect(() => {
    setGmailAuthed(hasValidAccessToken());
    return subscribeGmailAuth(setGmailAuthed);
  }, []);

  const syncSingleThread = useCallback(
    async (thread, { interactive = true } = {}) => {
      const emailOverride = (dealerEmails[thread.id] ?? thread.dealer_email ?? '').trim();
      const { threadId, replies, checked } = await fetchNewDealerReplies({
        negotiation: thread,
        dealerEmailOverride: emailOverride,
        userEmail,
        interactive,
      });

      let currentDoc = thread;
      let importedCount = 0;
      for (const reply of replies) {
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

      return { importedCount, checked, threadId };
    },
    [dealerEmails, userEmail, onSubmitDealerReply]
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
        let checkedCount = 0;
        const newlyUpdated = {};

        for (const t of threads) {
          const ctx = getThreadSyncContext(t);
          const hasEmail = Boolean((dealerEmails[t.id] ?? t.dealer_email ?? '').trim());
          if (!ctx.threadId && !hasEmail) continue;

          const res = await syncSingleThread(t, { interactive });
          if (res.checked) checkedCount += 1;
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
            text: `Synced ${totalNew} new dealer repl${totalNew === 1 ? 'y' : 'ies'} from Gmail and drafted updated counter-offer${totalNew === 1 ? '' : 's'} — review and tap Send Reply in Thread.`,
          });
        } else if (!silentIfNone) {
          setOutreachBanner({
            type: 'info',
            text:
              checkedCount > 0
                ? `Checked ${checkedCount} Gmail thread${checkedCount === 1 ? '' : 's'} at ${timeLabel} — no new dealer replies yet.`
                : 'Send an offer via Gmail (or enter a dealer email on a card) first so AutoScout AI knows which Gmail threads to watch.',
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

  // Silently sync dealer replies on mount if Gmail is already connected!
  useEffect(() => {
    if (gmailAuthed && (negotiations || []).length > 0 && !autoSyncedRef.current) {
      autoSyncedRef.current = true;
      handleSyncAllReplies({ interactive: false, silentIfNone: true });
    }
  }, [gmailAuthed, negotiations, handleSyncAllReplies]);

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
      } else if (!res.checked) {
        setOutreachBanner({
          type: 'info',
          text: `Enter ${thread.dealer_name}'s email or send your opening offer via Gmail to link the thread.`,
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

  async function handlePrepareRealOffers() {
    setPreparingReal(true);
    setArenaBanner(null);
    setOutreachBanner(null);
    try {
      await onPrepareOpeningOffers?.(aggression);
      setOutreachBanner({
        type: 'success',
        text: `Drafted clean Round-1 Opening Offers for ${vehicles.length} car${vehicles.length === 1 ? '' : 's'}. Enter each dealer's email and tap Send via Gmail when ready.`,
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

  function getLatestAgentMessage(thread) {
    const agentMsgs = (thread.messages || []).filter((m) => m.sender === 'agent');
    return agentMsgs[agentMsgs.length - 1] || null;
  }

  async function handleAuthorizeGmailInline() {
    setOutreachBanner(null);
    try {
      await getAccessToken({ interactive: true, prompt: 'consent' });
      setGmailAuthed(true);
      setOutreachBanner({
        type: 'success',
        text: 'Gmail connected — you can now send offers in-thread and sync dealer replies automatically.',
      });
    } catch (err) {
      setOutreachBanner({ type: 'error', text: err.message });
    }
  }

  function openOutreachConfirmation(channel, thread) {
    const latest = getLatestAgentMessage(thread);
    if (!latest) return;
    const email = (dealerEmails[thread.id] ?? thread.dealer_email ?? '').trim();
    const phone = (dealerPhones[thread.id] ?? thread.dealer_phone ?? '').trim();
    const ctx = getThreadSyncContext(thread);
    const subject = ctx.lastSubject || `Out-The-Door Offer — ${thread.vehicle_label}`;

    if ((channel === 'gmail_draft' || channel === 'gmail_send') && !email) {
      setOutreachBanner({ type: 'error', text: `Enter a dealer email address for ${thread.dealer_name} first.` });
      return;
    }
    if (channel === 'sms_twilio' && !phone) {
      setOutreachBanner({ type: 'error', text: `Enter a dealer phone number for ${thread.dealer_name} first.` });
      return;
    }

    const isInThread = Boolean(ctx.threadId);
    setPendingAction({
      channel,
      thread,
      target: channel === 'sms_twilio' ? phone : email,
      subject: channel === 'sms_twilio' ? '' : subject,
      body: latest.content,
      threadId: ctx.threadId,
      inReplyTo: ctx.lastRfcMessageId,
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

  async function confirmOutreach() {
    if (!pendingAction) return;
    setExecutingOutreach(true);
    setOutreachBanner(null);
    try {
      const { channel, thread, target, subject, body, threadId, inReplyTo } = pendingAction;
      if (channel === 'gmail_draft') {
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
          text: `Saved Gmail draft to ${target}${res?.threadId ? ' (linked to thread for automatic reply sync)' : ''}.`,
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
            ...(thread.status === 'drafting' ? { status: 'active' } : {}),
          }
        );
        setFreshCounterIds((prev) => {
          const next = { ...prev };
          delete next[thread.id];
          return next;
        });
        setOutreachBanner({
          type: 'success',
          text: `Sent email to ${target} via Gmail. Tap "Sync Dealer Replies" anytime to pull their response automatically.`,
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
          text: `Sent SMS via Twilio to ${target} (SID: ${res?.sid || 'queued'}).`,
        });
      }
      setPendingAction(null);
    } catch (err) {
      setOutreachBanner({ type: 'error', text: err.message });
    } finally {
      setExecutingOutreach(false);
    }
  }

  const activeThreads = negotiations || [];
  const hasSimulatedThreads = activeThreads.some((t) => t.mode === 'autonomous_sim');
  const realNegotiatedThreads = activeThreads.filter(
    (t) => t.mode !== 'autonomous_sim' && (t.rounds_completed > 0 || t.savings_achieved > 0)
  );
  const bestThread =
    realNegotiatedThreads.length > 0
      ? (() => {
          const accepted = realNegotiatedThreads.filter((n) => n.status === 'accepted');
          const pool = accepted.length > 0 ? accepted : realNegotiatedThreads;
          const top = [...pool].sort((a, b) => a.current_dealer_otd - b.current_dealer_otd)[0];
          return {
            isSimulated: false,
            dealer_name: top.dealer_name,
            vehicle_label: top.vehicle_label,
            initial_otd: top.initial_otd,
            final_otd: top.current_dealer_otd,
            savings: Math.max(0, top.initial_otd - top.current_dealer_otd),
            status: top.status,
          };
        })()
      : arenaBanner?.winner
      ? { ...arenaBanner.winner, isSimulated: true }
      : null;

  return (
    <section>
      <div className="step-action-bar">
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="step-kicker">Step 3 of 3 · Real Async Dealer Negotiation</div>
          <h1 className="page-title" style={{ marginBottom: 2 }}>
            Negotiate Across Dealers
          </h1>
          <p className="page-subtitle">
            Review your tailored Opening Offer for each dealer, send via Gmail, and sync real
            dealer replies automatically in-thread.
          </p>
        </div>

        <div className="arena-controls">
          <select
            id="arena-aggression"
            className="select responsive-select"
            value={aggression}
            onChange={(e) => setAggression(e.target.value)}
          >
            <option value="gentle">Gentle Strategy</option>
            <option value="balanced">Balanced Strategy</option>
            <option value="aggressive">Aggressive Strategy</option>
          </select>

          <button
            id="btn-prepare-real-offers"
            type="button"
            className="btn btn-primary"
            disabled={preparingReal || vehicles.length === 0}
            onClick={handlePrepareRealOffers}
          >
            <Mail size={15} />
            {preparingReal
              ? 'Drafting Offers…'
              : `Draft Real Opening Offers (${vehicles.length})`}
          </button>

          <button
            id="btn-run-autonomous"
            type="button"
            className="btn btn-secondary"
            title="Preview how a 4-round simulated negotiation might play out (does not email dealers)"
            disabled={running || vehicles.length === 0}
            onClick={handleRunAutonomous}
          >
            <Zap size={14} />
            {running ? 'Simulating…' : 'Practice Sim'}
          </button>
        </div>
      </div>

      {/* 1-Click Gmail Connect + Async Reply Sync Bar */}
      <div className="alert-banner info">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Inbox size={16} />
          <span>
            <strong>Async Gmail Thread Sync:</strong>{' '}
            {gmailAuthed
              ? `Connected${lastSyncedAt ? ` · Last checked ${lastSyncedAt}` : ''} — dealer replies sync directly from your Gmail threads.`
              : 'Connect Gmail with normal Google sign-in to send in-thread offers and auto-import dealer replies.'}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {!gmailAuthed ? (
            <GoogleAuthorizeButton
              id="btn-auth-gmail-bar"
              label="Connect Gmail with Google"
              onClick={handleAuthorizeGmailInline}
            />
          ) : (
            <button
              id="btn-sync-all-gmail"
              type="button"
              className="btn btn-primary btn-sm"
              disabled={syncingAll || activeThreads.length === 0}
              onClick={() => handleSyncAllReplies({ interactive: true })}
            >
              <RefreshCw size={13} />
              {syncingAll ? 'Checking Gmail…' : 'Sync Dealer Replies'}
            </button>
          )}
          <button
            id="btn-open-outreach-settings"
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onOpenSettings}
          >
            Settings
          </button>
        </div>
      </div>

      {/* Live Calendar Timing Leverage Strip + Dealer-Beating Playbook Toggle */}
      <div
        className={`timing-leverage-bar ${
          timing.is_year_end || timing.is_quarter_end || timing.is_month_end ? 'peak' : ''
        }`}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', flex: 1, minWidth: 0 }}>
          <CalendarClock size={16} style={{ color: 'var(--accent)', flexShrink: 0 }} />
          <div style={{ fontSize: 13 }}>
            <strong>{timing.window_label}</strong>{' '}
            <span className="badge badge-green mono" style={{ marginLeft: 4 }}>
              Leverage {timing.leverage_score}/100
            </span>
            <span style={{ color: 'var(--ink-secondary)', marginLeft: 8 }}>
              {timing.days_left_in_month}d to Month-End · {timing.days_left_in_quarter}d to
              Quarter-End
            </span>
          </div>
        </div>
        <button
          id="btn-toggle-dealer-playbook"
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setPlaybookOpen((v) => !v)}
        >
          <Shield size={13} />
          Dealer-Beating Playbook ({DEALER_GAMES_PLAYBOOK.length})
          {playbookOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      </div>

      {playbookOpen && (
        <div className="panel" style={{ marginBottom: 18 }}>
          <div className="panel-header">
            <h2 className="panel-title">
              <Shield size={15} /> Beat Dealer Games &amp; Quota Timing Playbook
            </h2>
            <span className="badge badge-green">Auto-Applied to All Drafted Offers</span>
          </div>
          <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="inline-note" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <strong style={{ color: 'var(--accent)' }}>
                Current Timing Edge ({timing.window_label}):
              </strong>
              {timing.pro_tips.map((tip, i) => (
                <div key={i} style={{ fontSize: 12.5 }}>
                  • {tip}
                </div>
              ))}
            </div>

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
                      <strong>Why they do it:</strong> {game.dealer_motive}
                    </p>
                    <p className="playbook-detail">
                      <strong>Your counter:</strong> {game.counter_move}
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
                            <Copy size={12} /> Copy Counter-Script
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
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
            <strong>Practice Simulation Shown (No Emails Sent):</strong> These 4-round transcripts
            were generated as a dry-run preview—the dealers have not been contacted yet. Switch to
            clean <strong>Real Opening Offers</strong> to start your actual Round 1 via Gmail.
          </span>
          <button
            id="btn-reset-sim-to-real"
            type="button"
            className="btn btn-primary btn-sm"
            disabled={preparingReal}
            onClick={handlePrepareRealOffers}
          >
            <Mail size={13} />
            {preparingReal ? 'Resetting…' : 'Switch All to Real Opening Offers'}
          </button>
        </div>
      )}

      {outreachBanner && (
        <div role="alert" className={`alert-banner ${outreachBanner.type}`}>
          <span>{outreachBanner.text}</span>
        </div>
      )}

      {bestThread && (
        <div className="winner-banner">
          <div>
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
              <Trophy size={14} />{' '}
              {bestThread.isSimulated
                ? 'Practice Simulation Forecast (Not Sent)'
                : 'Leading Real Dealer OTD Quote'}
            </div>
            <h2>
              {bestThread.dealer_name} — {bestThread.vehicle_label}
            </h2>
            <p>
              {bestThread.isSimulated
                ? arenaBanner?.summary || 'Simulated 4-round preview of expected dealer concessions.'
                : `Negotiated down from ${fmtMoney(bestThread.initial_otd)} OTD based on real dealer replies.`}
            </p>
          </div>
          <div className="winner-figures">
            <div className="winner-stat">
              <span>{bestThread.isSimulated ? 'Projected OTD' : 'Best Real OTD'}</span>
              <strong>{fmtMoney(bestThread.final_otd)}</strong>
            </div>
            <div className="winner-stat">
              <span>{bestThread.isSimulated ? 'Est. Savings' : 'Total Saved'}</span>
              <strong style={{ color: '#a7f3d0' }}>-{fmtMoney(bestThread.savings)}</strong>
            </div>
          </div>
        </div>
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
            Ready to negotiate {vehicles.length} shortlisted car{vehicles.length === 1 ? '' : 's'}
          </h2>
          <p style={{ color: 'var(--ink-secondary)', maxWidth: 540, margin: '0 auto 20px' }}>
            Tap <strong>Draft Real Opening Offers</strong> above to generate clean Round-1 OTD
            emails for every shortlisted dealer—nothing is sent until you approve.
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            {vehicles.map((v) => (
              <button
                key={v.id}
                id={`btn-init-plan-${v.id}`}
                className="btn btn-secondary btn-sm"
                onClick={() => onInitCopilotPlan(v, aggression)}
              >
                <MessageSquare size={14} /> Draft Opening Offer: {v.year} {v.make} {v.model}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="arena-grid">
          {activeThreads.map((thread) => {
            const isSimulated = thread.mode === 'autonomous_sim';
            const saved = Math.max(0, thread.initial_otd - thread.current_dealer_otd);
            const latestAgent = getLatestAgentMessage(thread);
            const currentEmail = dealerEmails[thread.id] ?? thread.dealer_email ?? '';
            const currentPhone = dealerPhones[thread.id] ?? thread.dealer_phone ?? '';
            const syncCtx = getThreadSyncContext(thread);
            const isLinked = Boolean(syncCtx.threadId);
            const hasFreshCounter = Boolean(freshCounterIds[thread.id]);
            const smsHref =
              currentPhone && latestAgent
                ? `sms:${encodeURIComponent(currentPhone)}?body=${encodeURIComponent(latestAgent.content)}`
                : null;

            return (
              <article key={thread.id} className="panel thread-card">
                <div className="panel-header">
                  <div style={{ minWidth: 0 }}>
                    <h3 className="panel-title">{thread.dealer_name}</h3>
                    <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                      {thread.vehicle_label} ·{' '}
                      {isSimulated
                        ? `Simulated ${thread.rounds_completed}-round preview`
                        : thread.rounds_completed === 0
                        ? 'Opening offer (not sent yet)'
                        : `${thread.rounds_completed} real round${thread.rounds_completed === 1 ? '' : 's'}`}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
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
                    <span className={`badge ${statusBadge(thread)}`}>{statusLabel(thread)}</span>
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
                    New dealer email synced — counter-offer drafted below. Tap &ldquo;Send Reply in
                    Thread&rdquo; when ready.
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

                {thread.leverage_points?.length > 0 && (
                  <div
                    style={{
                      padding: '10px 18px',
                      borderBottom: '1px solid var(--border-hairline)',
                      fontSize: 12.5,
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    <strong>Active Leverage:</strong> {thread.leverage_points.join(' · ')}
                  </div>
                )}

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

                {/* Real Gmail In-Thread Send, Sync & SMS Controls */}
                {latestAgent && (
                  <div className="outreach-bar">
                    <div className="field-grid" style={{ gap: 8 }}>
                      <input
                        id={`email-${thread.id}`}
                        className="input"
                        style={{ padding: '6px 9px', fontSize: 13 }}
                        placeholder="Dealer email (used to send & sync replies)"
                        value={currentEmail}
                        onChange={(e) =>
                          setDealerEmails((prev) => ({ ...prev, [thread.id]: e.target.value }))
                        }
                      />
                      <input
                        id={`phone-${thread.id}`}
                        className="input mono"
                        style={{ padding: '6px 9px', fontSize: 13 }}
                        placeholder="Dealer phone (optional SMS)"
                        value={currentPhone}
                        onChange={(e) =>
                          setDealerPhones((prev) => ({ ...prev, [thread.id]: e.target.value }))
                        }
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
                      <button
                        id={`btn-gmail-draft-${thread.id}`}
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => openOutreachConfirmation('gmail_draft', thread)}
                      >
                        <FileEdit size={13} /> Save Draft
                      </button>
                      <button
                        id={`btn-sync-thread-${thread.id}`}
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={syncingThreadId === thread.id}
                        onClick={() => handleSyncCard(thread)}
                      >
                        <RefreshCw size={13} />
                        {syncingThreadId === thread.id ? 'Syncing…' : 'Sync Replies'}
                      </button>
                      {smsHref && (
                        <a href={smsHref} className="btn btn-ghost btn-sm">
                          <Smartphone size={13} /> SMS
                        </a>
                      )}
                    </div>
                    {thread.outreach_log?.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                        {thread.outreach_log.slice(-3).map((entry, oi) => (
                          <span key={oi} className="badge badge-neutral">
                            {entry.channel.toUpperCase()}: {entry.action.replace(/_/g, ' ')}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Collapsible Fallback for Phone / SMS Quotes (no copy/paste required for Gmail!) */}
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

      <ConfirmActionModal
        open={Boolean(pendingAction)}
        title={pendingAction?.title || ''}
        actionLabel={pendingAction?.actionLabel || ''}
        target={pendingAction?.target || ''}
        subject={pendingAction?.subject || ''}
        itemCount={1}
        bodyPreview={pendingAction?.body || ''}
        busy={executingOutreach}
        onConfirm={confirmOutreach}
        onCancel={() => setPendingAction(null)}
      />
    </section>
  );
}
