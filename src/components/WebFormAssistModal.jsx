import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, Globe, Smartphone, Clock, X, Mail, ShieldCheck } from 'lucide-react';
import { fmtMoney } from '../services/api';
import { PRIVATE_PARTY_FRAUD_SHIELD } from '../../lib/negotiation';

export default function WebFormAssistModal({
  open,
  thread,
  contactUrl = '',
  staffUrl = '',
  phone = '',
  isCraigslist = false,
  isPrivateParty = false,
  userEmail = '',
  messageText = '',
  subject = '',
  busy = false,
  onMarkSent,
  onClose,
}) {
  const [variant, setVariant] = useState(isCraigslist || isPrivateParty ? 'short' : 'full');
  const [copiedField, setCopiedField] = useState('');
  const [fraudOpen, setFraudOpen] = useState(isPrivateParty || isCraigslist);

  useEffect(() => {
    if (!open) return;
    setVariant(isCraigslist || isPrivateParty ? 'short' : 'full');
    setFraudOpen(isPrivateParty || isCraigslist);
    setCopiedField('');
  }, [open, thread?.id, isCraigslist, isPrivateParty]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !busy) onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onClose]);

  const shortMessage = useMemo(() => {
    if (!thread) return '';
    const target = fmtMoney(thread.target_otd);
    if (isPrivateParty || isCraigslist) {
      return `Hi — I'm a serious local buyer interested in your ${thread.vehicle_label}. I'm comparing a few cars over the next 24 hours and can move quickly with bank-verified funds around ${target} (depending on condition). Quick questions before we meet: (1) Is the clean title physically in hand in your own name? (2) Are you open to a quick mechanic Pre-Purchase Inspection and closing safely at my bank/credit union? Please reply by email${userEmail ? ` (${userEmail})` : ''} — thanks!`;
    }
    return `Hi — I'm a serious, pre-approved local buyer interested in your ${thread.vehicle_label}. I'm comparing a few cars over the next 24 hours and ready to move fast for the cleanest Out-The-Door deal around ${target} (no add-ons). Is it still available, and what is your best bottom-line OTD price? Please reply by email${userEmail ? ` (${userEmail})` : ''} — thanks!`;
  }, [thread, userEmail, isPrivateParty, isCraigslist]);

  if (!open || !thread) return null;

  const activeText = variant === 'short' ? shortMessage : messageText;
  const smsHref = phone
    ? `sms:${encodeURIComponent(phone)}?body=${encodeURIComponent(shortMessage)}`
    : '';

  function copyValue(key, text) {
    navigator.clipboard?.writeText(text);
    setCopiedField(key);
    setTimeout(() => setCopiedField(''), 2000);
  }

  return (
    <div className="modal-backdrop" onClick={busy ? undefined : onClose}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="webform-assist-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="panel-header">
          <div style={{ minWidth: 0 }}>
            <h2 id="webform-assist-title" className="panel-title">
              <Globe size={16} />{' '}
              {isPrivateParty
                ? 'Private-Party Safe Quick-Send'
                : isCraigslist
                ? 'Craigslist Quick-Send'
                : 'Dealer Web-Form Quick-Send'}
            </h2>
            <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
              {thread.dealer_name} · {thread.vehicle_label}
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={busy}>
            <X size={16} />
          </button>
        </div>

        <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="inline-note">
            {isCraigslist || isPrivateParty ? (
              <>
                <strong>Safe Private-Party / Craigslist Flow:</strong> Craigslist protects seller
                emails behind a human check. The message below automatically screens out scammers
                (asking for title-in-hand + mechanic PPI + bank closing). Copy in 1 tap, paste into
                their Reply form, and tap <strong>Mark as Sent</strong> so Gmail sync catches their
                reply!
              </>
            ) : (
              <>
                <strong>Why Quick-Send?</strong> This dealership routes web leads directly into
                their CRM instead of a generic inbox. Copy your offer in 1 tap, paste it with your
                Gmail address, and tap <strong>Mark as Sent</strong> — as soon as a rep replies to
                your Gmail, AutoScout AI automatically learns their real email for every follow-up!
              </>
            )}
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <div className="reverse-bid-toggle-group">
              <button
                type="button"
                className={`seg-btn ${variant === 'short' ? 'active' : ''}`}
                onClick={() => setVariant('short')}
              >
                {isPrivateParty || isCraigslist ? 'Safe Private / CL Note' : 'Short Note'}
              </button>
              <button
                type="button"
                className={`seg-btn ${variant === 'full' ? 'active' : ''}`}
                onClick={() => setVariant('full')}
              >
                Full 24h Reverse-Bid
              </button>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {subject && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => copyValue('subject', subject)}
                >
                  {copiedField === 'subject' ? <Check size={12} /> : <Copy size={12} />}
                  {copiedField === 'subject' ? 'Copied Subject' : 'Copy Subject'}
                </button>
              )}
              {userEmail && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => copyValue('email', userEmail)}
                >
                  {copiedField === 'email' ? <Check size={12} /> : <Mail size={12} />}
                  {copiedField === 'email' ? 'Copied Email' : 'Copy My Email'}
                </button>
              )}
            </div>
          </div>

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
            {activeText}
          </div>

          {(isPrivateParty || isCraigslist) && (
            <div
              style={{
                border: '1px solid rgba(25, 77, 59, 0.25)',
                background: '#f4faf6',
                borderRadius: 8,
                padding: '9px 12px',
              }}
            >
              <button
                type="button"
                onClick={() => setFraudOpen((v) => !v)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  width: '100%',
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: 'var(--accent)',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <ShieldCheck size={14} /> Private-Party Anti-Fraud Checklist ({PRIVATE_PARTY_FRAUD_SHIELD.length} Rules)
                </span>
                <span>{fraudOpen ? 'Hide' : 'Show'}</span>
              </button>
              {fraudOpen && (
                <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 12, color: 'var(--ink-secondary)', display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {PRIVATE_PARTY_FRAUD_SHIELD.map((item) => (
                    <li key={item.id}>
                      <strong>{item.title}:</strong> {item.rule}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              id="btn-webform-copy-msg"
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => copyValue('msg', activeText)}
            >
              {copiedField === 'msg' ? <Check size={13} /> : <Copy size={13} />}
              {copiedField === 'msg' ? 'Message Copied!' : '1. Copy Message'}
            </button>

            {contactUrl && (
              <a
                id="btn-webform-open-link"
                href={contactUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-sm"
                onClick={() => copyValue('msg', activeText)}
              >
                <ExternalLink size={13} />
                {isCraigslist ? '2. Copy & Open Craigslist' : '2. Copy & Open Dealer Form'}
              </a>
            )}

            {!isCraigslist && !isPrivateParty && staffUrl && (
              <a
                id="btn-webform-open-staff"
                href={staffUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-sm"
              >
                <ExternalLink size={13} /> Open Staff Page
              </a>
            )}

            {smsHref && (
              <a id="btn-webform-sms" href={smsHref} className="btn btn-secondary btn-sm">
                <Smartphone size={13} /> Text Sales ({phone})
              </a>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 8,
              paddingTop: 8,
              borderTop: '1px solid var(--border-hairline)',
            }}
          >
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
              Close
            </button>
            <button
              id="btn-webform-mark-sent"
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={() =>
                onMarkSent({
                  thread,
                  contactUrl,
                  subject,
                  isCraigslist,
                })
              }
            >
              <Clock size={14} />
              {busy ? 'Saving…' : '3. Mark as Sent (Start 24h Clock)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
