import { AlertTriangle, X } from 'lucide-react';

export default function ConfirmActionModal({
  open,
  title,
  actionLabel,
  target,
  subject,
  itemCount = 1,
  bodyPreview,
  busy = false,
  onConfirm,
  onCancel,
}) {
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={busy ? undefined : onCancel}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="panel-header">
          <h2 id="confirm-modal-title" className="panel-title">
            <AlertTriangle size={16} /> {title}
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel} disabled={busy}>
            <X size={16} />
          </button>
        </div>

        <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="inline-note">
            <div>
              <strong>Action:</strong> {actionLabel}
            </div>
            <div>
              <strong>Recipient:</strong> <span className="mono">{target}</span>
            </div>
            {subject && (
              <div>
                <strong>Subject:</strong> {subject}
              </div>
            )}
            <div>
              <strong>Affected items:</strong> {itemCount} message{itemCount === 1 ? '' : 's'}
            </div>
          </div>

          <div>
            <p className="section-label" style={{ marginBottom: 6 }}>
              Message Preview
            </p>
            <div
              style={{
                whiteSpace: 'pre-wrap',
                fontSize: 13,
                background: 'var(--bg-canvas)',
                border: '1px solid var(--border-hairline)',
                borderRadius: 8,
                padding: 12,
                maxHeight: 220,
                overflowY: 'auto',
              }}
            >
              {bodyPreview}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
            <button
              id="btn-confirm-cancel"
              type="button"
              className="btn btn-secondary"
              onClick={onCancel}
              disabled={busy}
            >
              Cancel
            </button>
            <button
              id="btn-confirm-submit"
              type="button"
              className="btn btn-primary"
              onClick={onConfirm}
              disabled={busy}
            >
              {busy ? 'Executing…' : 'Confirm'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
