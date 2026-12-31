import { useEffect, useMemo, useState } from 'react';
import { ClipboardCheck, AlertTriangle, CheckCircle2, Send } from 'lucide-react';
import { buildInspectionChecklist, computeInspectionSummary } from '../../lib/inspection';
import { fmtMoney } from '../services/api';

export default function InspectionView({
  vehicles,
  inspections,
  initialVehicleId = '',
  onSaveInspection,
  onApplyRepairCredit,
}) {
  const [vehicleId, setVehicleId] = useState(initialVehicleId || vehicles[0]?.id || '');
  const [saving, setSaving] = useState(false);
  const [sendingCredit, setSendingCredit] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (initialVehicleId && vehicles.some((v) => v.id === initialVehicleId)) {
      setVehicleId(initialVehicleId);
    } else if ((!vehicleId || !vehicles.some((v) => v.id === vehicleId)) && vehicles.length > 0) {
      setVehicleId(vehicles[0].id);
    }
  }, [vehicles, vehicleId, initialVehicleId]);

  const currentVehicle = vehicles.find((v) => v.id === vehicleId) || null;
  const savedInspection = inspections[vehicleId] || null;

  const checklist = useMemo(() => {
    if (savedInspection?.checklist?.length) return savedInspection.checklist;
    if (!currentVehicle) return [];
    return buildInspectionChecklist(currentVehicle.make, currentVehicle.model, currentVehicle.trim);
  }, [savedInspection, currentVehicle]);

  const summary = useMemo(() => computeInspectionSummary(checklist), [checklist]);
  const flaggedItems = useMemo(() => checklist.filter((i) => i.issue_found), [checklist]);

  async function toggleField(itemId, field) {
    if (!currentVehicle) return;
    setSaving(true);
    setError('');
    try {
      const next = checklist.map((item) => {
        if (item.id !== itemId) return item;
        const updated = { ...item, [field]: !item[field] };
        if (field === 'issue_found' && updated.issue_found) updated.checked = true;
        return updated;
      });
      const nextSummary = computeInspectionSummary(next);
      await onSaveInspection({
        id: savedInspection?.id,
        vehicle_id: currentVehicle.id,
        vehicle_label: `${currentVehicle.year} ${currentVehicle.make} ${currentVehicle.model} ${currentVehicle.trim || ''}`.trim(),
        checklist: next,
        notes: savedInspection?.notes || '',
        estimated_repair_credit: nextSummary.estimated_repair_credit,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleSendRepairCredit() {
    if (!currentVehicle || !onApplyRepairCredit || summary.estimated_repair_credit <= 0) return;
    setSendingCredit(true);
    setError('');
    try {
      await onApplyRepairCredit(currentVehicle, summary.estimated_repair_credit, flaggedItems);
    } catch (err) {
      setError(err.message);
    } finally {
      setSendingCredit(false);
    }
  }

  if (vehicles.length === 0) {
    return (
      <section className="panel panel-pad">
        <h1 className="page-title">Pre-Purchase Inspection &amp; Repair Credit Tracker</h1>
        <p className="page-subtitle">
          Add a vehicle to your shortlist first to generate its powertrain-specific pre-purchase
          inspection checklist.
        </p>
      </section>
    );
  }

  const grouped = {};
  checklist.forEach((item) => {
    grouped[item.category] = grouped[item.category] || [];
    grouped[item.category].push(item);
  });

  return (
    <section>
      <div className="page-header">
        <div>
          <h1 className="page-title">Pre-Purchase Inspection &amp; Repair Credit Tracker</h1>
          <p className="page-subtitle">
            Walk through powertrain-specific test drive and mechanical checks. Flagged defects total
            into a repair credit you can send straight to the dealer as a counter-offer.
          </p>
        </div>

        <select
          id="inspection-vehicle-select"
          className="select responsive-select-lg"
          value={vehicleId}
          onChange={(e) => setVehicleId(e.target.value)}
        >
          {vehicles.map((v) => (
            <option key={v.id} value={v.id}>
              {v.year} {v.make} {v.model} {v.trim} ({v.dealer_name})
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div role="alert" className="alert-banner error">
          <span>{error}</span>
        </div>
      )}

      <div className="kpi-row">
        <div className="kpi-card">
          <span>Checklist Progress {saving ? '(saving…)' : ''}</span>
          <strong>{summary.completion_pct}%</strong>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${summary.completion_pct}%` }} />
          </div>
        </div>
        <div className="kpi-card">
          <span>Issues / Dealbreakers</span>
          <strong style={{ color: summary.dealbreakers_found > 0 ? 'var(--danger)' : 'var(--ink-primary)' }}>
            {summary.issues_found} found ({summary.dealbreakers_found} critical)
          </strong>
        </div>
        <div className="kpi-card">
          <span>Auto Negotiation Repair Credit</span>
          <strong style={{ color: 'var(--accent)' }}>{fmtMoney(summary.estimated_repair_credit)}</strong>
        </div>
      </div>

      <div
        className="flag-item"
        style={{
          marginBottom: 20,
          background: summary.dealbreakers_found > 0 ? 'var(--danger-soft)' : 'var(--accent-soft)',
          color: summary.dealbreakers_found > 0 ? 'var(--danger)' : 'var(--accent)',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 200 }}>
          {summary.dealbreakers_found > 0 ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
          <div>
            <strong>Inspector Verdict:</strong> {summary.recommendation}
          </div>
        </div>
        {summary.estimated_repair_credit > 0 && onApplyRepairCredit && (
          <button
            id="btn-send-repair-credit"
            type="button"
            className="btn btn-primary btn-sm"
            disabled={sendingCredit}
            onClick={handleSendRepairCredit}
          >
            <Send size={13} />
            {sendingCredit
              ? 'Drafting Counter…'
              : `Send ${fmtMoney(summary.estimated_repair_credit)} Repair Credit Counter`}
          </button>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {Object.entries(grouped).map(([category, items]) => (
          <div key={category} className="panel">
            <div className="panel-header">
              <h2 className="panel-title">
                <ClipboardCheck size={16} /> {category}
              </h2>
              <span className="badge badge-neutral">
                {items.filter((i) => i.checked).length} / {items.length} checked
              </span>
            </div>
            <div>
              {items.map((item) => (
                <div key={item.id} className="checklist-item">
                  <div className="checklist-left">
                    <input
                      id={`chk-${item.id}`}
                      type="checkbox"
                      checked={Boolean(item.checked)}
                      onChange={() => toggleField(item.id, 'checked')}
                    />
                    <div>
                      <label
                        htmlFor={`chk-${item.id}`}
                        style={{
                          cursor: 'pointer',
                          textDecoration: item.checked && !item.issue_found ? 'line-through' : 'none',
                          color: item.checked && !item.issue_found ? 'var(--ink-muted)' : 'var(--ink-primary)',
                        }}
                      >
                        {item.item}
                      </label>
                      <div style={{ marginTop: 4, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <span
                          className={`badge ${
                            item.severity === 'dealbreaker'
                              ? 'badge-red'
                              : item.severity === 'important'
                              ? 'badge-amber'
                              : 'badge-neutral'
                          }`}
                        >
                          {item.severity}
                        </span>
                        {item.repair_credit > 0 && (
                          <span className="badge badge-neutral mono">
                            Credit: {fmtMoney(item.repair_credit)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    id={`flag-${item.id}`}
                    type="button"
                    className={`btn btn-sm ${item.issue_found ? 'btn-primary' : 'btn-secondary'}`}
                    style={
                      item.issue_found
                        ? { background: 'var(--danger)', borderColor: 'var(--danger)' }
                        : undefined
                    }
                    onClick={() => toggleField(item.id, 'issue_found')}
                  >
                    <AlertTriangle size={13} />
                    {item.issue_found ? 'Issue Flagged' : 'Flag Defect'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
