import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Copy, FileSearch, Send, ShieldAlert, X } from 'lucide-react';
import { auditDealerQuote } from '../../lib/quoteAuditor';
import { fmtMoney } from '../services/api';

const SAMPLE_QUOTE = `Selling Price: $26,900
Dealer Doc Fee: $899
Appearance Protection Package: $1,495
Reconditioning Fee: $1,295
Nitrogen & VIN Etch: $598
GA TAVT Tax: $2,120
Title & Tag: $42
Total Out-The-Door: $33,349`;

export default function QuoteAuditorModal({
  open,
  thread = null,
  location = '',
  onInsertCounter,
  onClose,
}) {
  const [quoteText, setQuoteText] = useState('');
  const [audit, setAudit] = useState(null);
  const [copied, setCopied] = useState(false);
  const [inserting, setInserting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQuoteText('');
    setAudit(null);
    setCopied(false);
  }, [open, thread?.id]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !inserting) onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, inserting, onClose]);

  if (!open) return null;

  function runAudit(textOverride) {
    const raw = (textOverride ?? quoteText).trim();
    if (!raw) return;
    const res = auditDealerQuote({
      quoteText: raw,
      stateOrLocation: location,
      vehicleLabel: thread?.vehicle_label || 'vehicle',
      dealerName: thread?.dealer_name || 'Sales Team',
      targetOtd: thread?.target_otd || null,
    });
    setAudit(res);
  }

  function handleCopyReply() {
    if (!audit?.strike_out_reply) return;
    navigator.clipboard?.writeText(audit.strike_out_reply);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function handleInsertIntoThread() {
    if (!thread || !audit?.strike_out_reply || !onInsertCounter) return;
    setInserting(true);
    try {
      await onInsertCounter(thread, audit);
      onClose();
    } finally {
      setInserting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card modal-card-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="quote-auditor-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="panel-header">
          <div style={{ minWidth: 0 }}>
            <h2 id="quote-auditor-title" className="panel-title">
              <FileSearch size={16} /> Buyer&apos;s Order / Quote Line-Item Auditor
            </h2>
            <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
              {thread
                ? `${thread.dealer_name} · ${thread.vehicle_label}`
                : 'Paste any dealer email quote or worksheet breakdown to expose hidden fees'}
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 8, flexWrap: 'wrap' }}>
              <label htmlFor="quote-auditor-input" className="section-label" style={{ margin: 0 }}>
                Paste Dealer Quote or Worksheet Lines
              </label>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ fontSize: 12, padding: '2px 8px' }}
                onClick={() => {
                  setQuoteText(SAMPLE_QUOTE);
                  runAudit(SAMPLE_QUOTE);
                }}
              >
                Load Example Worksheet
              </button>
            </div>
            <textarea
              id="quote-auditor-input"
              className="textarea"
              rows={5}
              placeholder="Paste lines like:&#10;Selling Price: $26,900&#10;Doc Fee: $899&#10;Appearance Package: $1,495&#10;Tax: $2,120&#10;Total OTD: $31,414"
              value={quoteText}
              onChange={(e) => setQuoteText(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
              <button
                id="btn-run-quote-audit"
                type="button"
                className="btn btn-primary btn-sm"
                disabled={!quoteText.trim()}
                onClick={() => runAudit()}
              >
                <FileSearch size={13} /> Audit Every Line Item
              </button>
            </div>
          </div>

          {audit && (
            <>
              <div className="kpi-row" style={{ marginBottom: 0 }}>
                <div className="kpi-card">
                  <span>Quoted OTD</span>
                  <strong>{fmtMoney(audit.summary.quoted_otd)}</strong>
                </div>
                <div className="kpi-card">
                  <span>Junk Fees / Excess Found</span>
                  <strong style={{ color: audit.summary.total_savings_found > 0 ? 'var(--danger)' : 'var(--success)' }}>
                    {audit.summary.total_savings_found > 0
                      ? `-${fmtMoney(audit.summary.total_savings_found)}`
                      : '$0 Clean'}
                  </strong>
                </div>
                <div className="kpi-card">
                  <span>Clean Fair OTD</span>
                  <strong style={{ color: 'var(--success)' }}>{fmtMoney(audit.summary.clean_otd)}</strong>
                </div>
              </div>

              {audit.warnings.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {audit.warnings.map((w, i) => (
                    <div
                      key={i}
                      className="flag-item"
                      style={{
                        background: w.severity === 'critical' || w.severity === 'high' ? 'var(--danger-soft)' : 'var(--amber-soft)',
                        color: w.severity === 'critical' || w.severity === 'high' ? 'var(--danger)' : 'var(--amber)',
                      }}
                    >
                      <ShieldAlert size={15} style={{ flexShrink: 0 }} />
                      <div style={{ fontSize: 12.5 }}>
                        <strong>{w.title}:</strong> {w.detail}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {audit.items.length > 0 && (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Line Item</th>
                        <th>Amount</th>
                        <th>Audit Verdict</th>
                      </tr>
                    </thead>
                    <tbody>
                      {audit.items.map((item, idx) => (
                        <tr key={idx}>
                          <td>{item.label}</td>
                          <td className="mono">
                            <strong>{fmtMoney(item.amount)}</strong>
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                item.category === 'junk_addon'
                                  ? 'badge-red'
                                  : item.category === 'gov_fee'
                                  ? 'badge-green'
                                  : item.flagged
                                  ? 'badge-amber'
                                  : 'badge-neutral'
                              }`}
                            >
                              {item.verdict}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div>
                <p className="section-label" style={{ marginBottom: 6 }}>
                  Surgical Line-by-Line Strike-Out Reply
                </p>
                <div
                  style={{
                    whiteSpace: 'pre-wrap',
                    fontSize: 13,
                    lineHeight: 1.45,
                    background: 'var(--bg-canvas)',
                    border: '1px solid var(--border-hairline)',
                    borderRadius: 8,
                    padding: 12,
                    maxHeight: 190,
                    overflowY: 'auto',
                  }}
                >
                  {audit.strike_out_reply}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyReply}>
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  {copied ? 'Copied!' : 'Copy Strike-Out Email'}
                </button>
                {thread && onInsertCounter && (
                  <button
                    id="btn-insert-audit-counter"
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={inserting}
                    onClick={handleInsertIntoThread}
                  >
                    <Send size={13} />
                    {inserting ? 'Saving Counter…' : 'Stage Counter in Thread'}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
