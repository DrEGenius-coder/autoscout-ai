import { useEffect, useRef, useState } from 'react';
import {
  Send,
  Sparkles,
  Trash2,
  Wrench,
  SlidersHorizontal,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import { api, fmtMoney } from '../services/api';

const BODY_OPTIONS = [
  { id: 'compact_suv', label: 'Compact SUV' },
  { id: 'midsize_suv', label: 'Midsize SUV' },
  { id: 'sedan', label: 'Sedan' },
  { id: 'hatchback', label: 'Hatchback' },
  { id: 'truck', label: 'Truck' },
];

const FUEL_OPTIONS = [
  { id: 'hybrid', label: 'Hybrid' },
  { id: 'gas', label: 'Gas' },
  { id: 'ev', label: 'Electric (EV)' },
];

const STARTERS = [
  {
    title: 'Recommend reliable cars',
    detail: 'Rank top models under my budget with years to avoid',
    prompt: 'Recommend the most reliable used compact SUVs or hybrids under $28,000 for 14,000 miles/yr.',
  },
  {
    title: 'Compare my shortlist',
    detail: 'Normalize OTD prices, 5-year TCO, and negotiation leverage',
    prompt: 'Compare all vehicles in my shortlist and tell me which dealer has the most room to negotiate.',
  },
  {
    title: 'Run autonomous negotiation',
    detail: 'Pit competing shortlisted dealers against each other',
    prompt: 'Run an autonomous multi-dealer negotiation across my shortlisted vehicles and show me the winning OTD deal.',
  },
  {
    title: 'Check VIN & NHTSA recalls',
    detail: 'Decode live specs, safety recalls & consumer complaints',
    prompt: 'Check VIN 2T3RWRFV4NW123456 for specs, NHTSA safety recalls, and owner complaints.',
  },
];

export default function ConciergeView({
  user,
  profile,
  vehicles,
  messages,
  runtimeConfig,
  onSaveProfile,
  onSendChat,
  onClearChat,
  onNavigate,
}) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [form, setForm] = useState(profile);
  const [savingProfile, setSavingProfile] = useState(false);
  const [recs, setRecs] = useState([]);
  const [error, setError] = useState('');
  const messagesBoxRef = useRef(null);

  useEffect(() => {
    setForm(profile);
  }, [profile]);

  useEffect(() => {
    if (messages.length > 0 && messagesBoxRef.current) {
      messagesBoxRef.current.scrollTop = messagesBoxRef.current.scrollHeight;
    }
  }, [messages, sending]);

  async function handleSend(textOverride) {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;
    setInput('');
    setError('');
    setSending(true);
    try {
      await onSendChat(text);
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  function toggleArrayField(field, value) {
    setForm((prev) => {
      const cur = prev[field] || [];
      const next = cur.includes(value) ? cur.filter((x) => x !== value) : [...cur, value];
      return { ...prev, [field]: next };
    });
  }

  async function saveProfileAndRecommend() {
    setSavingProfile(true);
    setError('');
    try {
      const updated = await onSaveProfile({
        budget_max: Number(form.budget_max),
        max_mileage: Number(form.max_mileage || 60000),
        annual_miles: Number(form.annual_miles),
        down_payment: Number(form.down_payment),
        tax_rate: Number(form.tax_rate),
        location: form.location,
        body_styles: form.body_styles,
        fuel_types: form.fuel_types,
      });
      if (updated) {
        const recRes = await api.recommend({
          budget_max: updated.budget_max,
          body_styles: updated.body_styles,
          fuel_types: updated.fuel_types,
          priorities: updated.priorities,
          annual_miles: updated.annual_miles,
          top_n: 4,
        });
        setRecs(recRes.recommendations || []);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingProfile(false);
    }
  }

  const hasGemini = Boolean(runtimeConfig.geminiApiKey);

  return (
    <section>
      <div className="page-header">
        <div>
          <h1 className="page-title">AI Buying Concierge</h1>
          <p className="page-subtitle">
            Paste a listing URL or VIN, ask for reliable model recommendations, or instruct the agent to
            compare and negotiate across your shortlisted dealers.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            id="btn-jump-arena"
            className="btn btn-secondary btn-sm"
            onClick={() => onNavigate('negotiation')}
          >
            Open Negotiation Arena <ArrowRight size={14} />
          </button>
          {user && messages.length > 0 && (
            <button id="btn-clear-chat" className="btn btn-ghost btn-sm" onClick={onClearChat}>
              <Trash2 size={14} /> Clear chat
            </button>
          )}
        </div>
      </div>

      {error && (
        <div role="alert" className="alert-banner error">
          <span>{error}</span>
        </div>
      )}

      <div className="concierge-grid">
        <div className="panel chat-panel">
          <div className="panel-header">
            <h2 className="panel-title">
              <Sparkles size={16} />
              {hasGemini ? `AutoScout Agent (${runtimeConfig.geminiModel})` : 'AutoScout Buying Agent'}
            </h2>
            <span className={`badge ${hasGemini ? 'badge-green' : 'badge-neutral'}`}>
              {hasGemini ? 'Live AI Reasoning Active' : `${vehicles.length} Cars in Shortlist`}
            </span>
          </div>

          <div className="chat-messages" ref={messagesBoxRef}>
            {messages.length === 0 ? (
              <div className="chat-empty">
                <h2>What car are we hunting down today?</h2>
                <p>
                  Every recommendation is grounded in live NHTSA safety checks, Out-The-Door fee math,
                  5-year TCO modeling, and multi-dealer negotiation strategies.
                </p>
                <div className="starter-grid">
                  {STARTERS.map((s, idx) => (
                    <button
                      key={idx}
                      id={`starter-prompt-${idx}`}
                      className="starter-btn"
                      onClick={() => handleSend(s.prompt)}
                    >
                      <strong>{s.title}</strong>
                      <span>{s.detail}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div key={m.id} className={`msg-row ${m.role}`}>
                  {m.tool_calls && m.tool_calls.length > 0 && (
                    <div className="tool-trace-list">
                      {m.tool_calls.map((tc, i) => (
                        <div key={i} className="tool-chip" title={JSON.stringify(tc.args)}>
                          <Wrench size={12} />
                          <span className="mono">{tc.name}</span>
                          <span>· {tc.summary}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="msg-bubble">{m.content}</div>
                </div>
              ))
            )}
            {sending && (
              <div className="msg-row assistant">
                <div className="msg-bubble" style={{ color: 'var(--ink-muted)' }}>
                  Running automotive analysis &amp; synthesizing recommendations…
                </div>
              </div>
            )}
          </div>

          <form
            className="chat-composer"
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
          >
            <textarea
              id="chat-input"
              className="textarea"
              rows={1}
              placeholder="Paste a listing URL or VIN, ask for recommendations, or say 'negotiate my shortlist'..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
            />
            <button
              id="btn-send-chat"
              type="submit"
              className="btn btn-primary"
              disabled={sending || !input.trim()}
            >
              <Send size={15} /> Send
            </button>
          </form>
        </div>

        <aside className="sidebar-stack">
          <div className="panel panel-pad">
            <h2 className="panel-title" style={{ marginBottom: 14 }}>
              <SlidersHorizontal size={15} /> Buyer Profile &amp; Discovery
            </h2>

            <div className="field-grid" style={{ marginBottom: 12 }}>
              <div className="field">
                <label htmlFor="prof-budget">Max Budget ($)</label>
                <input
                  id="prof-budget"
                  type="number"
                  className="input mono"
                  step={500}
                  value={form.budget_max || 28000}
                  onChange={(e) => setForm({ ...form, budget_max: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="prof-miles">Annual Miles</label>
                <input
                  id="prof-miles"
                  type="number"
                  className="input mono"
                  step={1000}
                  value={form.annual_miles || 12000}
                  onChange={(e) => setForm({ ...form, annual_miles: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="prof-down">Down Payment ($)</label>
                <input
                  id="prof-down"
                  type="number"
                  className="input mono"
                  step={500}
                  value={form.down_payment || 5000}
                  onChange={(e) => setForm({ ...form, down_payment: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="prof-tax">Sales Tax Rate</label>
                <input
                  id="prof-tax"
                  type="number"
                  className="input mono"
                  step={0.0025}
                  value={form.tax_rate ?? 0.0825}
                  onChange={(e) => setForm({ ...form, tax_rate: e.target.value })}
                />
              </div>
            </div>

            <div className="field" style={{ marginBottom: 10 }}>
              <label>Body Styles</label>
              <div className="pill-toggle-row">
                {BODY_OPTIONS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    className={`pill-toggle ${(form.body_styles || []).includes(b.id) ? 'selected' : ''}`}
                    onClick={() => toggleArrayField('body_styles', b.id)}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field" style={{ marginBottom: 14 }}>
              <label>Powertrain</label>
              <div className="pill-toggle-row">
                {FUEL_OPTIONS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`pill-toggle ${(form.fuel_types || []).includes(f.id) ? 'selected' : ''}`}
                    onClick={() => toggleArrayField('fuel_types', f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              id="btn-save-profile"
              className="btn btn-primary"
              style={{ width: '100%' }}
              disabled={savingProfile}
              onClick={saveProfileAndRecommend}
            >
              <CheckCircle2 size={15} />
              {savingProfile ? 'Saving & Ranking…' : 'Save Profile & Find Matches'}
            </button>
          </div>

          {recs.length > 0 && (
            <div className="panel panel-pad">
              <p className="section-label">Top Reliability Matches ({recs.length})</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {recs.map((r, i) => (
                  <div
                    key={i}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 9,
                      background: 'var(--bg-canvas)',
                      border: '1px solid var(--border-hairline)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <strong>
                        {r.make} {r.model}
                      </strong>
                      <span className="badge badge-green">{r.match_score}/100</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
                      Target {r.recommended_years} · Est. {fmtMoney(r.estimated_used_price)} ·{' '}
                      {r.mpg_combined} MPG · Rel. {r.reliability_score}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 5 }}>
                      {r.expert_note}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
