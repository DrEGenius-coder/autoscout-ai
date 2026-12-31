/** Firestore Enterprise real-time repository with owner-scoped queries and structured error handling. */

import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';

export const DEFAULT_PROFILE = {
  budget_max: 28000,
  max_mileage: 65000,
  body_styles: ['compact_suv', 'sedan'],
  fuel_types: ['hybrid', 'gas'],
  priorities: ['reliability', 'low_tco', 'safety'],
  annual_miles: 12000,
  down_payment: 5000,
  tax_rate: 0.075,
  location: '',
};

export function subscribeUserWorkspace(uid, callbacks) {
  const unsubs = [];

  // 1. Buyer Profile
  unsubs.push(
    onSnapshot(
      doc(db, 'profiles', uid),
      (snap) => {
        callbacks.onProfile(snap.exists() ? snap.data() : { ...DEFAULT_PROFILE, ownerId: uid });
      },
      (err) => handleFirestoreError(err, OperationType.GET, `profiles/${uid}`)
    )
  );

  // 2. Models in Consideration
  unsubs.push(
    onSnapshot(
      query(collection(db, 'consideredModels'), where('ownerId', '==', uid)),
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
        callbacks.onConsideredModels(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'consideredModels')
    )
  );

  // 3. Shortlisted Vehicles
  unsubs.push(
    onSnapshot(
      query(collection(db, 'vehicles'), where('ownerId', '==', uid)),
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => Number(b.deal_score || 0) - Number(a.deal_score || 0));
        callbacks.onVehicles(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'vehicles')
    )
  );

  // 4. Negotiations
  unsubs.push(
    onSnapshot(
      query(collection(db, 'negotiations'), where('ownerId', '==', uid)),
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
        callbacks.onNegotiations(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'negotiations')
    )
  );

  // 5. Inspections
  unsubs.push(
    onSnapshot(
      query(collection(db, 'inspections'), where('ownerId', '==', uid)),
      (snap) => {
        const map = {};
        snap.docs.forEach((d) => {
          const data = d.data();
          map[data.vehicle_id] = { id: d.id, ...data };
        });
        callbacks.onInspections(map);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'inspections')
    )
  );

  // 6. Concierge Chat Messages
  unsubs.push(
    onSnapshot(
      query(collection(db, 'chatMessages'), where('ownerId', '==', uid)),
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
        callbacks.onChatMessages(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'chatMessages')
    )
  );

  return () => {
    unsubs.forEach((fn) => fn());
  };
}

export async function saveProfileDoc(uid, profile) {
  const path = `profiles/${uid}`;
  try {
    const payload = {
      ownerId: uid,
      budget_max: Number(profile.budget_max || 28000),
      max_mileage: Number(profile.max_mileage || 60000),
      body_styles: Array.isArray(profile.body_styles) ? profile.body_styles : ['compact_suv', 'sedan'],
      fuel_types: Array.isArray(profile.fuel_types) ? profile.fuel_types : ['hybrid', 'gas'],
      priorities: Array.isArray(profile.priorities) ? profile.priorities : ['reliability', 'low_tco'],
      annual_miles: Number(profile.annual_miles || 12000),
      down_payment: Number(profile.down_payment || 5000),
      tax_rate: Number(profile.tax_rate ?? 0.0825),
      location: String(profile.location || '').slice(0, 120),
      updatedAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'profiles', uid), payload);
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveConsideredModelDoc(uid, modelObj) {
  const id = modelObj.id || `mod_${crypto.randomUUID().slice(0, 10)}`;
  const path = `consideredModels/${id}`;
  try {
    const payload = {
      ownerId: uid,
      make: String(modelObj.make || '').trim().slice(0, 60),
      model: String(modelObj.model || '').trim().slice(0, 80),
      preferred_trim: String(modelObj.preferred_trim || '').trim().slice(0, 80),
      recommended_years: String(modelObj.recommended_years || '2020-2024').slice(0, 40),
      target_price_max: Math.round(Number(modelObj.target_price_max || 28000)),
      estimated_used_price: Math.round(Number(modelObj.estimated_used_price || 0)),
      body_style: String(modelObj.body_style || 'any').slice(0, 40),
      reliability_score: Math.round(Number(modelObj.reliability_score || 0)),
      mpg_combined: Math.round(Number(modelObj.mpg_combined || 0)),
      expert_note: String(modelObj.expert_note || '').slice(0, 600),
      avoid_years: Array.isArray(modelObj.avoid_years) ? modelObj.avoid_years.slice(0, 10) : [],
      createdAt: modelObj.createdAt || new Date().toISOString(),
    };
    await setDoc(doc(db, 'consideredModels', id), payload);
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteConsideredModelDoc(id) {
  const path = `consideredModels/${id}`;
  try {
    await deleteDoc(doc(db, 'consideredModels', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveVehicleDoc(uid, vehicle) {
  const id = vehicle.id || `veh_${crypto.randomUUID().slice(0, 10)}`;
  const path = `vehicles/${id}`;
  const now = new Date().toISOString();
  try {
    const payload = {
      ownerId: uid,
      vin: String(vehicle.vin || '').toUpperCase().slice(0, 32),
      year: Math.round(Number(vehicle.year)),
      make: String(vehicle.make || '').slice(0, 60),
      model: String(vehicle.model || '').slice(0, 80),
      trim: String(vehicle.trim || '').slice(0, 80),
      asking_price: Number(vehicle.asking_price || 0),
      mileage: Number(vehicle.mileage || 0),
      title_status: String(vehicle.title_status || 'clean').slice(0, 32),
      accidents: Math.round(Number(vehicle.accidents || 0)),
      owners: Math.round(Number(vehicle.owners || 1)),
      seller_type: String(vehicle.seller_type || 'dealer').slice(0, 24),
      dealer_name: String(vehicle.dealer_name || 'Local Dealer').slice(0, 120),
      dealer_email: String(vehicle.dealer_email || '').slice(0, 160),
      dealer_phone: String(vehicle.dealer_phone || '').slice(0, 40),
      location: String(vehicle.location || '').slice(0, 120),
      days_on_lot: Math.round(Number(vehicle.days_on_lot || 21)),
      doc_fee: Number(vehicle.doc_fee || 499),
      addons_fee: Number(vehicle.addons_fee || 0),
      listing_url: String(vehicle.listing_url || '').slice(0, 500),
      listing_text: String(vehicle.listing_text || '').slice(0, 4000),
      fair_value_low: Number(vehicle.fair_value_low || 0),
      fair_value_high: Number(vehicle.fair_value_high || 0),
      estimated_otd: Number(vehicle.estimated_otd || 0),
      deal_score: Number(vehicle.deal_score || 0),
      verdict: String(vehicle.verdict || '').slice(0, 120),
      red_flags: Array.isArray(vehicle.red_flags) ? vehicle.red_flags : [],
      nhtsa_data: vehicle.nhtsa_data || {},
      createdAt: vehicle.createdAt || now,
      updatedAt: now,
    };
    await setDoc(doc(db, 'vehicles', id), payload);
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteVehicleDoc(id, uid = '') {
  const path = `vehicles/${id}`;
  try {
    if (uid) {
      const [negSnap, inspSnap] = await Promise.all([
        getDocs(query(collection(db, 'negotiations'), where('ownerId', '==', uid), where('vehicle_id', '==', id))),
        getDocs(query(collection(db, 'inspections'), where('ownerId', '==', uid), where('vehicle_id', '==', id))),
      ]);
      const batch = writeBatch(db);
      batch.delete(doc(db, 'vehicles', id));
      negSnap.docs.forEach((d) => batch.delete(d.ref));
      inspSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    } else {
      await deleteDoc(doc(db, 'vehicles', id));
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deleteNegotiationDoc(id) {
  const path = `negotiations/${id}`;
  try {
    await deleteDoc(doc(db, 'negotiations', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function clearAllVehiclesDocs(uid) {
  try {
    const [vehSnap, negSnap, inspSnap] = await Promise.all([
      getDocs(query(collection(db, 'vehicles'), where('ownerId', '==', uid))),
      getDocs(query(collection(db, 'negotiations'), where('ownerId', '==', uid))),
      getDocs(query(collection(db, 'inspections'), where('ownerId', '==', uid))),
    ]);
    const batch = writeBatch(db);
    vehSnap.docs.forEach((d) => batch.delete(d.ref));
    negSnap.docs.forEach((d) => batch.delete(d.ref));
    inspSnap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'vehicles');
  }
}

export async function saveNegotiationDoc(uid, negotiation) {
  const id = negotiation.id || `neg_${crypto.randomUUID().slice(0, 10)}`;
  const path = `negotiations/${id}`;
  const now = new Date().toISOString();
  try {
    const payload = {
      ownerId: uid,
      vehicle_id: String(negotiation.vehicle_id).slice(0, 128),
      vehicle_label: String(negotiation.vehicle_label || '').slice(0, 160),
      dealer_name: String(negotiation.dealer_name || 'Sales Team').slice(0, 120),
      dealer_email: String(negotiation.dealer_email || '').slice(0, 160),
      dealer_phone: String(negotiation.dealer_phone || '').slice(0, 40),
      status: String(negotiation.status || 'active').slice(0, 32),
      mode: String(negotiation.mode || 'copilot').slice(0, 32),
      initial_otd: Number(negotiation.initial_otd || 0),
      current_dealer_otd: Number(negotiation.current_dealer_otd || 0),
      target_otd: Number(negotiation.target_otd || 0),
      walk_away_otd: Number(negotiation.walk_away_otd || 0),
      dealer_reserve_otd: Number(negotiation.dealer_reserve_otd || 0),
      rounds_completed: Math.round(Number(negotiation.rounds_completed || 0)),
      savings_achieved: Number(negotiation.savings_achieved || 0),
      strategy_summary: String(negotiation.strategy_summary || '').slice(0, 500),
      leverage_points: Array.isArray(negotiation.leverage_points) ? negotiation.leverage_points : [],
      messages: Array.isArray(negotiation.messages) ? negotiation.messages : [],
      outreach_log: Array.isArray(negotiation.outreach_log) ? negotiation.outreach_log : [],
      updatedAt: now,
    };
    await setDoc(doc(db, 'negotiations', id), payload);
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/** Race-safe partial update for existing negotiations (never clobbers concurrent status or messages). */
export async function patchNegotiationDoc(id, updates = {}) {
  const path = `negotiations/${id}`;
  const now = new Date().toISOString();
  try {
    const clean = { updatedAt: now };
    if (updates.dealer_email !== undefined) clean.dealer_email = String(updates.dealer_email || '').slice(0, 160);
    if (updates.dealer_phone !== undefined) clean.dealer_phone = String(updates.dealer_phone || '').slice(0, 40);
    if (updates.status !== undefined) clean.status = String(updates.status).slice(0, 32);
    if (updates.outreach_log !== undefined && Array.isArray(updates.outreach_log)) {
      clean.outreach_log = updates.outreach_log.slice(-60);
    }
    if (updates.messages !== undefined && Array.isArray(updates.messages)) {
      clean.messages = updates.messages.slice(-60);
    }
    await updateDoc(doc(db, 'negotiations', id), clean);
    return { id, ...clean };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveInspectionDoc(uid, inspection) {
  const id = inspection.id || `insp_${crypto.randomUUID().slice(0, 10)}`;
  const path = `inspections/${id}`;
  try {
    const payload = {
      ownerId: uid,
      vehicle_id: String(inspection.vehicle_id).slice(0, 128),
      vehicle_label: String(inspection.vehicle_label || '').slice(0, 160),
      checklist: Array.isArray(inspection.checklist) ? inspection.checklist : [],
      notes: String(inspection.notes || '').slice(0, 3000),
      estimated_repair_credit: Number(inspection.estimated_repair_credit || 0),
      updatedAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'inspections', id), payload);
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function addChatMessageDoc(uid, { role, content, tool_calls = [], suggested_models = [] }) {
  const id = `msg_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
  const path = `chatMessages/${id}`;
  try {
    const payload = {
      ownerId: uid,
      role: role === 'user' ? 'user' : 'assistant',
      content: String(content || '').slice(0, 12000),
      tool_calls: Array.isArray(tool_calls) ? tool_calls.slice(0, 20) : [],
      suggested_models: Array.isArray(suggested_models) ? suggested_models.slice(0, 12) : [],
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'chatMessages', id), payload);
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function clearChatMessagesDocs(uid) {
  try {
    const snap = await getDocs(query(collection(db, 'chatMessages'), where('ownerId', '==', uid)));
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'chatMessages');
  }
}
