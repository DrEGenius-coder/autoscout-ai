/** Live U.S. DOT NHTSA vPIC VIN Decoder, Safety Recalls, and Consumer Complaints API integration. */

const TIMEOUT_MS = 10_000;

function cleanField(val) {
  if (val === null || val === undefined) return '';
  const s = String(val).trim();
  return ['not applicable', 'null', 'none', '0'].includes(s.toLowerCase()) ? '' : s;
}

async function fetchJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function decodeVin(vin) {
  const cleaned = String(vin || '').trim().toUpperCase().replace(/\s+/g, '');
  if (cleaned.length !== 17 || /[IOQ]/.test(cleaned)) {
    return {
      vin: cleaned,
      ok: false,
      source: 'validation',
      error: 'A valid VIN must be 17 alphanumeric characters and cannot contain I, O, or Q.',
    };
  }
  try {
    const data = await fetchJson(
      `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValuesExtended/${encodeURIComponent(cleaned)}?format=json`
    );
    const row = (data.Results || [])[0];
    if (!row) return { vin: cleaned, ok: false, source: 'nhtsa_vpic', error: 'No VIN record returned.' };
    const errorCode = String(row.ErrorCode || '0').split(',')[0].trim();
    const yearRaw = cleanField(row.ModelYear);
    const year = /^\d{4}$/.test(yearRaw) ? Number(yearRaw) : null;
    const rawMake = cleanField(row.Make);
    const make = rawMake
      ? rawMake
          .toLowerCase()
          .replace(/\b\w/g, (c) => c.toUpperCase())
      : '';
    return {
      vin: cleaned,
      ok: true,
      source: 'nhtsa_vpic_live',
      year,
      make,
      model: cleanField(row.Model),
      trim: cleanField(row.Trim) || cleanField(row.Series),
      body_class: cleanField(row.BodyClass),
      drive_type: cleanField(row.DriveType),
      fuel_type: cleanField(row.FuelTypePrimary),
      secondary_fuel: cleanField(row.FuelTypeSecondary),
      electrification: cleanField(row.ElectrificationLevel),
      engine_cylinders: cleanField(row.EngineCylinders),
      displacement_l: cleanField(row.DisplacementL),
      horsepower: cleanField(row.EngineHP),
      transmission: cleanField(row.TransmissionStyle),
      plant_country: cleanField(row.PlantCountry),
      warning: errorCode !== '0' ? cleanField(row.ErrorText) : '',
    };
  } catch (err) {
    return {
      vin: cleaned,
      ok: false,
      source: 'nhtsa_vpic_error',
      error: `Unable to reach NHTSA vPIC API: ${err.message}`,
    };
  }
}

export async function checkRecalls(make, model, year) {
  const label = `${year} ${make} ${model}`;
  try {
    const qs = new URLSearchParams({
      make: String(make).trim(),
      model: String(model).trim(),
      modelYear: String(Number(year)),
    });
    const data = await fetchJson(`https://api.nhtsa.gov/recalls/recallsByVehicle?${qs}`);
    const raw = data.results || [];
    return {
      ok: true,
      source: 'nhtsa_recalls_live',
      vehicle: label,
      count: raw.length,
      recalls: raw.slice(0, 12).map((item) => ({
        campaign_number: item.NHTSACampaignNumber || '',
        component: item.Component || '',
        summary: item.Summary || '',
        consequence: item.Consequence || '',
        remedy: item.Remedy || '',
        report_date: item.ReportReceivedDate || '',
        park_it: Boolean(item.parkIt),
        park_outside: Boolean(item.parkOutSide),
      })),
    };
  } catch (err) {
    return {
      ok: false,
      source: 'nhtsa_recalls_error',
      vehicle: label,
      count: 0,
      recalls: [],
      error: `Unable to fetch NHTSA recalls: ${err.message}`,
    };
  }
}

export async function checkComplaints(make, model, year) {
  const label = `${year} ${make} ${model}`;
  try {
    const qs = new URLSearchParams({
      make: String(make).trim(),
      model: String(model).trim(),
      modelYear: String(Number(year)),
    });
    const data = await fetchJson(`https://api.nhtsa.gov/complaints/complaintsByVehicle?${qs}`);
    const raw = data.results || [];
    const counts = new Map();
    let crashCount = 0;
    let fireCount = 0;
    const samples = [];

    for (const item of raw) {
      const comps = String(item.components || '');
      for (const part of comps.split(',')) {
        const p = part.trim();
        if (p) counts.set(p, (counts.get(p) || 0) + 1);
      }
      if (item.crash) crashCount++;
      if (item.fire) fireCount++;
      if (samples.length < 5 && item.summary) {
        samples.push({
          date: item.dateComplaintFiled || '',
          component: comps,
          summary: String(item.summary).slice(0, 320),
        });
      }
    }

    const topComponents = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([component, count]) => ({ component, count }));

    let risk_level = 'low';
    if (raw.length >= 150 || fireCount >= 3) risk_level = 'high';
    else if (raw.length >= 45 || crashCount >= 5) risk_level = 'moderate';

    return {
      ok: true,
      source: 'nhtsa_complaints_live',
      vehicle: label,
      count: raw.length,
      crash_reports: crashCount,
      fire_reports: fireCount,
      risk_level,
      top_components: topComponents,
      sample_complaints: samples,
    };
  } catch (err) {
    return {
      ok: false,
      source: 'nhtsa_complaints_error',
      vehicle: label,
      count: 0,
      risk_level: 'unknown',
      top_components: [],
      sample_complaints: [],
      error: `Unable to fetch NHTSA complaints: ${err.message}`,
    };
  }
}

export async function fullVehicleSafetyCheck({ vin = '', make = '', model = '', year = null } = {}) {
  let decoded_vin = null;
  let mk = make;
  let md = model;
  let yr = year;

  if (vin && String(vin).trim()) {
    decoded_vin = await decodeVin(vin);
    if (decoded_vin.ok) {
      mk = mk || decoded_vin.make || '';
      md = md || decoded_vin.model || '';
      yr = yr || decoded_vin.year;
    }
  }

  let recalls = null;
  let complaints = null;
  if (mk && md && yr) {
    [recalls, complaints] = await Promise.all([
      checkRecalls(mk, md, Number(yr)),
      checkComplaints(mk, md, Number(yr)),
    ]);
  }
  return { decoded_vin, recalls, complaints };
}
