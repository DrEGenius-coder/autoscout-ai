import { useEffect, useRef, useState } from 'react';
import {
  Send,
  Sparkles,
  Trash2,
  CheckCircle2,
  Plus,
  Check,
  Search,
  X,
  Bookmark,
  Highlighter,
  BookOpen,
  ShieldCheck,
  ArrowRight,
} from 'lucide-react';
import { fmtMoney } from '../services/api';
import { getModelGuide } from '../../lib/catalog';
import RichMessage from './RichMessage';

const STARTERS = [
  {
    title: 'Sporty SUVs with sharp handling',
    detail: 'Mazda CX-30 / CX-50, BMW X3, Acura RDX',
    prompt: 'Recommend sporty compact SUVs with great handling and reliability under $32,000.',
  },
  {
    title: 'Reliable hybrids & commuters',
    detail: 'High-MPG, low-cost models under $26,000',
    prompt: 'Recommend the most reliable used hybrids or sedans under $26,000 for daily commuting.',
  },
  {
    title: 'Best family & road-trip SUVs',
    detail: 'Top safety awards, AWD, and cargo room',
    prompt: 'Recommend the safest, most reliable AWD SUVs for family road trips under $30,000.',
  },
  {
    title: 'Compare my saved shortlist',
    detail: 'Rank Est. OTD, 5-year TCO, and dealer leverage',
    prompt: 'Compare my shortlist and tell me which dealer has the most room to negotiate.',
  },
];

function modelKey(m) {
  return `${String(m.make || '').trim().toLowerCase()}::${String(m.model || '').trim().toLowerCase()}`;
}

function slugId(s) {
  return String(s || '').replace(/[^a-z0-9]+/gi, '-');
}

export default function ConciergeView({
  user,
  consideredModels,
  messages,
  runtimeConfig,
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
  const [quickModelInput, setQuickModelInput] = useState('');
  const [addingModelKey, setAddingModelKey] = useState('');
  const [highlightTip, setHighlightTip] = useState(null);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const messagesBoxRef = useRef(null);

  useEffect(() => {
    if (messages.length > 0 && messagesBoxRef.current) {
      messagesBoxRef.current.scrollTop = messagesBoxRef.current.scrollHeight;
    }
  }, [messages, sending]);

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
    setTimeout(() => setToast(''), 2600);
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
      if (saved) showToast(`Added ${saved.make} ${saved.model}`);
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
        showToast(`Saved ${modelObj.make} ${modelObj.model} — ready to search local cars`);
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
      if (saved) showToast(`Saved ${saved.make} ${saved.model}`);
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

  const hasGemini = Boolean(runtimeConfig.geminiApiKey);

  return (
    <section>
      {/* Step 1 Header + Always-Visible Next-Step Bar */}
      <div className="step-action-bar">
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="step-kicker">Step 1 of 3 · Choose Models</div>
          <h1 className="page-title" style={{ marginBottom: 2 }}>
            Pick the Models You Want
          </h1>
          <p className="page-subtitle">
            Tell the concierge what you like (driving feel, budget, or what you drive now), tap{' '}
            <strong>+ Consider</strong>, then search local inventory.
          </p>
        </div>

        <button
          id="btn-find-cars-top"
          type="button"
          className="btn btn-primary step-cta-btn"
          disabled={consideredModels.length === 0}
          onClick={onFindCarsForConsidered}
        >
          <Search size={15} />
          {consideredModels.length > 0
            ? `Find Local Cars (${consideredModels.length})`
            : 'Pick a Model First'}
          {consideredModels.length > 0 && <ArrowRight size={15} />}
        </button>
      </div>

      {/* Compact Mobile-First Saved Models Strip (visible right above chat, never buried!) */}
      <div className="saved-models-strip">
        <div className="saved-models-chips">
          <span className="saved-models-label">
            <Bookmark size={13} /> Watching ({consideredModels.length}):
          </span>
          {consideredModels.length === 0 ? (
            <span style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
              None yet — ask below or type a model name
            </span>
          ) : (
            consideredModels.map((m) => (
              <span key={m.id} className="considered-chip">
                <strong>
                  {m.make} {m.model}
                </strong>
                <button
                  type="button"
                  title="Trims, Safety & Reviews"
                  onClick={() => onOpenModelGuide?.(m.make, m.model, m.preferred_trim || '')}
                >
                  <BookOpen size={12} />
                </button>
                <button
                  id={`btn-remove-considered-${m.id}`}
                  type="button"
                  aria-label={`Remove ${m.make} ${m.model}`}
                  onClick={() => onRemoveConsideredModel(m.id)}
                >
                  <X size={13} />
                </button>
              </span>
            ))
          )}
        </div>

        <form onSubmit={handleQuickAddModel} className="inline-add-form">
          <input
            id="quick-add-model-input"
            className="input"
            placeholder="+ Type model (e.g. Mazda CX-50)"
            value={quickModelInput}
            onChange={(e) => setQuickModelInput(e.target.value)}
          />
          <button
            id="btn-quick-add-model"
            type="submit"
            className="btn btn-secondary btn-sm"
            disabled={!quickModelInput.trim()}
          >
            Add
          </button>
        </form>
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
            <Highlighter size={13} /> Watch &ldquo;{highlightTip.text.slice(0, 24)}&rdquo;
          </button>
        </div>
      )}

      {/* Clean Single-Focus Chat Panel */}
      <div className="panel chat-panel chat-panel-wide">
        <div className="panel-header">
          <h2 className="panel-title">
            <Sparkles size={16} />
            {hasGemini ? `AutoScout Concierge (${runtimeConfig.geminiModel})` : 'AutoScout Concierge'}
          </h2>
          {user && messages.length > 0 && (
            <button id="btn-clear-chat" className="btn btn-ghost btn-sm" onClick={onClearChat}>
              <Trash2 size={14} /> Clear chat
            </button>
          )}
        </div>

        <div className="chat-messages" ref={messagesBoxRef} onMouseUp={handleChatSelection}>
          {messages.length === 0 ? (
            <div className="chat-empty">
              <h2>What kind of car are you looking for?</h2>
              <p>
                Tell me what you drive now, what matters most (handling, comfort, reliability,
                budget), or tap a starter below.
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
                <div className="msg-bubble">
                  {m.role === 'assistant' ? <RichMessage content={m.content} /> : m.content}
                </div>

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
                              </div>
                            </div>
                            {sm.reliability_score > 0 && (
                              <span className="badge badge-green mono">
                                Rel {sm.reliability_score}
                              </span>
                            )}
                          </div>

                          {guide.found && guide.safety_awards?.iihs && (
                            <div className="safety-mini-line">
                              <ShieldCheck size={12} style={{ flexShrink: 0 }} />
                              <span>{guide.safety_awards.iihs}</span>
                            </div>
                          )}

                          {sm.expert_note && <p className="model-pick-note">{sm.expert_note}</p>}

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
                                  <Check size={13} /> Watching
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
                Finding the best-matching models &amp; trim picks…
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
            placeholder="e.g., Moving from a Macan GTS, liked a sporty Mazda, handling matters..."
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
    </section>
  );
}
