import { useEffect, useState } from 'react';
import { Calculator, DollarSign } from 'lucide-react';
import { api, fmtMoney } from '../services/api';

const BREAKDOWN_META = [
  { key: 'depreciation', label: 'Depreciation', color: '#194d3b' },
  { key: 'insurance', label: 'Insurance', color: '#3b6e5c' },
  { key: 'fuel_or_charging', label: 'Fuel / Charging', color: '#c47b27' },
  { key: 'maintenance_and_repairs', label: 'Maintenance & Repairs', color: '#8a5a44' },
  { key: 'taxes_and_fees', label: 'Taxes & Fees', color: '#6b7280' },
  { key: 'financing_interest', label: 'Loan Interest', color: '#b42318' },
];

export default function TcoLabView({ vehicles, profile }) {
  const [selectedId, setSelectedId] = useState(vehicles[0]?.id || '');
  const [params, setParams] = useState({
    purchase_price: vehicles[0]?.asking_price || 26500,
    down_payment: profile?.down_payment || 5000,
    trade_in: 0,
    apr: 6.25,
    term_months: 60,
    tax_rate: profile?.tax_rate ?? 0.0825,
    fees: (vehicles[0]?.doc_fee || 499) + (vehicles[0]?.addons_fee || 0) + 385,
    annual_miles: profile?.annual_miles || 12000,
    mpg: 36,
    fuel_type: 'hybrid',
    fuel_price: 3.55,
    annual_insurance: 1520,
    annual_maintenance: 460,
    ownership_years: 5,
    make: vehicles[0]?.make || 'Toyota',
    model: vehicles[0]?.model || 'RAV4',
  });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function loadVehicle(id) {
    setSelectedId(id);
    const v = vehicles.find((x) => x.id === id);
    if (!v) return;
    const combined = `${v.model} ${v.trim || ''}`.toLowerCase();
    const isHybrid = combined.includes('hybrid');
    const isEv = /(ev|model 3|ioniq|bolt)/i.test(combined);
    setParams((prev) => ({
      ...prev,
      purchase_price: v.asking_price,
      fees: Number(v.doc_fee || 499) + Number(v.addons_fee || 0) + 385,
      fuel_type: isEv ? 'ev' : isHybrid ? 'hybrid' : 'gas',
      mpg: isEv ? 115 : isHybrid ? 40 : 28,
      make: v.make,
      model: v.model,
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
  }, [params]);

  const breakdown = result?.tco?.breakdown || {};
  const totalTco = Math.max(1, result?.tco?.true_total_cost || 1);

  return (
    <section>
      <div className="page-header">
        <div>
          <h1 className="page-title">Total Cost of Ownership &amp; Financing Lab</h1>
          <p className="page-subtitle">
            Look past the monthly payment. Model 3/5/7-year depreciation, fuel, insurance, maintenance,
            and Credit Union pre-approval savings against dealer APR markups.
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
              <label htmlFor="tco-gas">Gas Price ($/gal)</label>
              <input
                id="tco-gas"
                type="number"
                className="input mono"
                step={0.1}
                value={params.fuel_price}
                onChange={(e) => setParams({ ...params, fuel_price: e.target.value })}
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
