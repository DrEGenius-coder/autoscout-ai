import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  FileText,
  ExternalLink,
  X,
  Bookmark,
  Check,
  Zap,
  MapPin,
  Car,
  SlidersHorizontal,
  BookOpen,
  ArrowRight,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { api, fmtMoney } from '../services/api';
import { getModelGuide } from '../../lib/catalog';

const EMPTY_FORM = {
  vin: '',
  year: 2022,
  make: 'Mazda',
  model: 'CX-30',
  trim: '2.5 Turbo',
  asking_price: 25900,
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
  addons_fee: 0,
  listing_url: '',
  listing_text: '',
};

function scoreBadgeClass(score) {
  if (score >= 80) return 'badge-green';
  if (score >= 62) return 'badge-amber';
  return 'badge-red';
}

export default function ShortlistView({
  vehicles,
  consideredModels,
  comparison,
  profile,
  autoFindSignal,
  onSaveProfile,
  onAddVehicle,
  onBulkAddAndNegotiate,
  onDeleteVehicle,
  onClearShortlist,
  onRefreshNhtsa,
  onAddHighlightedModel,
  onRemoveConsideredModel,
  onOpenModelGuide,
  onOpenNegotiation,
  onOpenConcierge,
}) {
  const [subView, setSubView] = useState('search');

  // Search filters ($0 live search across TrueCar Dealers + Carvana + Craigslist Local)
  const [searchLocation, setSearchLocation] = useState(profile.location || '');
  const [searchBudget, setSearchBudget] = useState(profile.budget_max || 32000);
  const [searchMileage, setSearchMileage] = useState(profile.max_mileage || 65000);
  const [searchRadius, setSearchRadius] = useState(35);
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [finding, setFinding] = useState(false);
  const [finderResults, setFinderResults] = useState(null);
  const [quickModel, setQuickModel] = useState('');

  // In-app results filter, source filter, sort & multi-selection
  const [filterSource, setFilterSource] = useState('all');
  const [filterModel, setFilterModel] = useState('all');
  const [sortBy, setSortBy] = useState('score');
  const [selectedIds, setSelectedIds] = useState([]);
  const [kickingOff, setKickingOff] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);

  // Import URL / Manual / VIN drawer (tucked cleanly inside Shortlist)
  const [toolsOpen, setToolsOpen] = useState(false);
  const [toolTab, setToolTab] = useState('url');
  const [form, setForm] = useState(EMPTY_FORM);
  const [adding, setAdding] = useState(false);
  const [scrapeUrl, setScrapeUrl] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [scraping, setScraping] = useState(false);
  const [banner, setBanner] = useState(null);
  const [vinLookup, setVinLookup] = useState('');
  const [nhtsaRes, setNhtsaRes] = useState(null);
  const [checkingNhtsa, setCheckingNhtsa] = useState(false);
  const [checkingId, setCheckingId] = useState(null);
  const [error, setError] = useState('');
  const didAutoSearchRef = useRef(false);

  useEffect(() => {
    if (profile.location && !searchLocation) setSearchLocation(profile.location);
    if (profile.budget_max) setSearchBudget(profile.budget_max);
    if (profile.max_mileage) setSearchMileage(profile.max_mileage);
  }, [profile.location, profile.budget_max, profile.max_mileage]); // eslint-disable-line react-hooks/exhaustive-deps

  const runLiveFinder = useCallback(
    async (locOverride) => {
      if (!consideredModels.length) return;
      const locInput = String(locOverride ?? searchLocation).trim();
      if (!locInput) {
        setError('Enter your 5-digit ZIP code (e.g., 30306) to search nearby dealers.');
        return;
      }
      setSubView('search');
      setFinding(true);
      setError('');
      setBanner(null);
      setSelectedIds([]);
      setFilterModel('all');
      setFilterSource('all');
      try {
        const res = await api.findListings({
          models: consideredModels,
          budget_max: Number(searchBudget),
          max_mileage: Number(searchMileage),
          location: locInput,
          radius: Number(searchRadius),
          tax_rate: profile.tax_rate ?? 0.075,
        });
        setFinderResults(res);
        setFiltersOpen(false);
        if (res.resolved_location?.label) {
          setSearchLocation(res.resolved_location.label);
          onSaveProfile?.({
            location: res.resolved_location.label,
            budget_max: Number(searchBudget),
            max_mileage: Number(searchMileage),
            ...(res.state_rules?.code ? { tax_rate: res.state_rules.tax_rate } : {}),
          }).catch(() => {});
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setFinding(false);
      }
    },
    [consideredModels, searchLocation, searchBudget, searchMileage, searchRadius, profile.tax_rate, onSaveProfile]
  );

  // Automatically load live local cars on arrival when user already has models + ZIP saved!
  useEffect(() => {
    const loc = searchLocation || profile.location;
    if (consideredModels.length > 0 && loc && (!didAutoSearchRef.current || autoFindSignal > 0)) {
      didAutoSearchRef.current = true;
      runLiveFinder(loc);
    }
  }, [autoFindSignal, consideredModels.length, profile.location]); // eslint-disable-line react-hooks/exhaustive-deps

  const displayedListings = useMemo(() => {
    let list = finderResults?.listings || [];
    if (filterSource !== 'all') {
      list = list.filter((l) => l.source === filterSource);
    }
    if (filterModel !== 'all') {
      list = list.filter((l) => `${l.make} ${l.model}`.toLowerCase() === filterModel.toLowerCase());
    }
    const sorted = [...list];
    if (sortBy === 'price') sorted.sort((a, b) => (a.asking_price || 9e9) - (b.asking_price || 9e9));
    else if (sortBy === 'mileage') sorted.sort((a, b) => (a.mileage || 9e9) - (b.mileage || 9e9));
    else if (sortBy === 'distance')
      sorted.sort((a, b) => (a.distance_miles ?? 9999) - (b.distance_miles ?? 9999));
    else sorted.sort((a, b) => (b.deal_score || 0) - (a.deal_score || 0));
    return sorted;
  }, [finderResults, filterSource, filterModel, sortBy]);

  function toggleSelect(id) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function handleKickOffNegotiation(runArenaImmediately) {
    const chosen = (finderResults?.listings || []).filter((l) => selectedIds.includes(l.id));
    if (!chosen.length) return;
    setKickingOff(true);
    setError('');
    try {
      await onBulkAddAndNegotiate(chosen, runArenaImmediately);
      setSelectedIds([]);
      if (!runArenaImmediately) {
        setSubView('shortlist');
        setBanner({
          type: 'success',
          text: `Saved ${chosen.length} car${chosen.length === 1 ? '' : 's'} to your Shortlist.`,
        });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setKickingOff(false);
    }
  }

  async function handleConfirmClearAll() {
    setClearingAll(true);
    setError('');
    try {
      await onClearShortlist?.();
      setConfirmClearAll(false);
      setBanner({ type: 'success', text: 'Cleared all saved cars from your Shortlist.' });
    } catch (err) {
      setError(err.message);
    } finally {
      setClearingAll(false);
    }
  }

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

  async function handleScrapeUrl(e) {
    e.preventDefault();
    if (!scrapeUrl.trim()) return;
    setScraping(true);
    setError('');
    setBanner(null);
    try {
      const res = await api.scrapeListing({
        url: scrapeUrl.trim(),
        tax_rate: profile.tax_rate ?? 0.075,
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
        setBanner({
          type: 'success',
          text: `Extracted listing from ${res.source_site}. Confirm fields and save below.`,
        });
      }
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setScraping(false);
    }
  }

  async function handleParseText() {
    if (!pasteText.trim()) return;
    setScraping(true);
    setBanner(null);
    try {
      const res = await api.scrapeListing({
        raw_text: pasteText.trim(),
        tax_rate: profile.tax_rate ?? 0.075,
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
        setBanner({
          type: 'success',
          text: 'Extracted listing details. Confirm and save below.',
        });
      }
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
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
      setToolsOpen(false);
      setSubView('shortlist');
      setBanner({ type: 'success', text: 'Scored and added vehicle to your Shortlist.' });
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

  const resolvedLocLabel = finderResults?.resolved_location?.label || searchLocation;
  const sourceEntries = Object.entries(finderResults?.source_counts || {});

  return (
    <section style={{ paddingBottom: selectedIds.length > 0 ? 84 : 0 }}>
      {/* Clean Step 2 Header */}
      <div className="step-action-bar">
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="step-kicker">Step 2 of 3 · Real Local Inventory</div>
          <h1 className="page-title" style={{ marginBottom: 2 }}>
            Find &amp; Pick Cars to Negotiate
          </h1>
          <p className="page-subtitle">
            Live local franchise dealers, Carvana ($0 delivery), and local listings — searched
            directly inside the app at $0 API cost.
          </p>
        </div>

        <div className="subview-switcher" role="tablist" aria-label="Find and Shortlist mode">
          <button
            id="subview-search"
            type="button"
            role="tab"
            aria-selected={subView === 'search'}
            className={`seg-btn ${subView === 'search' ? 'active' : ''}`}
            onClick={() => setSubView('search')}
          >
            <Search size={14} /> Live Cars
            {finderResults?.total_live_hits > 0 ? ` (${finderResults.total_live_hits})` : ''}
          </button>
          <button
            id="subview-shortlist"
            type="button"
            role="tab"
            aria-selected={subView === 'shortlist'}
            className={`seg-btn ${subView === 'shortlist' ? 'active' : ''}`}
            onClick={() => setSubView('shortlist')}
          >
            <Bookmark size={14} /> Shortlist ({vehicles.length})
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

      {banner && (
        <div role="status" className={`alert-banner ${banner.type}`}>
          <span>{banner.text}</span>
        </div>
      )}

      {/* ==================== MODE 1: LIVE MULTI-SOURCE IN-APP SEARCH ==================== */}
      {subView === 'search' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Compact Collapsible Search Summary & Filters */}
          <div className="panel">
            <div className="panel-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className="panel-title">
                  <MapPin size={15} />
                  {resolvedLocLabel || 'Enter ZIP to Search'}
                </span>
                <span className="badge badge-neutral mono">≤ {fmtMoney(searchBudget)}</span>
                <span className="badge badge-neutral mono">≤ {searchRadius} mi</span>
              </div>

              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                {finderResults && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={finding}
                    onClick={() => runLiveFinder()}
                  >
                    <RefreshCw size={13} /> {finding ? 'Refreshing…' : 'Refresh'}
                  </button>
                )}
                <button
                  id="btn-toggle-search-filters"
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setFiltersOpen((v) => !v)}
                >
                  <SlidersHorizontal size={13} /> Filters{' '}
                  {filtersOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </button>
              </div>
            </div>

            {(filtersOpen || !finderResults) && (
              <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, alignItems: 'center' }}>
                  {consideredModels.map((m) => (
                    <span key={m.id} className="considered-chip">
                      <strong>
                        {m.make} {m.model}
                      </strong>
                      <button
                        type="button"
                        title="Trims, Safety & Reviews"
                        onClick={() => onOpenModelGuide?.(m.make, m.model, m.preferred_trim || '')}
                      >
                        <BookOpen size={12} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${m.make} ${m.model}`}
                        onClick={() => onRemoveConsideredModel(m.id)}
                      >
                        <X size={13} />
                      </button>
                    </span>
                  ))}
                  <form onSubmit={handleQuickAddConsidered} className="inline-add-form">
                    <input
                      id="finder-add-model"
                      className="input"
                      placeholder="+ Add model"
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
                  <div className="inline-note" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <span>Pick at least one model in Step 1 first.</span>
                    <button type="button" className="btn btn-primary btn-sm" onClick={onOpenConcierge}>
                      Go to 1. Models
                    </button>
                  </div>
                ) : (
                  <form
                    className="finder-search-bar"
                    onSubmit={(e) => {
                      e.preventDefault();
                      runLiveFinder();
                    }}
                  >
                    <div className="field">
                      <label htmlFor="find-loc">ZIP Code</label>
                      <input
                        id="find-loc"
                        className="input"
                        placeholder="e.g. 30306"
                        required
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
                      <label htmlFor="find-radius">Distance</label>
                      <select
                        id="find-radius"
                        className="select mono"
                        value={searchRadius}
                        onChange={(e) => setSearchRadius(Number(e.target.value))}
                      >
                        <option value={15}>Within 15 mi</option>
                        <option value={25}>Within 25 mi</option>
                        <option value={35}>Within 35 mi</option>
                        <option value={50}>Within 50 mi</option>
                        <option value={75}>Within 75 mi</option>
                      </select>
                    </div>
                    <button
                      id="btn-run-finder"
                      type="submit"
                      className="btn btn-primary finder-submit-btn"
                      disabled={finding}
                    >
                      <Search size={15} />
                      {finding ? 'Searching…' : 'Search Live Cars'}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>

          {finding && !finderResults && (
            <div className="panel panel-pad" style={{ textAlign: 'center', padding: 36 }}>
              <p style={{ margin: 0, color: 'var(--ink-secondary)', fontWeight: 600 }}>
                Searching TrueCar local dealers, Carvana ($0 delivery), and Craigslist near{' '}
                {searchLocation}…
              </p>
            </div>
          )}

          {/* Live Multi-Source Results Board */}
          {finderResults && (
            <>
              <div className="showroom-toolbar">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0, flex: 1 }}>
                  {/* Source Filter Pills */}
                  {sourceEntries.length > 0 && (
                    <div className="pill-toggle-row">
                      <button
                        type="button"
                        className={`pill-toggle ${filterSource === 'all' ? 'selected' : ''}`}
                        onClick={() => setFilterSource('all')}
                      >
                        All Sources ({finderResults.listings?.length || 0})
                      </button>
                      {sourceEntries.map(([src, cnt]) => (
                        <button
                          key={src}
                          type="button"
                          className={`pill-toggle ${filterSource === src ? 'selected' : ''}`}
                          onClick={() => setFilterSource(src)}
                        >
                          {src} ({cnt})
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Model Filter Pills */}
                  <div className="pill-toggle-row">
                    <button
                      type="button"
                      className={`pill-toggle ${filterModel === 'all' ? 'selected' : ''}`}
                      onClick={() => setFilterModel('all')}
                    >
                      All Models
                    </button>
                    {(finderResults.groups || []).map((g) => {
                      const key = `${g.make} ${g.model}`;
                      return (
                        <button
                          key={g.model_id}
                          type="button"
                          className={`pill-toggle ${filterModel === key ? 'selected' : ''}`}
                          onClick={() => setFilterModel(key)}
                        >
                          {key} ({g.count})
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  {displayedListings.length > 0 && (
                    <button
                      id="btn-auto-pick-top5"
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={kickingOff}
                      onClick={async () => {
                        const negotiable = displayedListings.filter(
                          (l) => !l.is_no_haggle && !/carvana|carmax/i.test(l.dealer_name || l.source || '')
                        );
                        const strongRep = negotiable.filter(
                          (l) => (l.dealer_reputation?.reputation_score ?? 70) >= 65
                        );
                        const pool = strongRep.length > 0 ? strongRep : negotiable.length > 0 ? negotiable : displayedListings;
                        const top5 = [...pool]
                          .sort(
                            (a, b) =>
                              (b.deal_score || 0) - (a.deal_score || 0) ||
                              (b.dealer_reputation?.reputation_score || 0) - (a.dealer_reputation?.reputation_score || 0)
                          )
                          .slice(0, 5);
                        if (!top5.length) return;
                        setKickingOff(true);
                        setError('');
                        try {
                          await onBulkAddAndNegotiate(top5, true);
                          setSelectedIds([]);
                        } catch (err) {
                          setError(err.message);
                        } finally {
                          setKickingOff(false);
                        }
                      }}
                    >
                      <Zap size={14} />
                      {kickingOff
                        ? 'Finding Emails & Drafting…'
                        : `Auto-Pick Top ${Math.min(5, displayedListings.length)} & Negotiate`}
                    </button>
                  )}

                  <select
                    id="finder-sort"
                    className="select responsive-select"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                  >
                    <option value="score">Sort: Best Deal + Reputation</option>
                    <option value="distance">Sort: Closest Distance</option>
                    <option value="price">Sort: Lowest Price</option>
                    <option value="mileage">Sort: Lowest Mileage</option>
                  </select>
                </div>
              </div>

              {displayedListings.length === 0 ? (
                <div className="panel panel-pad" style={{ textAlign: 'center', padding: 28 }}>
                  No live listings matched those exact filters within {searchRadius} miles of{' '}
                  <strong>{resolvedLocLabel}</strong>. Tap <strong>Filters</strong> above to raise
                  Max Price or widen distance to 50 mi.
                </div>
              ) : (
                <div className="showroom-grid">
                  {displayedListings.map((car) => {
                    const isSelected = selectedIds.includes(car.id);
                    const guide = getModelGuide(car.make, car.model);
                    const safetyLabel =
                      car.safety_award || (guide.found ? guide.safety_awards?.iihs : '');
                    const rep = car.dealer_reputation;
                    const repBadgeClass =
                      rep?.tier === 'strong'
                        ? 'badge-green'
                        : rep?.tier === 'poor'
                        ? 'badge-red'
                        : rep?.tier === 'mixed'
                        ? 'badge-amber'
                        : 'badge-neutral';
                    return (
                      <article
                        key={car.id}
                        className={`showroom-card ${isSelected ? 'selected' : ''}`}
                        onClick={() => toggleSelect(car.id)}
                      >
                        <div className="showroom-photo-wrap">
                          {car.image_url ? (
                            <img
                              src={car.image_url}
                              alt={car.title}
                              className="showroom-photo"
                              loading="lazy"
                            />
                          ) : (
                            <div className="showroom-photo-fallback">
                              <Car size={32} />
                            </div>
                          )}
                          <span className="photo-pill left">
                            {car.source === 'Carvana'
                              ? 'Carvana · $0 Ship'
                              : car.is_private_party || car.seller_type === 'private'
                              ? `Private Party${car.distance_miles !== null ? ` · ${car.distance_miles} mi` : ''}`
                              : `${car.source === 'TrueCar Dealers' ? 'Dealer' : 'Local'}${
                                  car.distance_miles !== null ? ` · ${car.distance_miles} mi` : ''
                                }`}
                          </span>
                          <span className={`photo-pill right ${scoreBadgeClass(car.deal_score)}`}>
                            Score {car.deal_score}
                          </span>
                        </div>

                        <div className="showroom-body">
                          <div>
                            <h3 className="showroom-title">
                              {car.year} {car.make} {car.model} {car.trim}
                            </h3>
                            <div className="showroom-sub">
                              <MapPin size={12} style={{ verticalAlign: 'middle', marginRight: 3 }} />
                              <strong>{car.dealer_name}</strong> · {car.location}
                              {rep?.google_reviews_url && (
                                <>
                                  {' · '}
                                  <a
                                    href={rep.google_reviews_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    style={{ color: 'var(--accent)', fontWeight: 600 }}
                                  >
                                    Reviews ↗
                                  </a>
                                </>
                              )}
                            </div>
                          </div>

                          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                            <span className={`badge ${scoreBadgeClass(car.deal_score)}`}>
                              {car.verdict}
                            </span>
                            {rep?.badge && (
                              <span className={`badge ${repBadgeClass}`} title={rep.note || ''}>
                                {rep.badge}
                              </span>
                            )}
                            {(car.is_no_haggle || /carvana|carmax/i.test(car.dealer_name || car.source || '')) && (
                              <span className="badge badge-neutral">No-Haggle · 7-Day Return</span>
                            )}
                            {car.owners === 1 && car.accidents === 0 && (
                              <span className="badge badge-green">1-Owner · 0 Accidents</span>
                            )}
                            {car.accidents > 0 && (
                              <span className="badge badge-red">{car.accidents} Accident(s)</span>
                            )}
                          </div>

                          {safetyLabel && (
                            <div className="safety-mini-line">
                              <ShieldCheck size={12} style={{ flexShrink: 0 }} />
                              <span>{safetyLabel}</span>
                            </div>
                          )}

                          <div className="metric-strip">
                            <div className="metric-cell">
                              <span>Asking</span>
                              <strong>{fmtMoney(car.asking_price)}</strong>
                            </div>
                            <div className="metric-cell">
                              <span>Mileage</span>
                              <strong>
                                {car.mileage ? `${Number(car.mileage).toLocaleString()} mi` : 'N/A'}
                              </strong>
                            </div>
                            <div className="metric-cell">
                              <span>
                                {car.is_no_haggle || /carvana|carmax/i.test(car.dealer_name || car.source || '')
                                  ? 'Fixed OTD'
                                  : 'Est. OTD'}
                              </span>
                              <strong>{fmtMoney(car.estimated_otd)}</strong>
                            </div>
                          </div>

                          <div className="showroom-actions" onClick={(e) => e.stopPropagation()}>
                            <button
                              id={`btn-select-car-${car.id}`}
                              type="button"
                              className={`btn btn-sm ${isSelected ? 'btn-primary' : 'btn-secondary'}`}
                              style={{ flex: 1 }}
                              onClick={() => toggleSelect(car.id)}
                            >
                              {isSelected ? (
                                <>
                                  <Check size={14} /> Selected
                                </>
                              ) : (
                                <>
                                  <Plus size={14} /> Select to Negotiate
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              title="Trim levels, safety awards & expert reviews"
                              onClick={() => onOpenModelGuide?.(car.make, car.model, car.trim || '')}
                            >
                              <BookOpen size={13} /> Trims
                            </button>
                            {car.url && (
                              <a
                                href={car.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn btn-ghost btn-sm"
                                title="View original dealer listing"
                              >
                                <ExternalLink size={14} />
                              </a>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ==================== MODE 2: SAVED SHORTLIST ==================== */}
      {subView === 'shortlist' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="shortlist-action-bar">
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                id="btn-toggle-manual-tools"
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setToolsOpen((v) => !v)}
              >
                <Plus size={14} /> {toolsOpen ? 'Hide Import' : 'Import URL / VIN'}
              </button>
              <button
                id="btn-go-negotiate-all"
                type="button"
                className="btn btn-primary btn-sm"
                disabled={vehicles.length === 0}
                onClick={onOpenNegotiation}
              >
                <Zap size={14} /> Negotiate Shortlist ({vehicles.length})
              </button>
            </div>

            {vehicles.length > 0 && (
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                {confirmClearAll ? (
                  <>
                    <span style={{ fontSize: 12.5, color: 'var(--danger)', fontWeight: 600 }}>
                      Clear all {vehicles.length} cars?
                    </span>
                    <button
                      id="btn-confirm-clear-shortlist"
                      type="button"
                      className="btn btn-sm"
                      style={{ background: 'var(--danger)', color: '#fff' }}
                      disabled={clearingAll}
                      onClick={handleConfirmClearAll}
                    >
                      {clearingAll ? 'Clearing…' : 'Yes, Clear'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setConfirmClearAll(false)}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    id="btn-clear-shortlist"
                    type="button"
                    className="btn btn-danger-ghost btn-sm"
                    onClick={() => setConfirmClearAll(true)}
                  >
                    <Trash2 size={14} /> Clear Shortlist
                  </button>
                )}
              </div>
            )}
          </div>

          {toolsOpen && (
            <div className="panel">
              <div className="panel-header">
                <div className="segmented-tabs">
                  <button
                    id="subtab-url"
                    type="button"
                    className={`seg-btn ${toolTab === 'url' ? 'active' : ''}`}
                    onClick={() => setToolTab('url')}
                  >
                    <Globe size={14} /> Import URL / Text
                  </button>
                  <button
                    id="subtab-manual"
                    type="button"
                    className={`seg-btn ${toolTab === 'manual' ? 'active' : ''}`}
                    onClick={() => setToolTab('manual')}
                  >
                    <Plus size={14} /> Manual
                  </button>
                  <button
                    id="subtab-vin"
                    type="button"
                    className={`seg-btn ${toolTab === 'vin' ? 'active' : ''}`}
                    onClick={() => setToolTab('vin')}
                  >
                    <ShieldCheck size={14} /> VIN Check
                  </button>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setToolsOpen(false)}
                >
                  <X size={15} />
                </button>
              </div>

              <div className="panel-pad">
                {toolTab === 'url' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <form onSubmit={handleScrapeUrl} className="responsive-row-form">
                      <input
                        id="scrape-url-input"
                        className="input"
                        type="url"
                        placeholder="Paste any listing URL..."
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
                        Or paste copied listing text
                      </summary>
                      <div className="responsive-row-form" style={{ marginTop: 10 }}>
                        <textarea
                          id="paste-listing-text"
                          className="textarea"
                          placeholder="Paste copied listing text..."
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
                          Extract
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
                          value={form.dealer_email}
                          onChange={(e) => setForm({ ...form, dealer_email: e.target.value })}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="f-dealer-phone">Dealer Phone</label>
                        <input
                          id="f-dealer-phone"
                          className="input mono"
                          value={form.dealer_phone}
                          onChange={(e) => setForm({ ...form, dealer_phone: e.target.value })}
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
                        <label htmlFor="f-addons">Add-Ons ($)</label>
                        <input
                          id="f-addons"
                          type="number"
                          className="input mono"
                          value={form.addons_fee}
                          onChange={(e) => setForm({ ...form, addons_fee: e.target.value })}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="f-title">Title</label>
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
                    </div>

                    <button id="btn-add-listing" type="submit" className="btn btn-primary" disabled={adding}>
                      <Plus size={15} /> {adding ? 'Scoring & Saving…' : 'Score & Save'}
                    </button>
                  </form>
                )}

                {toolTab === 'vin' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <form onSubmit={handleVinCheck} className="responsive-row-form">
                      <input
                        id="vin-lookup-input"
                        className="input mono"
                        placeholder="Enter 17-char VIN"
                        value={vinLookup}
                        onChange={(e) => setVinLookup(e.target.value.toUpperCase())}
                      />
                      <button
                        id="btn-vin-lookup"
                        type="submit"
                        className="btn btn-primary"
                        disabled={checkingNhtsa}
                      >
                        <Search size={15} /> {checkingNhtsa ? 'Checking…' : 'Decode VIN'}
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
                              {nhtsaRes.decoded_vin.fuel_type || 'Gas'}
                            </div>
                          </div>
                        ) : (
                          <div className="flag-item high">
                            <ShieldAlert size={15} />{' '}
                            {nhtsaRes.decoded_vin?.error || 'VIN lookup failed'}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {vehicles.length === 0 ? (
            <div className="panel panel-pad" style={{ textAlign: 'center', padding: 32 }}>
              <h2 className="panel-title" style={{ justifyContent: 'center', marginBottom: 8 }}>
                No Shortlisted Cars Yet
              </h2>
              <p style={{ color: 'var(--ink-secondary)', margin: '0 auto 16px', maxWidth: 440 }}>
                Select 2–3 cars in <strong>Live Cars</strong> to compare them side by side and
                launch multi-dealer negotiations.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setSubView('search')}
              >
                <Search size={15} /> Browse Live Cars
              </button>
            </div>
          ) : (
            <>
              <div className="vehicle-grid">
                {vehicles.map((v) => {
                  const recalls = v.nhtsa_data?.recalls?.count;
                  const complaints = v.nhtsa_data?.complaints?.count;
                  const guide = getModelGuide(v.make, v.model);
                  return (
                    <article key={v.id} className="panel vehicle-card">
                      <div className="vehicle-head">
                        <div style={{ minWidth: 0 }}>
                          <h3 className="vehicle-name">
                            {v.year} {v.make} {v.model} {v.trim}
                          </h3>
                          <div className="vehicle-meta">
                            {v.dealer_name}
                            {v.location ? ` · ${v.location}` : ''} ·{' '}
                            {Number(v.mileage).toLocaleString()} mi
                          </div>
                        </div>
                        <div className={`score-pill ${scoreBadgeClass(v.deal_score)}`}>
                          {v.deal_score}
                        </div>
                      </div>

                      {guide.found && guide.safety_awards?.iihs && (
                        <div className="safety-mini-line">
                          <ShieldCheck size={12} style={{ flexShrink: 0 }} />
                          <span>{guide.safety_awards.iihs}</span>
                        </div>
                      )}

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
                          {v.red_flags.slice(0, 2).map((flag, i) => (
                            <div key={i} className={`flag-item ${flag.severity}`}>
                              <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 2 }} />
                              <div>
                                <strong>{flag.title}:</strong> {flag.detail}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="vehicle-card-footer">
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => onOpenModelGuide?.(v.make, v.model, v.trim || '')}
                          >
                            <BookOpen size={13} /> Trims &amp; Reviews
                          </button>
                          <button
                            id={`btn-nhtsa-${v.id}`}
                            type="button"
                            className="btn btn-ghost btn-sm"
                            disabled={checkingId === v.id}
                            onClick={() => handleRefreshVehicleNhtsa(v)}
                          >
                            <RefreshCw size={13} />
                            {checkingId === v.id ? 'Checking…' : 'Recalls'}
                          </button>
                          {v.listing_url && (
                            <a
                              href={v.listing_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-ghost btn-sm"
                            >
                              Ad <ExternalLink size={12} />
                            </a>
                          )}
                        </div>
                        <button
                          id={`btn-del-${v.id}`}
                          type="button"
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

              {comparison && comparison.count >= 2 && (
                <div className="panel">
                  <div className="panel-header">
                    <h2 className="panel-title">
                      <Award size={16} /> Side-by-Side Comparison ({comparison.count} Cars)
                    </h2>
                    <span className="badge badge-green">
                      Best Value: {comparison.best_overall?.label}
                    </span>
                  </div>
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Vehicle</th>
                          <th>Asking</th>
                          <th>Est. OTD</th>
                          <th>Target OTD</th>
                          <th>5-Yr TCO</th>
                          <th>Score</th>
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
                                {row.dealer_name} · {row.mileage.toLocaleString()} mi
                              </div>
                            </td>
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
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Sticky Bottom Selection Action Dock (Zero scrolling needed to launch negotiation!) */}
      {subView === 'search' && selectedIds.length > 0 && (
        <div className="sticky-selection-dock">
          <div className="sticky-selection-inner">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <strong>
                {selectedIds.length} car{selectedIds.length === 1 ? '' : 's'} selected
              </strong>
              <button
                type="button"
                className="btn btn-sm"
                style={{ background: 'rgba(255,255,255,0.16)', color: '#fff' }}
                disabled={kickingOff}
                onClick={() => setSelectedIds([])}
              >
                Clear
              </button>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                id="btn-add-selected-shortlist"
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={kickingOff}
                onClick={() => handleKickOffNegotiation(false)}
              >
                Save Only
              </button>
              <button
                id="btn-shortlist-and-negotiate"
                type="button"
                className="btn btn-sm"
                style={{ background: '#ffffff', color: 'var(--accent)', fontWeight: 700 }}
                disabled={kickingOff}
                onClick={() => handleKickOffNegotiation(true)}
              >
                <Zap size={14} />
                {kickingOff ? 'Launching…' : `Negotiate (${selectedIds.length})`}
                {!kickingOff && <ArrowRight size={14} />}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
