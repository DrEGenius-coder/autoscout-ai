import { ShieldCheck, Award, Star, AlertTriangle, X, Layers, BookOpen } from 'lucide-react';
import { getModelGuide } from '../../lib/catalog';

function trimMatchesHighlight(trimName = '', highlightTrim = '') {
  if (!highlightTrim) return false;
  const h = highlightTrim.toLowerCase();
  const parts = trimName
    .toLowerCase()
    .split(/[/,]/)
    .map((p) => p.trim())
    .filter((p) => p.length >= 2);
  return parts.some((p) => h.includes(p));
}

export default function ModelGuideModal({ target, onClose }) {
  if (!target) return null;
  const guide = getModelGuide(target.make, target.model);
  const highlightTrim = target.trim || '';

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="model-guide-title"
      onClick={onClose}
    >
      <div className="modal-card modal-card-wide" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <div>
            <h2 id="model-guide-title" className="panel-title" style={{ fontSize: 18 }}>
              <BookOpen size={17} /> {guide.make} {guide.model} — Buyer&apos;s Guide
            </h2>
            <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 2 }}>
              Trim Levels · Safety Awards · Major Expert Reviews
              {highlightTrim ? ` · Viewing: ${highlightTrim}` : ''}
            </div>
          </div>
          <button
            id="btn-close-model-guide"
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label="Close buyer guide"
            onClick={onClose}
          >
            <X size={17} />
          </button>
        </div>

        <div className="panel-pad guide-modal-body">
          {/* Quick Scores & Best Trim Callout */}
          <div className="guide-highlight-box">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
              {guide.reliability_score > 0 && (
                <span className="badge badge-green mono">
                  Reliability {guide.reliability_score}/100
                </span>
              )}
              {guide.safety_score > 0 && (
                <span className="badge badge-green mono">Safety {guide.safety_score}/100</span>
              )}
              <span className="badge badge-neutral">Best Years: {guide.best_years}</span>
            </div>
            <div style={{ fontSize: 13.5, lineHeight: 1.5 }}>
              <strong>Recommended Trim Pick:</strong> {guide.major_reviews?.best_trim_pick}
            </div>
          </div>

          {/* Safety Awards */}
          <div className="guide-section">
            <p className="section-label">
              <ShieldCheck size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
              Safety Awards &amp; Standard Protection
            </p>
            <div className="guide-safety-grid">
              <div className="guide-info-card">
                <span className="guide-info-label">IIHS Award</span>
                <strong>{guide.safety_awards?.iihs}</strong>
              </div>
              <div className="guide-info-card">
                <span className="guide-info-label">NHTSA Crash Rating</span>
                <strong>{guide.safety_awards?.nhtsa_stars}</strong>
              </div>
            </div>
            <p className="guide-note">{guide.safety_awards?.standard_safety}</p>
          </div>

          {/* Major Reviews & Awards */}
          <div className="guide-section">
            <p className="section-label">
              <Award size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
              Major Expert Reviews &amp; Ratings
            </p>
            <div className="guide-review-list">
              <div className="guide-review-row">
                <span className="guide-source-pill">Consumer Reports</span>
                <p>{guide.major_reviews?.consumer_reports}</p>
              </div>
              <div className="guide-review-row">
                <span className="guide-source-pill">Car and Driver</span>
                <p>{guide.major_reviews?.car_and_driver}</p>
              </div>
              <div className="guide-review-row">
                <span className="guide-source-pill">KBB / Edmunds</span>
                <p>{guide.major_reviews?.edmunds_kbb}</p>
              </div>
            </div>
          </div>

          {/* Trim Level Ladder */}
          {guide.trim_guide && guide.trim_guide.length > 0 && (
            <div className="guide-section">
              <p className="section-label">
                <Layers size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                Trim Level Breakdown (Base → Top)
              </p>
              <div className="trim-ladder">
                {guide.trim_guide.map((t, idx) => {
                  const isCurrent = trimMatchesHighlight(t.name, highlightTrim);
                  return (
                    <div
                      key={idx}
                      className={`trim-card ${t.recommended ? 'recommended' : ''} ${
                        isCurrent ? 'current' : ''
                      }`}
                    >
                      <div className="trim-card-head">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                          <strong>{t.name}</strong>
                          <span className="badge badge-neutral">{t.tier}</span>
                        </div>
                        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                          {isCurrent && (
                            <span className="badge badge-amber">This Listing&apos;s Trim</span>
                          )}
                          {t.recommended && (
                            <span className="badge badge-green">
                              <Star size={11} /> Sweet Spot
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="trim-features">{t.features}</p>
                      <p className="trim-verdict">{t.verdict}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Watch-outs & Years to Avoid */}
          <div className="guide-section">
            <div className="inline-note" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div>
                <strong>Mechanic Watch-Out:</strong> {guide.known_notes}
              </div>
              {guide.avoid_years && guide.avoid_years.length > 0 && (
                <div style={{ color: 'var(--danger)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <AlertTriangle size={14} style={{ flexShrink: 0 }} />
                  <span>
                    <strong>Avoid Model Years:</strong> {guide.avoid_years.join(', ')}
                  </span>
                </div>
              )}
            </div>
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
