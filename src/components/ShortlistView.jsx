import { useState } from 'react';
import {
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Search,
  AlertTriangle,
  Award,
  RefreshCw,
  Globe,
  Sparkles,
  FileText,
} from 'lucide-react';
import { api, fmtMoney } from '../services/api';

const EMPTY_FORM = {
  vin: '',
  year: 2022,
  make: 'Toyota',
  model: 'Camry',
  trim: 'Hybrid SE',
  asking_price: 24900,
  mileage: 32000,
  title_status: 'clean',
  accidents: 0,
  owners: 1,
  seller_type: 'dealer',
  dealer_name: '',
  dealer_email: '',
  dealer_phone: '',
  days_on_lot: 28,
  doc_fee: 499,
  addons_fee: 695,
  listing_url: '',
  listing_text: '',
};

function scoreBadgeClass(score) {
  if (score >= 82) return 'badge-green';
  if (score >= 65) return 'badge-amber';
  return 'badge-red';
}

export default function ShortlistView({
  vehicles,
  comparison,
  profile,
  onAddVehicle,
  onDeleteVehicle,
  onRefreshNhtsa,
  onLoadSamples,
  onOpenNegotiation,
}) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [adding, setAdding] = useState(false);
  const [scrapeUrl, setScrapeUrl] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [scraping, setScraping] = useState(false);
  const [scrapeBanner, setScrapeBanner] = useState(null);
  const [vinLookup, setVinLookup] = useState('');
  const [nhtsaRes, setNhtsaRes] = useState(null);
  const [checkingNhtsa, setCheckingNhtsa] = useState(false);
  const [checkingId, setCheckingId] = useState(null);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState('');

  async function handleScrapeUrl(e) {
    e.preventDefault();
    if (!scrapeUrl.trim()) return;
    setScraping(true);
    setError('');
    setScrapeBanner(null);
    try {
      const res = await api.scrapeListing({
        url: scrapeUrl.trim(),
        tax_rate: profile.tax_rate ?? 0.0825,
      });
      if (res.ok && res.listing) {
        const l = res.listing;
        setForm((prev) => ({
          ...prev,
          listing_url: l.listing_url || scrapeUrl.trim(),
          vin: l.vin || prev.vin,
          year: l.year || prev.year,
          make: l.make || prev.make,
          model: l.model || prev.model,
          trim: l.trim || prev.trim,
          asking_price: l.asking_price || prev.asking_price,
          mileage: l.mileage || prev.mileage,
          title_status: l.title_status || 'clean',
          accidents: l.accidents ?? 0,
          dealer_name: l.dealer_name || prev.dealer_name,
          dealer_email: l.dealer_email || prev.dealer_email,
          dealer_phone: l.dealer_phone || prev.dealer_phone,
          doc_fee: l.doc_fee ?? prev.doc_fee,
          addons_fee: l.addons_fee ?? prev.addons_fee,
          listing_text: l.listing_text || prev.listing_text,
        }));
        setScrapeBanner({
          type: 'success',
          text: `Extracted listing from ${res.source_site} (${res.extraction_method.replace(/_/g, ' ')}). Review the pre-filled fields below and click Score & Save.`,
        });
      }
    } catch (err) {
      setScrapeBanner({ type: 'error', text: err.message });
    } finally {
      setScraping(false);
    }
  }

  async function handleParseText() {
    if (!pasteText.trim()) return;
    setScraping(true);
    setScrapeBanner(null);
    try {
      const res = await api.scrapeListing({
        raw_text: pasteText.trim(),
        tax_rate: profile.tax_rate ?? 0.0825,
      });
      if (res.ok && res.listing) {
        const l = res.listing;
        setForm((prev) => ({
          ...prev,
          vin: l.vin || prev.vin,
          year: l.year || prev.year,
          make: l.make || prev.make,
          model: l.model || prev.model,
          trim: l.trim || prev.trim,
          asking_price: l.asking_price || prev.asking_price,
          mileage: l.mileage || prev.mileage,
          title_status: l.title_status || 'clean',
          accidents: l.accidents ?? 0,
          dealer_email: l.dealer_email || prev.dealer_email,
          dealer_phone: l.dealer_phone || prev.dealer_phone,
          doc_fee: l.doc_fee ?? prev.doc_fee,
          addons_fee: l.addons_fee ?? prev.addons_fee,
          listing_text: l.listing_text || pasteText.trim(),
        }));
        setScrapeBanner({
          type: 'success',
          text: 'Extracted structured vehicle details from pasted text into the listing form below.',
        });
        setPasteText('');
      }
    } catch (err) {
      setScrapeBanner({ type: 'error', text: err.message });
    } finally {
      setScraping(false);
    }
  }

  async function handleAddListing(e) {
    e.preventDefault();
    setAdding(true);
    setError('');
    try {
      await onAddVehicle({
        ...form,
        year: Number(form.year),
        asking_price: Number(form.asking_price),
        mileage: Number(form.mileage),
        accidents: Number(form.accidents),
        owners: Number(form.owners),
        days_on_lot: Number(form.days_on_lot),
        doc_fee: Number(form.doc_fee),
        addons_fee: Number(form.addons_fee),
      });
      setForm(EMPTY_FORM);
      setScrapeUrl('');
      setScrapeBanner(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setAdding(false);
    }
  }

  async function handleVinCheck(e) {
    e.preventDefault();
    if (!vinLookup.trim()) return;
    setCheckingNhtsa(true);
    setError('');
    try {
      const res = await api.checkNhtsa({ vin: vinLookup.trim() });
      setNhtsaRes(res);
      if (res.decoded_vin?.ok) {
        setForm((prev) => ({
          ...prev,
          vin: res.decoded_vin.vin,
          year: res.decoded_vin.year || prev.year,
          make: res.decoded_vin.make || prev.make,
          model: res.decoded_vin.model || prev.model,
          trim: res.decoded_vin.trim || prev.trim,
        }));
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setCheckingNhtsa(false);
    }
  }

  async function handleRefreshVehicleNhtsa(v) {
    setCheckingId(v.id);
    try {
      await onRefreshNhtsa(v);
    } catch (err) {
      setError(err.message);
    } finally {
      setCheckingId(null);
    }
  }

  async function handleSeed() {
    setSeeding(true);
    setError('');
    try {
      await onLoadSamples();
    } catch (err) {
      setError(err.message);
    } finally {
      setSeeding(false);
    }
  }

  return (
    <section>
      <div className="page-header">
        <div>
          <h1 className="page-title">Shortlist, URL Scraper &amp; VIN Analyzer</h1>
          <p className="page-subtitle">
            Import listings straight from Cars.com, Autotrader, CarGurus, Carvana, or dealer pages,
            decode live NHTSA recalls, flag hidden fees, and compare Out-The-Door totals side by side.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {vehicles.length === 0 && (
            <button
              id="btn-load-samples"
              className="btn btn-secondary"
              disabled={seeding}
              onClick={handleSeed}
            >
              <Sparkles size={15} /> {seeding ? 'Loading Samples…' : 'Load 3 Sample Listings'}
            </button>
          )}
          <button
            id="btn-go-negotiate-all"
            className="btn btn-primary"
            disabled={vehicles.length === 0}
            onClick={onOpenNegotiation}
          >
            Negotiate All {vehicles.length} Dealers Autonomously
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="alert-banner error">
          <span>
            <AlertTriangle size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {error}
          </span>
        </div>
      )}

      {/* Listing URL Scraper Panel */}
      <div className="panel panel-pad" style={{ marginBottom: 20 }}>
        <h2 className="panel-title" style={{ marginBottom: 8 }}>
          <Globe size={16} /> Listing URL Scraper &amp; Instant Text Extractor
        </h2>
        <p style={{ fontSize: 13, color: 'var(--ink-secondary)', marginTop: 0, marginBottom: 12 }}>
          Paste a vehicle listing URL (Cars.com, Autotrader, CarGurus, CarMax, Carvana, Edmunds,
          Craigslist, or dealership site) to pull structured JSON-LD &amp; OpenGraph specs automatically.
        </p>

        <form onSubmit={handleScrapeUrl} style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
          <input
            id="scrape-url-input"
            className="input"
            type="url"
            placeholder="https://www.cars.com/vehicledetail/... or dealer listing URL"
            value={scrapeUrl}
            onChange={(e) => setScrapeUrl(e.target.value)}
          />
          <button
            id="btn-scrape-url"
            type="submit"
            className="btn btn-primary"
            disabled={scraping || !scrapeUrl.trim()}
          >
            <Globe size={15} /> {scraping ? 'Extracting…' : 'Import URL'}
          </button>
        </form>

        {scrapeBanner && (
          <div role="alert" className={`alert-banner ${scrapeBanner.type}`} style={{ marginBottom: 10 }}>
            <span>{scrapeBanner.text}</span>
          </div>
        )}

        <details style={{ fontSize: 13 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600, color: 'var(--ink-secondary)' }}>
            <FileText size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
            Site blocked automated fetch? Paste listing text instead for instant extraction
          </summary>
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <textarea
              id="paste-listing-text"
              className="textarea"
              placeholder="Paste copied listing text (e.g., 2022 Toyota RAV4 Hybrid XLE $28,400 · 31,200 miles · VIN 2T3RWRFV4NW123456 · sales@dealer.com)..."
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
            />
            <button
              id="btn-parse-text"
              type="button"
              className="btn btn-secondary"
              disabled={scraping || !pasteText.trim()}
              onClick={handleParseText}
            >
              Extract Fields
            </button>
          </div>
        </details>
      </div>

      {/* Add Listing + Live NHTSA VIN Check */}
      <div className="two-col">
        <form className="panel panel-pad" onSubmit={handleAddListing}>
          <h2 className="panel-title" style={{ marginBottom: 14 }}>
            <Plus size={16} /> Score &amp; Save Listing to Shortlist
          </h2>
          <div className="field-grid" style={{ marginBottom: 10 }}>
            <div className="field">
              <label htmlFor="f-year">Year</label>
              <input
                id="f-year"
                type="number"
                className="input mono"
                required
                value={form.year}
                onChange={(e) => setForm({ ...form, year: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="f-make">Make</label>
              <input
                id="f-make"
                className="input"
                required
                value={form.make}
                onChange={(e) => setForm({ ...form, make: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="f-model">Model</label>
              <input
                id="f-model"
                className="input"
                required
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="f-trim">Trim</label>
              <input
                id="f-trim"
                className="input"
                value={form.trim}
                onChange={(e) => setForm({ ...form, trim: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="f-price">Asking Price ($)</label>
              <input
                id="f-price"
                type="number"
                className="input mono"
                required
                value={form.asking_price}
                onChange={(e) => setForm({ ...form, asking_price: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="f-mileage">Mileage</label>
              <input
                id="f-mileage"
                type="number"
                className="input mono"
                required
                value={form.mileage}
                onChange={(e) => setForm({ ...form, mileage: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="f-dealer">Dealer / Seller</label>
              <input
                id="f-dealer"
                className="input"
                placeholder="e.g., Metro Toyota"
                value={form.dealer_name}
                onChange={(e) => setForm({ ...form, dealer_name: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="f-dealer-email">Dealer Email (Gmail)</label>
              <input
                id="f-dealer-email"
                type="email"
                className="input"
                placeholder="sales@dealer.com"
                value={form.dealer_email}
                onChange={(e) => setForm({ ...form, dealer_email: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="f-dealer-phone">Dealer Phone (SMS)</label>
              <input
                id="f-dealer-phone"
                className="input mono"
                placeholder="+15125550199"
                value={form.dealer_phone}
                onChange={(e) => setForm({ ...form, dealer_phone: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="f-days">Days on Lot</label>
              <input
                id="f-days"
                type="number"
                className="input mono"
                value={form.days_on_lot}
                onChange={(e) => setForm({ ...form, days_on_lot: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="f-doc">Doc Fee ($)</label>
              <input
                id="f-doc"
                type="number"
                className="input mono"
                value={form.doc_fee}
                onChange={(e) => setForm({ ...form, doc_fee: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="f-addons">Add-Ons / Prep ($)</label>
              <input
                id="f-addons"
                type="number"
                className="input mono"
                value={form.addons_fee}
                onChange={(e) => setForm({ ...form, addons_fee: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="f-title">Title Status</label>
              <select
                id="f-title"
                className="select"
                value={form.title_status}
                onChange={(e) => setForm({ ...form, title_status: e.target.value })}
              >
                <option value="clean">Clean</option>
                <option value="rebuilt">Rebuilt</option>
                <option value="salvage">Salvage</option>
                <option value="lemon">Lemon / Buyback</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="f-accidents">Accidents</label>
              <input
                id="f-accidents"
                type="number"
                min={0}
                className="input mono"
                value={form.accidents}
                onChange={(e) => setForm({ ...form, accidents: e.target.value })}
              />
            </div>
          </div>

          <div className="field" style={{ marginBottom: 12 }}>
            <label htmlFor="f-notes">Listing Description / Dealer Fee Disclosures</label>
            <textarea
              id="f-notes"
              className="textarea"
              placeholder="Scanned automatically for title, mechanical, and junk-fee red flags..."
              value={form.listing_text}
              onChange={(e) => setForm({ ...form, listing_text: e.target.value })}
            />
          </div>

          <button id="btn-add-listing" type="submit" className="btn btn-primary" disabled={adding}>
            <Plus size={15} /> {adding ? 'Scoring & Saving…' : 'Score & Save to Shortlist'}
          </button>
        </form>

        <div className="panel panel-pad">
          <h2 className="panel-title" style={{ marginBottom: 10 }}>
            <ShieldCheck size={16} /> Live NHTSA VIN Decoder &amp; Recall Lookup
          </h2>
          <p style={{ fontSize: 13, color: 'var(--ink-secondary)', marginTop: 0, marginBottom: 12 }}>
            Queries official U.S. DOT NHTSA records live for factory specs, open safety recalls, and
            owner defect complaints. Decoded specs auto-fill the form on the left.
          </p>

          <form onSubmit={handleVinCheck} style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            <input
              id="vin-lookup-input"
              className="input mono"
              placeholder="Enter 17-char VIN (e.g., 4T1G11AK5NU654321)"
              value={vinLookup}
              onChange={(e) => setVinLookup(e.target.value.toUpperCase())}
            />
            <button
              id="btn-vin-lookup"
              type="submit"
              className="btn btn-primary"
              disabled={checkingNhtsa}
            >
              <Search size={15} /> {checkingNhtsa ? 'Checking…' : 'Decode'}
            </button>
          </form>

          {nhtsaRes ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {nhtsaRes.decoded_vin?.ok ? (
                <div className="inline-note">
                  <strong>
                    {nhtsaRes.decoded_vin.year} {nhtsaRes.decoded_vin.make}{' '}
                    {nhtsaRes.decoded_vin.model} {nhtsaRes.decoded_vin.trim}
                  </strong>
                  <div style={{ marginTop: 4, fontSize: 12.5 }}>
                    {nhtsaRes.decoded_vin.body_class} · {nhtsaRes.decoded_vin.drive_type || 'Drive N/A'}{' '}
                    · {nhtsaRes.decoded_vin.fuel_type || 'Gas'} · Plant:{' '}
                    {nhtsaRes.decoded_vin.plant_country || 'N/A'}
                  </div>
                </div>
              ) : (
                <div className="flag-item high">
                  <ShieldAlert size={15} /> {nhtsaRes.decoded_vin?.error || 'VIN lookup failed'}
                </div>
              )}

              {nhtsaRes.recalls && (
                <div className="metric-strip">
                  <div className="metric-cell">
                    <span>Open Recalls</span>
                    <strong>{nhtsaRes.recalls.count}</strong>
                  </div>
                  <div className="metric-cell">
                    <span>Complaints</span>
                    <strong>{nhtsaRes.complaints?.count ?? 0}</strong>
                  </div>
                  <div className="metric-cell">
                    <span>Complaint Risk</span>
                    <strong style={{ textTransform: 'capitalize' }}>
                      {nhtsaRes.complaints?.risk_level || 'unknown'}
                    </strong>
                  </div>
                </div>
              )}

              {nhtsaRes.recalls?.recalls?.length > 0 && (
                <div className="flag-list">
                  {nhtsaRes.recalls.recalls.slice(0, 3).map((rec, i) => (
                    <div key={i} className="flag-item medium">
                      <div>
                        <strong>
                          {rec.campaign_number}: {rec.component}
                        </strong>
                        <div style={{ fontSize: 12, marginTop: 2 }}>{rec.summary.slice(0, 170)}…</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="inline-note">
              Click <strong>Live NHTSA Check</strong> on any shortlisted car card below to pull official
              recalls and owner complaint trends.
            </div>
          )}
        </div>
      </div>

      {/* Side-by-Side Comparison Matrix */}
      {comparison && comparison.count > 0 && (
        <div className="panel" style={{ marginBottom: 24 }}>
          <div className="panel-header">
            <h2 className="panel-title">
              <Award size={16} /> Side-by-Side Comparison Matrix
            </h2>
            <span className="badge badge-green">
              Best Value: {comparison.best_overall?.label}
            </span>
          </div>
          <div
            style={{
              padding: '12px 20px',
              borderBottom: '1px solid var(--border-hairline)',
              fontSize: 13.5,
              color: 'var(--ink-secondary)',
            }}
          >
            {comparison.summary}
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Vehicle</th>
                  <th>Dealer</th>
                  <th>Asking</th>
                  <th>Est. OTD</th>
                  <th>Target OTD</th>
                  <th>5-Yr TCO</th>
                  <th>Deal Score</th>
                  <th>Negotiability</th>
                </tr>
              </thead>
              <tbody>
                {comparison.vehicles.map((row) => (
                  <tr
                    key={row.id}
                    className={row.id === comparison.best_overall?.id ? 'row-highlight' : ''}
                  >
                    <td>
                      <strong>{row.label}</strong>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                        {row.mileage.toLocaleString()} mi · {row.days_on_lot}d on lot
                      </div>
                    </td>
                    <td>{row.dealer_name}</td>
                    <td className="mono">{fmtMoney(row.asking_price)}</td>
                    <td className="mono">
                      <strong>{fmtMoney(row.estimated_otd)}</strong>
                    </td>
                    <td className="mono" style={{ color: 'var(--success)' }}>
                      {fmtMoney(row.target_otd)}
                    </td>
                    <td className="mono">{fmtMoney(row.five_year_tco)}</td>
                    <td>
                      <span className={`badge ${scoreBadgeClass(row.deal_score)}`}>
                        {row.deal_score}/100
                      </span>
                    </td>
                    <td>
                      <span className="badge badge-neutral mono">{row.negotiability_score}/100</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Shortlist Cards */}
      <p className="section-label">Shortlisted Vehicles ({vehicles.length})</p>
      <div className="vehicle-grid">
        {vehicles.map((v) => {
          const recalls = v.nhtsa_data?.recalls?.count;
          const complaints = v.nhtsa_data?.complaints?.count;
          return (
            <article key={v.id} className="panel vehicle-card">
              <div className="vehicle-head">
                <div>
                  <h3 className="vehicle-name">
                    {v.year} {v.make} {v.model} {v.trim}
                  </h3>
                  <div className="vehicle-meta">
                    {v.dealer_name} · {Number(v.mileage).toLocaleString()} mi · {v.days_on_lot}d on lot
                  </div>
                </div>
                <div className={`score-pill ${scoreBadgeClass(v.deal_score)}`}>{v.deal_score}</div>
              </div>

              <div className="metric-strip">
                <div className="metric-cell">
                  <span>Asking</span>
                  <strong>{fmtMoney(v.asking_price)}</strong>
                </div>
                <div className="metric-cell">
                  <span>Est. OTD</span>
                  <strong>{fmtMoney(v.estimated_otd)}</strong>
                </div>
                <div className="metric-cell">
                  <span>Fair Range</span>
                  <strong>
                    {fmtMoney(v.fair_value_low)}–{Math.round((v.fair_value_high || 0) / 1000)}k
                  </strong>
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <span className={`badge ${scoreBadgeClass(v.deal_score)}`}>{v.verdict}</span>
                {v.addons_fee > 0 && (
                  <span className="badge badge-red">+{fmtMoney(v.addons_fee)} Add-Ons</span>
                )}
                {recalls !== undefined && (
                  <span className={`badge ${recalls > 0 ? 'badge-amber' : 'badge-green'}`}>
                    NHTSA: {recalls} recalls · {complaints ?? 0} complaints
                  </span>
                )}
              </div>

              {v.red_flags && v.red_flags.length > 0 && (
                <div className="flag-list">
                  {v.red_flags.slice(0, 3).map((flag, i) => (
                    <div key={i} className={`flag-item ${flag.severity}`}>
                      <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 2 }} />
                      <div>
                        <strong>{flag.title}:</strong> {flag.detail}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 'auto', paddingTop: 6 }}>
                <button
                  id={`btn-nhtsa-${v.id}`}
                  className="btn btn-secondary btn-sm"
                  disabled={checkingId === v.id}
                  onClick={() => handleRefreshVehicleNhtsa(v)}
                >
                  <RefreshCw size={13} />
                  {checkingId === v.id ? 'Checking NHTSA…' : 'Live NHTSA Check'}
                </button>
                <button
                  id={`btn-del-${v.id}`}
                  className="btn btn-danger-ghost btn-sm"
                  onClick={() => onDeleteVehicle(v.id)}
                >
                  <Trash2 size={14} /> Remove
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
