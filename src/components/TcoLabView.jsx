import { useEffect, useMemo, useState } from 'react';
import { Calculator, DollarSign, ShieldCheck, ExternalLink, Trophy } from 'lucide-react';
import { api, fmtMoney } from '../services/api';
import { lookupCatalogEntry } from '../../lib/catalog';
import { calculateTcoAndLoan } from '../../lib/tco';
import { calculateTradeInBreakEven, getStateAutoRules } from '../../lib/stateRules';

const BREAKDOWN_META = [
  { key: 'depreciation', label: 'Depreciation', color: '#194d3b' },
  { key: 'insurance', label: 'Insurance', color: '#3b6e5c' },
  { key: 'fuel_or_charging', label: 'Fuel / Charging', color: '#c47b27' },
  { key: 'maintenance_and_repairs', label: 'Maintenance & Repairs', color: '#8a5a44' },
  { key: 'taxes_and_fees', label: 'Taxes & Fees', color: '#6b7280' },
  { key: 'financing_interest', label: 'Loan Interest', color: '#b42318' },
];

function buildModelDefaults(vehicle, profile, stateRules) {
  const v = vehicle || {};
  const entry = v.make && v.model ? lookupCatalogEntry(v.make, v.model) : null;
  const combined = `${v.model || ''} ${v.trim || ''}`.toLowerCase();
  const isHybrid = combined.includes('hybrid') || entry?.fuel_options?.includes('hybrid');
  const isEv = /(ev|model 3|ioniq|bolt)/i.test(combined);
  const fuelType = isEv ? 'ev' : isHybrid ? 'hybrid' : 'gas';
  const mpg = isEv
    ? 115
    : isHybrid
    ? entry?.hybrid_mpg || entry?.mpg_combined || 40
    : entry?.mpg_combined || 28;

  return {
    purchase_price: v.asking_price || 26500,
    down_payment: profile?.down_payment ?? 5000,
    trade_in: 0,
    apr: 6.25,
    term_months: 60,
    tax_rate: stateRules?.code ? stateRules.tax_rate : profile?.tax_rate ?? 0.0725,
    fees: Number(v.doc_fee ?? stateRules?.typical_doc_fee ?? 499) + Number(v.addons_fee || 0) + 385,
    annual_miles: profile?.annual_miles || 12000,
    mpg,
    fuel_type: fuelType,
    fuel_price: 3.55,
    annual_insurance: entry?.annual_insurance || 1550,
    annual_maintenance: entry?.annual_maintenance || 520,
    ownership_years: 5,
    make: v.make || 'Toyota',
    model: v.model || 'RAV4',
  };
}

export default function TcoLabView({ vehicles = [], negotiations = [], profile = {} }) {
  const stateRules = useMemo(() => getStateAutoRules(profile?.location || ''), [profile?.location]);
  const [selectedId, setSelectedId] = useState(vehicles[0]?.id || '');
  const [params, setParams] = useState(() => buildModelDefaults(vehicles[0], profile, stateRules));
  const [cashTradeOffer, setCashTradeOffer] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function loadVehicle(id) {
    setSelectedId(id);
    const v = vehicles.find((x) => x.id === id);
    if (!v) return;
    const defaults = buildModelDefaults(v, profile, stateRules);
    setParams((prev) => ({
      ...prev,
      ...defaults,
      trade_in: prev.trade_in,
      apr: prev.apr,
      term_months: prev.term_months,
      ownership_years: prev.ownership_years,
    }));
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api
      .calculateTco({
        purchase_price: Number(params.purchase_price),
        down_payment: Number(params.down_payment),
        trade_in: Number(params.trade_in),
        apr: Number(params.apr),
        term_months: Number(params.term_months),
        tax_rate: Number(params.tax_rate),
        trade_in_tax_credit: stateRules.trade_in_credit,
        fees: Number(params.fees),
        annual_miles: Number(params.annual_miles),
        mpg: Number(params.mpg),
        fuel_type: params.fuel_type,
        fuel_price: Number(params.fuel_price),
        annual_insurance: Number(params.annual_insurance),
        annual_maintenance: Number(params.annual_maintenance),
        ownership_years: Number(params.ownership_years),
        make: params.make,
        model: params.model,
      })
      .then((res) => {
        if (active) setResult(res);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [params, stateRules.trade_in_credit]);

  // Trade-In Shell-Game Break-Even Calculator
  const tradeBreakEven = useMemo(
    () =>
      calculateTradeInBreakEven({
        cashOffer: Number(cashTradeOffer || 0),
        stateOrLocation: profile?.location || '',
        taxRateOverride: Number(params.tax_rate),
      }),
    [cashTradeOffer, profile?.location, params.tax_rate]
  );

  // Instant 5-Year All-In Decision Matrix across ALL shortlisted cars (live negotiated OTD + true model TCO)
  const decisionMatrix = useMemo(() => {
    if (!vehicles.length) return [];
    const negByVeh = new Map((negotiations || []).map((n) => [n.vehicle_id, n]));
    const rows = vehicles.map((v) => {
      const neg = negByVeh.get(v.id);
      const entry = lookupCatalogEntry(v.make, v.model);
      const defaults = buildModelDefaults(v, profile, stateRules);
      const effectivePrice =
        neg && neg.mode !== 'autonomous_sim' && neg.rounds_completed > 0 && neg.current_dealer_otd > 0
          ? Math.max(3000, Math.round(neg.current_dealer_otd / (1 + defaults.tax_rate) - defaults.fees))
          : Number(v.asking_price || 24000);
      const tcoRes = calculateTcoAndLoan({
        purchase_price: effectivePrice,
        down_payment: Number(params.down_payment || 5000),
        trade_in: Number(params.trade_in || 0),
        apr: Number(params.apr || 6.25),
        term_months: Number(params.term_months || 60),
        tax_rate: defaults.tax_rate,
        trade_in_tax_credit: stateRules.trade_in_credit,
        fees: defaults.fees,
        annual_miles: Number(params.annual_miles || 12000),
        fuel_type: defaults.fuel_type,
        ownership_years: Number(params.ownership_years || 5),
        use_model_defaults: true,
        make: v.make,
        model: v.model,
      });
      const displayOtd =
        neg && neg.mode !== 'autonomous_sim' && neg.current_dealer_otd > 0
          ? neg.current_dealer_otd
          : v.estimated_otd || tcoRes.otd_price;

      return {
        id: v.id,
        label: `${v.year} ${v.make} ${v.model} ${v.trim || ''}`.trim(),
        dealer: v.dealer_name,
        otd: displayOtd,
        hasRealQuote: Boolean(neg && neg.mode !== 'autonomous_sim' && neg.rounds_completed > 0),
        fiveYearTco: tcoRes.tco.true_total_cost,
        monthly: Math.round(tcoRes.financing.monthly_payment),
        insuranceYr: entry?.annual_insurance || 1550,
        maintYr: entry?.annual_maintenance || 520,
        reliability: entry?.reliability_score || 0,
        dealScore: v.deal_score || 0,
      };
    });
    return rows.sort((a, b) => a.fiveYearTco - b.fiveYearTco);
  }, [vehicles, negotiations, profile, stateRules, params.down_payment, params.trade_in, params.apr, params.term_months, params.annual_miles, params.ownership_years]);

  const breakdown = result?.tco?.breakdown || {};
  const totalTco = Math.max(1, result?.tco?.true_total_cost || 1);

  return (
    <section>
      <div className="page-header">
        <div>
          <h1 className="page-title">Total Cost, Financing &amp; Trade-In Lab</h1>
          <p className="page-subtitle">
            Model-accurate insurance &amp; maintenance, {stateRules.name} ({(stateRules.tax_rate * 100).toFixed(2)}%{' '}
            {stateRules.tax_label}) tax math, Credit Union APR savings, and Trade-In break-even defense.
          </p>
        </div>

        {vehicles.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', maxWidth: '100%' }}>
            <label
              htmlFor="tco-vehicle-select"
              style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink-secondary)' }}
            >
              Load shortlisted car:
            </label>
            <select
              id="tco-vehicle-select"
              className="select responsive-select-lg"
              value={selectedId}
              onChange={(e) => loadVehicle(e.target.value)}
            >
              <option value="">Custom vehicle</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.year} {v.make} {v.model} ({fmtMoney(v.asking_price)})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* All-In 5-Year Decision Matrix across Shortlisted Vehicles */}
      {decisionMatrix.length >= 2 && (
        <div className="panel" style={{ marginBottom: 18 }}>
          <div className="panel-header">
            <h2 className="panel-title">
              <Trophy size={16} /> True {params.ownership_years}-Year All-In Decision Matrix
            </h2>
            <span className="badge badge-green">Ranked Lowest {params.ownership_years}-Yr True Cost</span>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Rank &amp; Vehicle</th>
                  <th>OTD Price</th>
                  <th>{params.ownership_years}-Yr True Cost</th>
                  <th>Ins / Maint (yr)</th>
                  <th>Reliability</th>
                  <th>Score</th>
                </tr>
              </thead>
              <tbody>
                {decisionMatrix.map((row, idx) => (
                  <tr
                    key={row.id}
                    className={idx === 0 ? 'row-highlight' : ''}
                    style={{ cursor: 'pointer' }}
                    onClick={() => loadVehicle(row.id)}
                  >
                    <td>
                      <strong>
                        #{idx + 1} {row.label}
                      </strong>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{row.dealer}</div>
                    </td>
                    <td className="mono">
                      <strong>{fmtMoney(row.otd)}</strong>
                      {row.hasRealQuote && (
                        <div style={{ fontSize: 11, color: 'var(--success)' }}>Real Quote</div>
                      )}
                    </td>
                    <td className="mono">
                      <strong style={{ color: idx === 0 ? 'var(--success)' : undefined }}>
                        {fmtMoney(row.fiveYearTco)}
                      </strong>
                      <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>~${row.monthly}/mo</div>
                    </td>
                    <td className="mono" style={{ fontSize: 12.5 }}>
                      {fmtMoney(row.insuranceYr)} / {fmtMoney(row.maintYr)}
                    </td>
                    <td className="mono">{row.reliability ? `${row.reliability}/100` : '—'}</td>
                    <td>
                      <span className={`badge ${row.dealScore >= 80 ? 'badge-green' : 'badge-neutral'} mono`}>
                        {row.dealScore}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Trade-In Shell-Game Defense & State Tax-Credit Break-Even */}
      <div className="panel" style={{ marginBottom: 18 }}>
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h2 className="panel-title">
              <ShieldCheck size={16} /> Trade-In Shell-Game Defense ({stateRules.name})
            </h2>
            <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 2 }}>
              Always lock your purchase OTD first. Get a free baseline cash offer, then make the dealer beat your tax-adjusted break-even floor.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <a
              href="https://www.carvana.com/sell-my-car"
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary btn-sm"
            >
              <ExternalLink size={12} /> Carvana Instant Offer
            </a>
            <a
              href="https://www.carmax.com/sell-my-car"
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary btn-sm"
            >
              <ExternalLink size={12} /> CarMax Instant Offer
            </a>
          </div>
        </div>
        <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="field-grid">
            <div className="field">
              <label htmlFor="trade-cash-offer">Your Highest Instant Cash Offer ($)</label>
              <input
                id="trade-cash-offer"
                type="number"
                className="input mono"
                step={500}
                placeholder="e.g. 24000 from Carvana / CarMax"
                value={cashTradeOffer}
                onChange={(e) => {
                  setCashTradeOffer(e.target.value);
                  if (Number(e.target.value) > 0) {
                    const be = calculateTradeInBreakEven({
                      cashOffer: Number(e.target.value),
                      stateOrLocation: profile?.location || '',
                      taxRateOverride: Number(params.tax_rate),
                    });
                    setParams((prev) => ({ ...prev, trade_in: be.dealer_breakeven_offer }));
                  }
                }}
              />
            </div>
            <div className="field">
              <label>Dealer Trade-In Floor to Tie Cash Offer</label>
              <div
                className="input mono"
                style={{ background: 'var(--bg-canvas)', fontWeight: 700, color: 'var(--accent)' }}
              >
                {tradeBreakEven.dealer_breakeven_offer > 0
                  ? `${fmtMoney(tradeBreakEven.dealer_breakeven_offer)} (+ ${fmtMoney(
                      tradeBreakEven.tax_credit_value
                    )} tax credit)`
                  : 'Enter cash offer to calculate'}
              </div>
            </div>
          </div>
          <div className="inline-note">{tradeBreakEven.summary}</div>
        </div>
      </div>

      {error && (
        <div role="alert" className="alert-banner error">
          <span>{error}</span>
        </div>
      )}

      <div className="tco-grid">
        <div className="panel panel-pad">
          <h2 className="panel-title" style={{ marginBottom: 14 }}>
            <Calculator size={16} /> Purchase &amp; Driving Assumptions
          </h2>

          <div className="field-grid">
            <div className="field">
              <label htmlFor="tco-price">Vehicle Price ($)</label>
              <input
                id="tco-price"
                type="number"
                className="input mono"
                step={500}
                value={params.purchase_price}
                onChange={(e) => setParams({ ...params, purchase_price: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="tco-down">Down Payment ($)</label>
              <input
                id="tco-down"
                type="number"
                className="input mono"
                step={500}
                value={params.down_payment}
                onChange={(e) => setParams({ ...params, down_payment: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="tco-trade">Trade-In ($)</label>
              <input
                id="tco-trade"
                type="number"
                className="input mono"
                step={500}
                value={params.trade_in}
                onChange={(e) => setParams({ ...params, trade_in: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="tco-fees">Doc / Reg / Fees ($)</label>
              <input
                id="tco-fees"
                type="number"
                className="input mono"
                step={50}
                value={params.fees}
                onChange={(e) => setParams({ ...params, fees: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="tco-apr">Loan APR (%)</label>
              <input
                id="tco-apr"
                type="number"
                className="input mono"
                step={0.25}
                value={params.apr}
                onChange={(e) => setParams({ ...params, apr: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="tco-term">Term (Months)</label>
              <select
                id="tco-term"
                className="select mono"
                value={params.term_months}
                onChange={(e) => setParams({ ...params, term_months: Number(e.target.value) })}
              >
                <option value={36}>36 months</option>
                <option value={48}>48 months</option>
                <option value={60}>60 months</option>
                <option value={72}>72 months</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="tco-miles">Annual Miles</label>
              <input
                id="tco-miles"
                type="number"
                className="input mono"
                step={1000}
                value={params.annual_miles}
                onChange={(e) => setParams({ ...params, annual_miles: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="tco-fuel-type">Fuel Type</label>
              <select
                id="tco-fuel-type"
                className="select"
                value={params.fuel_type}
                onChange={(e) => setParams({ ...params, fuel_type: e.target.value })}
              >
                <option value="gas">Gas</option>
                <option value="hybrid">Hybrid</option>
                <option value="ev">Electric (EV)</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="tco-mpg">Combined MPG</label>
              <input
                id="tco-mpg"
                type="number"
                className="input mono"
                value={params.mpg}
                onChange={(e) => setParams({ ...params, mpg: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="tco-ins">Insurance ($/yr)</label>
              <input
                id="tco-ins"
                type="number"
                className="input mono"
                step={100}
                value={params.annual_insurance}
                onChange={(e) => setParams({ ...params, annual_insurance: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="tco-maint">Maintenance ($/yr)</label>
              <input
                id="tco-maint"
                type="number"
                className="input mono"
                step={50}
                value={params.annual_maintenance}
                onChange={(e) => setParams({ ...params, annual_maintenance: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="tco-years">Ownership Horizon</label>
              <select
                id="tco-years"
                className="select mono"
                value={params.ownership_years}
                onChange={(e) => setParams({ ...params, ownership_years: Number(e.target.value) })}
              >
                <option value={3}>3 years</option>
                <option value={5}>5 years</option>
                <option value={7}>7 years</option>
              </select>
            </div>
          </div>
        </div>

        <div>
          {result && (
            <>
              <div className="kpi-row">
                <div className="kpi-card">
                  <span>Estimated OTD Price</span>
                  <strong>{fmtMoney(result.otd_price)}</strong>
                </div>
                <div className="kpi-card">
                  <span>Monthly Loan Payment</span>
                  <strong style={{ color: 'var(--accent)' }}>
                    ${Math.round(result.financing.monthly_payment).toLocaleString('en-US')}/mo
                  </strong>
                </div>
                <div className="kpi-card">
                  <span>{result.tco.ownership_years}-Yr True TCO</span>
                  <strong>{fmtMoney(result.tco.true_total_cost)}</strong>
                </div>
              </div>

              <div className="panel panel-pad" style={{ marginBottom: 18 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
                  <h2 className="panel-title">
                    {result.tco.ownership_years}-Year Cost Breakdown {loading ? '…' : ''}
                  </h2>
                  <span className="mono" style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>
                    ${result.tco.cost_per_mile.toFixed(2)}/mi · Est. Resale{' '}
                    {fmtMoney(result.tco.estimated_resale_value)}
                  </span>
                </div>

                <div className="bar-stack">
                  {BREAKDOWN_META.map((item) => {
                    const val = breakdown[item.key] || 0;
                    const pct = Math.max(0, (val / totalTco) * 100);
                    return (
                      <div
                        key={item.key}
                        style={{ width: `${pct}%`, background: item.color }}
                        title={`${item.label}: ${fmtMoney(val)} (${pct.toFixed(1)}%)`}
                      />
                    );
                  })}
                </div>

                <div className="bar-legend">
                  {BREAKDOWN_META.map((item) => (
                    <div key={item.key} className="legend-item">
                      <span className="legend-left">
                        <span className="legend-swatch" style={{ background: item.color }} />
                        <span>{item.label}</span>
                      </span>
                      <strong className="mono">{fmtMoney(breakdown[item.key] || 0)}</strong>
                    </div>
                  ))}
                </div>
              </div>

              <div className="panel">
                <div className="panel-header">
                  <h2 className="panel-title">
                    <DollarSign size={16} /> Financing Rate Comparison (Walk In Pre-Approved)
                  </h2>
                  <span className="badge badge-green">
                    Principal: {fmtMoney(result.loan_principal)}
                  </span>
                </div>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Financing Source</th>
                        <th>APR</th>
                        <th>Monthly Payment</th>
                        <th>Total Interest</th>
                        <th>Savings vs Dealer</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.financing.scenarios.map((sc, i) => (
                        <tr key={i} className={i === 0 ? 'row-highlight' : ''}>
                          <td>
                            <strong>{sc.label}</strong>
                          </td>
                          <td className="mono">{sc.apr.toFixed(2)}%</td>
                          <td className="mono">${sc.monthly_payment.toFixed(2)}/mo</td>
                          <td className="mono">{fmtMoney(sc.total_interest)}</td>
                          <td
                            className="mono"
                            style={{
                              color: sc.savings_vs_dealer > 0 ? 'var(--success)' : 'var(--ink-muted)',
                            }}
                          >
                            {sc.savings_vs_dealer > 0 ? `Save ${fmtMoney(sc.savings_vs_dealer)}` : 'Baseline'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
