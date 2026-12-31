import { useEffect, useState } from 'react';
import { Check, CheckCircle2, ClipboardCheck, Copy, Shield, ShieldAlert, Trophy, X } from 'lucide-react';
import { fmtMoney } from '../services/api';

const FI_DECLINE_SCRIPT = `Thank you — I'm declining all extended warranties, GAP insurance, paint/fabric protection, tire-and-wheel packages, and prepaid maintenance today. Please print the final Buyer's Order matching our written agreed Out-The-Door total with zero F&I add-ons.`;

export default function ClosingWalletModal({
  open,
  thread = null,
  vehicle = null,
  onOpenInspection,
  onClose,
}) {
  const [contractPrice, setContractPrice] = useState('');
  const [contractDoc, setContractDoc] = useState('');
  const [contractTaxGov, setContractTaxGov] = useState('');
  const [contractAddons, setContractAddons] = useState('0');
  const [copiedScript, setCopiedScript] = useState(false);

  useEffect(() => {
    if (!open) return;
    setContractPrice('');
    setContractDoc('');
    setContractTaxGov('');
    setContractAddons('0');
    setCopiedScript(false);
  }, [open, thread?.id]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !thread) return null;

  const agreedOtd = Number(thread.current_dealer_otd || thread.target_otd || 0);
  const hasInputs = Boolean(contractPrice || contractDoc || contractTaxGov || Number(contractAddons) > 0);
  const contractTotal =
    Number(contractPrice || 0) +
    Number(contractDoc || 0) +
    Number(contractTaxGov || 0) +
    Number(contractAddons || 0);
  const variance = contractTotal - agreedOtd;

  function copyDeclineScript() {
    navigator.clipboard?.writeText(FI_DECLINE_SCRIPT);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 1800);
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card modal-card-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="closing-wallet-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="panel-header">
          <div style={{ minWidth: 0 }}>
            <h2 id="closing-wallet-title" className="panel-title">
              <Trophy size={16} /> Closing-Day Deal Wallet &amp; F&amp;I Shield
            </h2>
            <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
              {thread.dealer_name} · {thread.vehicle_label}
              {vehicle?.vin ? ` · VIN ${vehicle.vin}` : ''}
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="winner-banner" style={{ marginBottom: 0 }}>
            <div>
              <div style={{ fontSize: 11.5, textTransform: 'uppercase', letterSpacing: '0.08em', opacity: 0.85 }}>
                Your Locked Written Out-The-Door Ceiling
              </div>
              <h2 style={{ margin: '4px 0' }}>{fmtMoney(agreedOtd)} OTD</h2>
              <p style={{ margin: 0, fontSize: 12.5 }}>
                Do not sign any contract whose bottom-line total exceeds this number by even $1.
              </p>
            </div>
            {onOpenInspection && vehicle && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  onClose();
                  onOpenInspection(vehicle.id);
                }}
              >
                <ClipboardCheck size={14} /> Open PPI Checklist
              </button>
            )}
          </div>

          {/* Live Finance-Desk Contract Verifier */}
          <div className="panel panel-pad" style={{ background: 'var(--bg-canvas)' }}>
            <p className="section-label" style={{ marginBottom: 8 }}>
              Finance-Desk Contract Line-by-Line Verifier
            </p>
            <div className="field-grid" style={{ gap: 8 }}>
              <div className="field">
                <label htmlFor="cw-price">Contract Selling Price ($)</label>
                <input
                  id="cw-price"
                  type="number"
                  className="input mono"
                  placeholder="e.g. 24500"
                  value={contractPrice}
                  onChange={(e) => setContractPrice(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="cw-doc">Contract Doc Fee ($)</label>
                <input
                  id="cw-doc"
                  type="number"
                  className="input mono"
                  placeholder="e.g. 499"
                  value={contractDoc}
                  onChange={(e) => setContractDoc(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="cw-tax">Contract Tax + Title + Reg ($)</label>
                <input
                  id="cw-tax"
                  type="number"
                  className="input mono"
                  placeholder="e.g. 2100"
                  value={contractTaxGov}
                  onChange={(e) => setContractTaxGov(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="cw-addons">Any Add-Ons / F&amp;I Products ($)</label>
                <input
                  id="cw-addons"
                  type="number"
                  className="input mono"
                  value={contractAddons}
                  onChange={(e) => setContractAddons(e.target.value)}
                />
              </div>
            </div>

            {hasInputs && (
              <div
                className="flag-item"
                style={{
                  marginTop: 12,
                  background: variance > 25 || Number(contractAddons) > 0 ? 'var(--danger-soft)' : 'var(--success-soft)',
                  color: variance > 25 || Number(contractAddons) > 0 ? 'var(--danger)' : 'var(--success)',
                }}
              >
                {variance > 25 || Number(contractAddons) > 0 ? (
                  <ShieldAlert size={16} style={{ flexShrink: 0 }} />
                ) : (
                  <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
                )}
                <div style={{ fontSize: 13 }}>
                  <strong>Contract Total: {fmtMoney(contractTotal)}</strong>{' '}
                  {variance > 25
                    ? `— WARNING: +${fmtMoney(variance)} ABOVE your agreed ${fmtMoney(agreedOtd)} OTD! Pause and ask them to fix it before signing.`
                    : Number(contractAddons) > 0
                    ? `— Remove the ${fmtMoney(contractAddons)} in F&I/add-on products before signing.`
                    : `— Matches your agreed ${fmtMoney(agreedOtd)} OTD cleanly!`}
                </div>
              </div>
            )}
          </div>

          {/* F&I Office Defense Card */}
          <div className="panel panel-pad">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
              <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13.5 }}>
                <Shield size={15} style={{ color: 'var(--accent)' }} /> F&amp;I Finance Office Defense
              </strong>
              <button type="button" className="btn btn-secondary btn-sm" onClick={copyDeclineScript}>
                {copiedScript ? <Check size={12} /> : <Copy size={12} />}
                {copiedScript ? 'Copied' : 'Copy Decline Script'}
              </button>
            </div>
            <ul style={{ margin: '0 0 10px', paddingLeft: 18, fontSize: 12.5, color: 'var(--ink-secondary)', display: 'flex', flexDirection: 'column', gap: 5 }}>
              <li>
                <strong>GAP Insurance:</strong> Dealers charge $900–$1,500. Your credit union or auto insurer sells GAP for <strong>~$250–$350</strong>.
              </li>
              <li>
                <strong>Extended Warranty (VSC):</strong> Never buy under pressure in F&amp;I — genuine OEM warranties can be bought online later for <strong>40–50% less</strong>.
              </li>
              <li>
                <strong>APR Check:</strong> Verify the printed APR on the Truth-in-Lending box matches or beats your Credit Union pre-approval (don&apos;t accept a +1.5–2% dealer reserve markup).
              </li>
              <li>
                <strong>Trade-In Separate:</strong> Confirm your trade-in allowance matches or beats your tax-adjusted Carvana/CarMax break-even floor.
              </li>
            </ul>
            <div className="playbook-script">&ldquo;{FI_DECLINE_SCRIPT}&rdquo;</div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
