import { useEffect, useRef, useState } from 'react';
import {
  Send,
  Sparkles,
  Trash2,
  Wrench,
  SlidersHorizontal,
  CheckCircle2,
  Plus,
  Check,
  Search,
  X,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Highlighter,
  BookOpen,
  ShieldCheck,
} from 'lucide-react';
import { api, fmtMoney } from '../services/api';
import { getModelGuide } from '../../lib/catalog';
import RichMessage from './RichMessage';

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
    title: 'Recommend reliable SUVs & hybrids',
    detail: 'Rank top models under my budget with years to avoid',
    prompt: 'Recommend the most reliable used compact SUVs or hybrids under $28,000 for 14,000 miles/yr.',
  },
  {
    title: 'Best budget sedans & commuters',
    detail: 'Low-TCO, high-MPG models under $22,000',
    prompt: 'Recommend the best low-cost, reliable used sedans or hatchbacks under $22,000.',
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
];

function modelKey(m) {
  return `${String(m.make || '').trim().toLowerCase()}::${String(m.model || '').trim().toLowerCase()}`;
}

export default function ConciergeView({
  user,
  profile,
  vehicles,
  consideredModels,
  messages,
  runtimeConfig,
  onSaveProfile,
  onSendChat,
  onClearChat,
  onAddConsideredModel,
  onAddHighlightedModel,
  onRemoveConsideredModel,
  onFindCarsForConsidered,
  onOpenModelGuide,
}) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [form, setForm] = useState(profile);
  const [savingProfile, setSavingProfile] = useState(false);
  const [criteriaOpen, setCriteriaOpen] = useState(false);
  const [quickModelInput, setQuickModelInput] = useState('');
  const [addingModelKey, setAddingModelKey] = useState('');
  const [highlightTip, setHighlightTip] = useState(null);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const [recs, setRecs] = useState([]);
  const messagesBoxRef = useRef(null);

  useEffect(() => {
    setForm(profile);
  }, [profile]);

  useEffect(() => {
    if (messages.length > 0 && messagesBoxRef.current) {
      messagesBoxRef.current.scrollTop = messagesBoxRef.current.scrollHeight;
    }
  }, [messages, sending]);

  // Dismiss highlight popover when clicking elsewhere
  useEffect(() => {
    function handleDocDown(e) {
      if (e.target.closest?.('.highlight-popover')) return;
      setHighlightTip(null);
    }
    document.addEventListener('mousedown', handleDocDown);
    return () => document.removeEventListener('mousedown', handleDocDown);
  }, []);

  const consideredSet = new Set((consideredModels || []).map(modelKey));

  function showToast(msg) {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  }

  function handleChatSelection() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      setHighlightTip(null);
      return;
    }
    const text = sel.toString().replace(/\s+/g, ' ').trim();
    if (text.length < 3 || text.length > 56) {
      setHighlightTip(null);
      return;
    }
    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (!rect.width) return;
    setHighlightTip({
      text,
      top: Math.max(76, rect.top - 46),
      left: Math.min(window.innerWidth - 260, Math.max(16, rect.left + rect.width / 2 - 115)),
    });
  }

  async function handleConfirmHighlight() {
    if (!highlightTip?.text) return;
    const picked = highlightTip.text;
    setHighlightTip(null);
    window.getSelection()?.removeAllRanges();
    setError('');
    try {
      const saved = await onAddHighlightedModel(picked);
      if (saved) showToast(`Added ${saved.make} ${saved.model} to Models in Consideration`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleToggleSuggestedModel(modelObj) {
    const key = modelKey(modelObj);
    const existing = (consideredModels || []).find((m) => modelKey(m) === key);
    setAddingModelKey(key);
    setError('');
    try {
      if (existing) {
        await onRemoveConsideredModel(existing.id);
        showToast(`Removed ${modelObj.make} ${modelObj.model}`);
      } else {
        await onAddConsideredModel(modelObj);
        showToast(`Added ${modelObj.make} ${modelObj.model} to Consideration`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setAddingModelKey('');
    }
  }

  async function handleQuickAddModel(e) {
    e.preventDefault();
    if (!quickModelInput.trim()) return;
    setError('');
    try {
      const saved = await onAddHighlightedModel(quickModelInput.trim());
      setQuickModelInput('');
      if (saved) showToast(`Added ${saved.make} ${saved.model} to Consideration`);
    } catch (err) {
      setError(err.message);
    }
  }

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
          top_n: 5,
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
            Explore reliable models with the concierge, <strong>highlight any model name</strong> or
            click <strong>+ Consider</strong> on suggested cards, then launch a live search for real cars
            for sale.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {user && messages.length > 0 && (
            <button id="btn-clear-chat" className="btn btn-ghost btn-sm" onClick={onClearChat}>
              <Trash2 size={14} /> Clear chat
            </button>
          )}
        </div>
      </div>

      {toast && (
        <div role="status" className="alert-banner success">
          <span>
            <CheckCircle2 size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {toast}
          </span>
        </div>
      )}

      {error && (
        <div role="alert" className="alert-banner error">
          <span>{error}</span>
        </div>
      )}

      {/* Floating Highlight-to-Consider Popover */}
      {highlightTip && (
        <div
          className="highlight-popover"
          style={{ top: highlightTip.top, left: highlightTip.left }}
        >
          <button
            id="btn-highlight-add"
            type="button"
            className="btn btn-primary btn-sm"
            onMouseDown={(e) => {
              e.preventDefault();
              handleConfirmHighlight();
            }}
          >
            <Highlighter size={13} /> Add &ldquo;{highlightTip.text.slice(0, 26)}&rdquo; to Consideration
          </button>
        </div>
      )}

      <div className="concierge-grid">
        {/* Main Chat Workspace */}
        <div className="panel chat-panel">
          <div className="panel-header">
            <h2 className="panel-title">
              <Sparkles size={16} />
              {hasGemini ? `AutoScout Agent (${runtimeConfig.geminiModel})` : 'AutoScout Concierge'}
            </h2>
            <span className="badge badge-neutral" style={{ gap: 5 }}>
              <Highlighter size={11} /> Tip: Highlight any car name in chat to add it
            </span>
          </div>

          <div className="chat-messages" ref={messagesBoxRef} onMouseUp={handleChatSelection}>
            {messages.length === 0 ? (
              <div className="chat-empty">
                <h2>Which cars belong on your consideration list?</h2>
                <p>
                  Ask for reliable models by budget, body style, or commute. Every suggested car appears
                  as a clickable card you can save straight into <strong>Models in Consideration</strong>.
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

                  <div className="msg-bubble">
                    {m.role === 'assistant' ? <RichMessage content={m.content} /> : m.content}
                  </div>

                  {/* Interactive Click-to-Consider Model Cards inside Chat */}
                  {m.role === 'assistant' && m.suggested_models && m.suggested_models.length > 0 && (
                    <div className="suggested-models-strip">
                      {m.suggested_models.map((sm, si) => {
                        const key = modelKey(sm);
                        const isSaved = consideredSet.has(key);
                        const busy = addingModelKey === key;
                        const guide = getModelGuide(sm.make, sm.model);
                        return (
                          <div
                            key={`${key}-${si}`}
                            className={`model-pick-card ${isSaved ? 'picked' : ''}`}
                          >
                            <div className="model-pick-head">
                              <div>
                                <strong>
                                  {sm.make} {sm.model}
                                </strong>
                                <div className="model-pick-meta">
                                  {sm.recommended_years || '2020-2024'}
                                  {sm.estimated_used_price
                                    ? ` · ~${fmtMoney(sm.estimated_used_price)}`
                                    : ''}
                                  {sm.mpg_combined ? ` · ${sm.mpg_combined} MPG` : ''}
                                </div>
                              </div>
                              {sm.reliability_score > 0 && (
                                <span className="badge badge-green mono">
                                  {sm.reliability_score}/100
                                </span>
                              )}
                            </div>

                            {guide.found && guide.safety_awards?.iihs && (
                              <div className="safety-mini-line">
                                <ShieldCheck size={12} style={{ flexShrink: 0 }} />
                                <span>{guide.safety_awards.iihs}</span>
                              </div>
                            )}

                            {sm.expert_note && (
                              <p className="model-pick-note">{sm.expert_note}</p>
                            )}

                            <div className="model-pick-actions">
                              <button
                                id={`btn-pick-${slugId(key)}-${si}`}
                                type="button"
                                className={`btn btn-sm ${isSaved ? 'btn-primary' : 'btn-secondary'}`}
                                style={{ flex: 1 }}
                                disabled={busy}
                                onClick={() => handleToggleSuggestedModel(sm)}
                              >
                                {isSaved ? (
                                  <>
                                    <Check size={13} /> Saved
                                  </>
                                ) : (
                                  <>
                                    <Plus size={13} /> Consider
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                title="View Trim Levels, Safety Awards & Expert Reviews"
                                onClick={() => onOpenModelGuide?.(sm.make, sm.model)}
                              >
                                <BookOpen size={13} /> Trims &amp; Reviews
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))
            )}
            {sending && (
              <div className="msg-row assistant">
                <div className="msg-bubble" style={{ color: 'var(--ink-muted)' }}>
                  Analyzing reliable models &amp; preparing recommendations…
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
              placeholder="Ask for reliable SUVs under $25k, compare trims, or paste a listing..."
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

        {/* Right Sidebar: Models in Consideration Tray + Collapsible Buyer Criteria */}
        <aside className="sidebar-stack">
          <div className="panel consideration-tray">
            <div className="panel-header">
              <h2 className="panel-title">
                <Bookmark size={15} /> Models in Consideration
              </h2>
              <span className="badge badge-green mono">{consideredModels.length}</span>
            </div>

            <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {consideredModels.length === 0 ? (
                <div className="inline-note" style={{ margin: 0 }}>
                  No models saved yet. Ask the concierge for recommendations, click{' '}
                  <strong>+ Consider</strong> on any model card, or{' '}
                  <strong>highlight any model name</strong> in chat.
                </div>
              ) : (
                <div className="considered-list">
                  {consideredModels.map((m) => (
                    <div key={m.id} className="considered-item">
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="considered-name">
                          {m.make} {m.model} {m.preferred_trim ? `(${m.preferred_trim})` : ''}
                        </div>
                        <div className="considered-meta">
                          {m.recommended_years || '2020-2024'}
                          {m.target_price_max ? ` · ≤ ${fmtMoney(m.target_price_max)}` : ''}
                          {m.reliability_score > 0 ? ` · Rel ${m.reliability_score}` : ''}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 2, flexShrink: 0 }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          title="Trim levels, safety awards & reviews"
                          onClick={() => onOpenModelGuide?.(m.make, m.model, m.preferred_trim || '')}
                        >
                          <BookOpen size={13} />
                        </button>
                        <button
                          id={`btn-remove-considered-${m.id}`}
                          type="button"
                          className="btn btn-ghost btn-sm"
                          title="Remove from consideration"
                          onClick={() => onRemoveConsideredModel(m.id)}
                        >
                          <X size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleQuickAddModel} style={{ display: 'flex', gap: 6 }}>
                <input
                  id="quick-add-model-input"
                  className="input"
                  style={{ padding: '7px 10px', fontSize: 13 }}
                  placeholder="Quick add (e.g., 2022 Mazda CX-5)"
                  value={quickModelInput}
                  onChange={(e) => setQuickModelInput(e.target.value)}
                />
                <button
                  id="btn-quick-add-model"
                  type="submit"
                  className="btn btn-secondary btn-sm"
                  disabled={!quickModelInput.trim()}
                >
                  <Plus size={14} /> Add
                </button>
              </form>

              <button
                id="btn-find-suitable-cars"
                type="button"
                className="btn btn-primary"
                style={{ width: '100%' }}
                disabled={consideredModels.length === 0}
                onClick={onFindCarsForConsidered}
              >
                <Search size={15} />
                {consideredModels.length > 0
                  ? `Find Suitable Cars for Sale (${consideredModels.length})`
                  : 'Add Models to Find Cars'}
              </button>
            </div>
          </div>

          {/* Collapsible Buyer Criteria & Instant Catalog Matcher */}
          <div className="panel">
            <button
              id="btn-toggle-criteria"
              type="button"
              className="panel-header"
              style={{
                width: '100%',
                background: 'transparent',
                border: 'none',
                borderBottom: criteriaOpen ? '1px solid var(--border-hairline)' : 'none',
                cursor: 'pointer',
              }}
              onClick={() => setCriteriaOpen((v) => !v)}
            >
              <span className="panel-title">
                <SlidersHorizontal size={15} /> Buyer Criteria ({fmtMoney(form.budget_max)} ·{' '}
                {form.location || 'US'})
              </span>
              {criteriaOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>

            {criteriaOpen && (
              <div className="panel-pad">
                <div className="field-grid" style={{ marginBottom: 12 }}>
                  <div className="field">
                    <label htmlFor="prof-location">City / ZIP</label>
                    <input
                      id="prof-location"
                      className="input"
                      value={form.location || ''}
                      onChange={(e) => setForm({ ...form, location: e.target.value })}
                    />
                  </div>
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
                    <label htmlFor="prof-max-miles">Max Mileage</label>
                    <input
                      id="prof-max-miles"
                      type="number"
                      className="input mono"
                      step={5000}
                      value={form.max_mileage || 60000}
                      onChange={(e) => setForm({ ...form, max_mileage: e.target.value })}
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
                  className="btn btn-secondary"
                  style={{ width: '100%' }}
                  disabled={savingProfile}
                  onClick={saveProfileAndRecommend}
                >
                  <CheckCircle2 size={15} />
                  {savingProfile ? 'Saving & Matching…' : 'Save Criteria & Suggest Models'}
                </button>

                {recs.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 14 }}>
                    <p className="section-label" style={{ marginBottom: 2 }}>
                      Quick-Add Matches
                    </p>
                    {recs.map((r, i) => {
                      const key = modelKey(r);
                      const isSaved = consideredSet.has(key);
                      return (
                        <div key={i} className="considered-item">
                          <div>
                            <div className="considered-name">
                              {r.make} {r.model}
                            </div>
                            <div className="considered-meta">
                              {r.recommended_years} · ~{fmtMoney(r.estimated_used_price)} · Rel.{' '}
                              {r.reliability_score}
                            </div>
                          </div>
                          <button
                            type="button"
                            className={`btn btn-sm ${isSaved ? 'btn-primary' : 'btn-secondary'}`}
                            onClick={() =>
                              handleToggleSuggestedModel({
                                make: r.make,
                                model: r.model,
                                recommended_years: r.recommended_years,
                                target_price_max: Math.min(
                                  Number(form.budget_max || 28000),
                                  r.estimated_used_price + 2000
                                ),
                                estimated_used_price: r.estimated_used_price,
                                body_style: r.body_style,
                                reliability_score: r.reliability_score,
                                mpg_combined: r.mpg_combined,
                                expert_note: r.expert_note,
                                avoid_years: r.avoid_years,
                              })
                            }
                          >
                            {isSaved ? <Check size={13} /> : <Plus size={13} />}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}

function slugId(s) {
  return String(s || '').replace(/[^a-z0-9]+/gi, '-');
}
