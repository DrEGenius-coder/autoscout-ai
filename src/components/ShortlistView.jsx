import { useCallback, useEffect, useState } from 'react';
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
  ExternalLink,
  X,
  Bookmark,
  Download,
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
  consideredModels,
  comparison,
  profile,
  runtimeConfig,
  autoFindSignal,
  onAddVehicle,
  onDeleteVehicle,
  onRefreshNhtsa,
  onLoadSamples,
  onAddHighlightedModel,
  onRemoveConsideredModel,
  onOpenNegotiation,
  onOpenConcierge,
}) {
  // Live Car Finder state
  const [searchLocation, setSearchLocation] = useState(profile.location || 'Austin, TX');
  const [searchBudget, setSearchBudget] = useState(profile.budget_max || 28000);
  const [searchMileage, setSearchMileage] = useState(profile.max_mileage || 65000);
  const [searchRadius, setSearchRadius] = useState(75);
  const [finding, setFinding] = useState(false);
  const [finderResults, setFinderResults] = useState(null);
  const [quickModel, setQuickModel] = useState('');
  const [importingUrl, setImportingUrl] = useState('');

  // Segmented tool panel state (url | manual | vin)
  const [toolTab, setToolTab] = useState('url');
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

  useEffect(() => {
    setSearchLocation(profile.location || 'Austin, TX');
    setSearchBudget(profile.budget_max || 28000);
    setSearchMileage(profile.max_mileage || 65000);
  }, [profile.location, profile.budget_max, profile.max_mileage]);

  const runLiveFinder = useCallback(async () => {
    if (!consideredModels.length) return;
    setFinding(true);
    setError('');
    try {
      const res = await api.findListings({
        models: consideredModels,
        budget_max: Number(searchBudget),
        max_mileage: Number(searchMileage),
        location: searchLocation,
        radius: Number(searchRadius),
        tax_rate: profile.tax_rate ?? 0.0825,
        gemini_api_key: runtimeConfig?.geminiApiKey || '',
        gemini_model: runtimeConfig?.geminiModel || 'gemini-2.5-flash',
      });
      setFinderResults(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setFinding(false);
    }
  }, [
    consideredModels,
    searchBudget,
    searchMileage,
    searchLocation,
    searchRadius,
    profile.tax_rate,
    runtimeConfig?.geminiApiKey,
    runtimeConfig?.geminiModel,
  ]);

  // Auto-run search when navigated from AI Concierge's "Find Suitable Cars for Sale" CTA
  useEffect(() => {
    if (autoFindSignal > 0 && consideredModels.length > 0) {
      runLiveFinder();
    }
  }, [autoFindSignal]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleQuickAddConsidered(e) {
    e.preventDefault();
    if (!quickModel.trim()) return;
    setError('');
    try {
      await onAddHighlightedModel(quickModel.trim());
      setQuickModel('');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleImportDiscoveredHit(hit) {
    setImportingUrl(hit.url);
    setError('');
    setScrapeBanner(null);
    try {
      // If Gemini Search Grounding already gave us full price & mileage, allow immediate shortlist save OR enrich via scrape
      let scraped = null;
      if (hit.url) {
        try {
          scraped = await api.scrapeListing({
            url: hit.url,
            tax_rate: profile.tax_rate ?? 0.0825,
          });
        } catch {
          scraped = null;
        }
      }

      const l = scraped?.ok && scraped.listing ? scraped.listing : null;
      const merged = {
        ...EMPTY_FORM,
        listing_url: hit.url || '',
        vin: l?.vin || '',
        year: l?.year || hit.year || 2022,
        make: l?.make || hit.make || '',
        model: l?.model || hit.model || '',
        trim: l?.trim || hit.trim || '',
        asking_price: l?.asking_price || hit.asking_price || 0,
        mileage: l?.mileage || hit.mileage || 0,
        dealer_name: l?.dealer_name || hit.dealer_name || hit.source || 'Online Dealer',
        dealer_email: l?.dealer_email || '',
        dealer_phone: l?.dealer_phone || '',
        location: l?.location || hit.location || searchLocation,
        doc_fee: l?.doc_fee ?? 499,
        addons_fee: l?.addons_fee ?? 0,
        listing_text: l?.listing_text || hit.snippet || hit.title || '',
      };

      if (merged.asking_price > 0 && merged.mileage > 0 && merged.make && merged.model) {
        await onAddVehicle(merged);
        setScrapeBanner({
          type: 'success',
          text: `Added ${merged.year} ${merged.make} ${merged.model} (${fmtMoney(merged.asking_price)}) directly to your Shortlist.`,
        });
      } else {
        setForm({
          ...merged,
          asking_price: merged.asking_price || Number(searchBudget),
          mileage: merged.mileage || 35000,
        });
        setToolTab('manual');
        setScrapeBanner({
          type: 'info',
          text: `Pre-filled ${merged.year} ${merged.make} ${merged.model} from ${hit.source}. Confirm price & mileage below and click Score & Save.`,
        });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setImportingUrl('');
    }
  }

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
        setToolTab('manual');
        setScrapeBanner({
          type: 'success',
          text: `Extracted listing from ${res.source_site}. Review pre-filled fields below and click Score & Save.`,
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
        setToolTab('manual');
        setPasteText('');
        setScrapeBanner({
          type: 'success',
          text: 'Extracted structured details from pasted listing text. Review below and click Score & Save.',
        });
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
      setScrapeBanner({ type: 'success', text: 'Scored and added vehicle to your Shortlist.' });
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
          <h1 className="page-title">Find Cars for Sale &amp; Shortlist</h1>
          <p className="page-subtitle">
            Search live inventory for every model in your consideration list, import and score specific
            listings against fair market value, check NHTSA recalls, and compare Out-The-Door totals.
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
            Negotiate Shortlist ({vehicles.length})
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

      {/* ---------------- Live Car Finder Hub for Models in Consideration ---------------- */}
      <div className="panel" style={{ marginBottom: 22 }}>
        <div className="panel-header">
          <h2 className="panel-title">
            <Bookmark size={16} /> Live Car Finder — Models in Consideration ({consideredModels.length})
          </h2>
          {finderResults && (
            <span className="badge badge-green">
              {finderResults.engine === 'gemini_google_search'
                ? 'Live AI Web Search Grounding'
                : `Live Marketplace & Web Discovery (${finderResults.total_live_hits} hits)`}
            </span>
          )}
        </div>

        <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Considered Model Chips + Quick Add */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            {consideredModels.map((m) => (
              <span key={m.id} className="considered-chip">
                <strong>
                  {m.make} {m.model}
                </strong>
                <span className="considered-chip-sub">
                  {m.recommended_years || '2020-2024'}
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${m.make} ${m.model}`}
                  onClick={() => onRemoveConsideredModel(m.id)}
                >
                  <X size={13} />
                </button>
              </span>
            ))}

            <form
              onSubmit={handleQuickAddConsidered}
              style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}
            >
              <input
                id="finder-add-model"
                className="input"
                style={{ width: 210, padding: '6px 10px', fontSize: 13 }}
                placeholder="+ Add model (e.g. Honda CR-V)"
                value={quickModel}
                onChange={(e) => setQuickModel(e.target.value)}
              />
              <button
                type="submit"
                className="btn btn-secondary btn-sm"
                disabled={!quickModel.trim()}
              >
                Add
              </button>
            </form>
          </div>

          {consideredModels.length === 0 ? (
            <div className="inline-note" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <span>
                Add car models above or highlight recommended models in <strong>AI Concierge</strong>{' '}
                so AutoScout can hunt for matching listings near you.
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onOpenConcierge}
              >
                Open AI Concierge
              </button>
            </div>
          ) : (
            <div className="finder-search-bar">
              <div className="field">
                <label htmlFor="find-loc">City or ZIP</label>
                <input
                  id="find-loc"
                  className="input"
                  value={searchLocation}
                  onChange={(e) => setSearchLocation(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="find-budget">Max Price ($)</label>
                <input
                  id="find-budget"
                  type="number"
                  step={500}
                  className="input mono"
                  value={searchBudget}
                  onChange={(e) => setSearchBudget(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="find-miles">Max Mileage</label>
                <input
                  id="find-miles"
                  type="number"
                  step={5000}
                  className="input mono"
                  value={searchMileage}
                  onChange={(e) => setSearchMileage(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="find-radius">Radius</label>
                <select
                  id="find-radius"
                  className="select mono"
                  value={searchRadius}
                  onChange={(e) => setSearchRadius(Number(e.target.value))}
                >
                  <option value={25}>25 mi</option>
                  <option value={50}>50 mi</option>
                  <option value={75}>75 mi</option>
                  <option value={150}>150 mi</option>
                  <option value={300}>300 mi</option>
                </select>
              </div>
              <button
                id="btn-run-finder"
                type="button"
                className="btn btn-primary"
                style={{ alignSelf: 'end', height: 40 }}
                disabled={finding}
                onClick={runLiveFinder}
              >
                <Search size={15} />
                {finding ? 'Searching Market…' : 'Find Cars for Sale'}
              </button>
            </div>
          )}

          {/* Live Finder Results Grouped by Considered Model */}
          {finderResults && finderResults.groups?.length > 0 && (
            <div className="finder-groups">
              {finderResults.groups.map((grp) => (
                <div key={grp.model_id} className="finder-group-card">
                  <div className="finder-group-head">
                    <div>
                      <h3 style={{ margin: 0, fontSize: 16.5 }}>
                        {grp.make} {grp.model} {grp.preferred_trim}
                      </h3>
                      <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 2 }}>
                        Sweet-spot years <strong>{grp.buying_target.sweet_spot_years}</strong> · Fair
                        asking <strong>{grp.buying_target.fair_price_range}</strong> · Target OTD{' '}
                        <strong>≤ {fmtMoney(grp.buying_target.target_otd_ceiling)}</strong>
                      </div>
                    </div>
                    {grp.buying_target.reliability_score > 0 && (
                      <span className="badge badge-green mono">
                        Reliability {grp.buying_target.reliability_score}/100
                      </span>
                    )}
                  </div>

                  <div className="finder-watchout">
                    <strong>What to look for:</strong> {grp.buying_target.watch_out}
                    {grp.buying_target.avoid_years?.length > 0 && (
                      <span style={{ color: 'var(--danger)', marginLeft: 8 }}>
                        (Avoid: {grp.buying_target.avoid_years.join(', ')})
                      </span>
                    )}
                  </div>

                  {/* Pre-Filtered 1-Click Marketplace Launchers */}
                  <div>
                    <p className="section-label" style={{ marginBottom: 7 }}>
                      Pre-Filtered Live Marketplaces ({searchLocation} · ≤ {fmtMoney(searchBudget)} · ≤{' '}
                      {Number(searchMileage).toLocaleString()} mi)
                    </p>
                    <div className="marketplace-row">
                      {grp.marketplace_links.map((ml, mi) => (
                        <a
                          key={mi}
                          href={ml.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="marketplace-link"
                        >
                          <span>
                            <strong>{ml.site}</strong>
                            <small>{ml.tag}</small>
                          </span>
                          <ExternalLink size={13} />
                        </a>
                      ))}
                    </div>
                  </div>

                  {/* Live Web & AI-Discovered Listings */}
                  {grp.live_results?.length > 0 && (
                    <div>
                      <p className="section-label" style={{ marginBottom: 7 }}>
                        Live Discovered Listings &amp; Inventory Matches ({grp.live_results.length})
                      </p>
                      <div className="discovered-grid">
                        {grp.live_results.map((hit, hi) => (
                          <div key={hi} className="discovered-card">
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, alignItems: 'center' }}>
                              <span className="badge badge-neutral">{hit.source}</span>
                              {hit.asking_price && (
                                <strong className="mono" style={{ color: 'var(--accent)' }}>
                                  {fmtMoney(hit.asking_price)}
                                </strong>
                              )}
                            </div>
                            <div className="discovered-title">{hit.title}</div>
                            {(hit.mileage || hit.dealer_name) && (
                              <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                                {hit.mileage ? `${Number(hit.mileage).toLocaleString()} mi` : ''}
                                {hit.mileage && hit.dealer_name ? ' · ' : ''}
                                {hit.dealer_name || ''}
                              </div>
                            )}
                            {hit.snippet && <p className="discovered-snippet">{hit.snippet}</p>}
                            <div style={{ display: 'flex', gap: 6, marginTop: 'auto', paddingTop: 4 }}>
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                style={{ flex: 1 }}
                                disabled={importingUrl === hit.url}
                                onClick={() => handleImportDiscoveredHit(hit)}
                              >
                                <Download size={13} />
                                {importingUrl === hit.url ? 'Importing…' : 'Import & Score'}
                              </button>
                              {hit.url && (
                                <a
                                  href={hit.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="btn btn-secondary btn-sm"
                                >
                                  Open <ExternalLink size={12} />
                                </a>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ---------------- Compact Segmented Tool Panel: URL Import / Manual / VIN Check ---------------- */}
      <div className="panel" style={{ marginBottom: 24 }}>
        <div className="panel-header">
          <div className="segmented-tabs">
            <button
              id="subtab-url"
              type="button"
              className={`seg-btn ${toolTab === 'url' ? 'active' : ''}`}
              onClick={() => setToolTab('url')}
            >
              <Globe size={14} /> Import Listing URL / Text
            </button>
            <button
              id="subtab-manual"
              type="button"
              className={`seg-btn ${toolTab === 'manual' ? 'active' : ''}`}
              onClick={() => setToolTab('manual')}
            >
              <Plus size={14} /> Score &amp; Add Listing
            </button>
            <button
              id="subtab-vin"
              type="button"
              className={`seg-btn ${toolTab === 'vin' ? 'active' : ''}`}
              onClick={() => setToolTab('vin')}
            >
              <ShieldCheck size={14} /> Live NHTSA VIN Check
            </button>
          </div>
        </div>

        <div className="panel-pad">
          {scrapeBanner && (
            <div role="alert" className={`alert-banner ${scrapeBanner.type}`}>
              <span>{scrapeBanner.text}</span>
            </div>
          )}

          {toolTab === 'url' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <form onSubmit={handleScrapeUrl} style={{ display: 'flex', gap: 8 }}>
                <input
                  id="scrape-url-input"
                  className="input"
                  type="url"
                  placeholder="Paste any listing URL from Cars.com, Autotrader, CarGurus, CarMax, Carvana, or dealer site..."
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

              <details style={{ fontSize: 13 }}>
                <summary style={{ cursor: 'pointer', fontWeight: 600, color: 'var(--ink-secondary)' }}>
                  <FileText size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                  Or paste copied listing text for instant extraction
                </summary>
                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <textarea
                    id="paste-listing-text"
                    className="textarea"
                    placeholder="Paste copied listing text (e.g., 2022 Toyota RAV4 Hybrid XLE $28,400 · 31,200 miles · VIN 2T3RWRFV4NW123456)..."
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
          )}

          {toolTab === 'manual' && (
            <form onSubmit={handleAddListing}>
              <div className="field-grid" style={{ marginBottom: 12 }}>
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
                  <label htmlFor="f-dealer-email">Dealer Email</label>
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
                  <label htmlFor="f-dealer-phone">Dealer Phone</label>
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
                <label htmlFor="f-notes">Listing Description / Fee Disclosures</label>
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
          )}

          {toolTab === 'vin' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <form onSubmit={handleVinCheck} style={{ display: 'flex', gap: 8 }}>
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
                  <Search size={15} /> {checkingNhtsa ? 'Checking…' : 'Decode & Check Recalls'}
                </button>
              </form>

              {nhtsaRes && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {nhtsaRes.decoded_vin?.ok ? (
                    <div className="inline-note">
                      <strong>
                        {nhtsaRes.decoded_vin.year} {nhtsaRes.decoded_vin.make}{' '}
                        {nhtsaRes.decoded_vin.model} {nhtsaRes.decoded_vin.trim}
                      </strong>
                      <div style={{ marginTop: 4, fontSize: 12.5 }}>
                        {nhtsaRes.decoded_vin.body_class} ·{' '}
                        {nhtsaRes.decoded_vin.drive_type || 'Drive N/A'} ·{' '}
                        {nhtsaRes.decoded_vin.fuel_type || 'Gas'} · Plant:{' '}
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
                </div>
              )}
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
      <p className="section-label">Shortlisted Cars for Negotiation ({vehicles.length})</p>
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
