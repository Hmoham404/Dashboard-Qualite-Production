import { monthDates, readAllRows } from './monthly.js';

export const lotStorageKey = 'quality_lot_inspections_v1';
export const lotSource = { table: 'lot_inspections', storageKey: lotStorageKey };
export const lotDefectSource = { table: 'lot_defects', storageKey: 'quality_lot_defects_v1' };
export const ipqcSource = { table: 'ipqc_inspections', storageKey: 'quality_ipqc_inspections_v1' };
export const qocSource = { table: 'qoc_inspections', storageKey: 'quality_qoc_inspections_v1' };
export const lotActions = ['Tri', 'Rebut', 'Dérogation'];
const lotDepartments = ['Injection', 'Metallisation', 'Assemblage', 'Serigraphie', 'Soudure'];

export function validateLotInspection(row) {
  const errors = [];
  if (!lotDepartments.includes(row.department)) errors.push('Departement');
  if (!row.work_order?.trim()) errors.push('OF / Bon');
  if (!row.product_reference?.trim()) errors.push('Reference produit');
  if (!row.client_name?.trim()) errors.push('Client');
  const date = String(row.inspection_date || '');
  if (!/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(date) || !monthDates(date.slice(0, 7)).includes(date)) errors.push('Date');
  if (!row.lot_number?.trim()) errors.push('Numéro de lot');
  const quantity = Number(row.lot_qty);
  const sample = Number(row.sample_qty);
  if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 2147483647) errors.push('La quantité du lot doit être un entier supérieur à zéro.');
  if (!Number.isInteger(sample) || sample <= 0 || sample > quantity) errors.push('L’échantillonnage doit être compris entre 1 et la quantité du lot.');
  if (!['OK', 'NOK'].includes(row.decision)) errors.push('Décision');
  if (row.decision === 'NOK' && !row.defect?.trim()) errors.push('Défaut');
  if (row.decision === 'NOK' && !lotActions.includes(row.corrective_action)) errors.push('Action');
  if (!row.inspector_name?.trim()) errors.push('Nom du qualiticien');
  return errors;
}

export function lotInspectionPayload(form, existing = null) {
  const payload = Object.fromEntries(['inspection_date', 'department', 'work_order', 'product_reference', 'client_name', 'lot_number', 'inspector_name'].map((field) => [field, String(form[field] || '').trim()]));
  return { ...payload, id: existing?.id || globalThis.crypto.randomUUID(), lot_qty: Number(form.lot_qty), sample_qty: Number(form.sample_qty),
    decision: form.decision, defect: String(form.defect || '').trim() || null,
    corrective_action: form.decision === 'NOK' ? form.corrective_action : null,
    created_at: existing?.created_at || new Date().toISOString(), updated_at: new Date().toISOString(),
    ...(existing?.anomaly_report ? { anomaly_report: existing.anomaly_report } : {}) };
}

export function sameLot(a, b) {
  return ['inspection_date', 'department', 'work_order', 'product_reference', 'client_name', 'lot_number'].every((field) => String(a[field] || '').trim() === String(b[field] || '').trim());
}

export function lotTotals(rows) {
  return rows.reduce((totals, row) => {
    const quantity = Number(row.lot_qty) || 0;
    totals.controlled += quantity;
    if (row.decision === 'OK') totals.conforming += quantity;
    if (row.decision === 'NOK') totals.blocked += quantity;
    return totals;
  }, { controlled: 0, conforming: 0, blocked: 0 });
}

export function lotDailySummary(rows, date, department) {
  const daily = rows.filter((row) => (!date || row.inspection_date === date) && row.department === department);
  return {
    lots: {
      controlled: daily.length,
      conforming: daily.filter((row) => row.decision === 'OK').length,
      blocked: daily.filter((row) => row.decision === 'NOK').length,
    },
    quantities: lotTotals(daily),
  };
}

export function lotTrend(rows, month) {
  const daily = new Map();
  for (const row of rows) {
    const items = daily.get(row.inspection_date) || [];
    items.push(row);
    daily.set(row.inspection_date, items);
  }
  const dates = month ? monthDates(month) : [...daily.keys()].sort();
  return dates.map((date) => ({ date, ...lotTotals(daily.get(date) || []) }));
}

// Each inspection contributes one lot, regardless of lot or sample quantity.
export function lotDefectPareto(rows) {
  const defects = new Map();
  for (const row of rows) {
    const defect = String(row.defect || '').normalize('NFC').trim().replace(/\s+/g, ' ');
    if (!defect) continue;
    const key = defect.toLowerCase();
    const entry = defects.get(key) || { defect, lots: 0 };
    entry.lots += 1;
    defects.set(key, entry);
  }
  const sorted = [...defects.values()].sort((a, b) => b.lots - a.lots || a.defect.localeCompare(b.defect, 'fr'));
  const total = sorted.reduce((sum, entry) => sum + entry.lots, 0);
  let cumulative = 0;
  return sorted.map((entry) => {
    cumulative += entry.lots;
    return { ...entry, cumulativePercent: cumulative / total * 100 };
  });
}

// Historical LOT descriptions can contain several quantities in one free-text field.
export function parseLotDefects(value) {
  const entries = [];
  let pendingQuantity = '';
  for (const part of String(value || '').normalize('NFC').split(/[\/;\n]+/)) {
    const text = part.trim().replace(/\s+/g, ' ');
    if (!text) continue;
    if (/^\d+$/.test(text)) { pendingQuantity = text; continue; }
    const match = text.match(/^(\d+)\s*(?:[x×:.)-]\s*|\s+|(?=\p{L}))(.+)$/iu);
    // A separated trailing number is a quantity; embedded identifiers (emp12) stay intact.
    const trailing = !match && !pendingQuantity ? text.match(/^(.+?)\s+(\d+)$/u) : null;
    const count = Number(match?.[1] ?? trailing?.[2] ?? (pendingQuantity || 1));
    pendingQuantity = '';
    const defect = (match?.[2] || trailing?.[1] || text).trim();
    if (defect && Number.isSafeInteger(count) && count > 0) entries.push({ defect, count });
  }
  return entries;
}

// Keep the existing database format so older clients and reports remain readable.
export function serializeLotDefects(entries) {
  return entries.filter(({ defect, count }) => String(defect).trim() || String(count).trim()).map(({ defect, count }) => {
    const name = String(defect).trim().replace(/\s+/g, ' ');
    if (!name || /^[\d]/.test(name) || /[\/;\r\n]/.test(String(defect))) throw new Error('Indiquez un nom de défaut sans quantité ni séparateur.');
    if (!/^\d+$/.test(String(count).trim()) || !Number.isSafeInteger(Number(count)) || Number(count) <= 0) throw new Error('La quantité de chaque défaut doit être un entier supérieur à zéro.');
    return Number(count) === 1 && !/\s\d+$/.test(name) ? name : `${Number(count)} ${name}`;
  }).join(' / ');
}

export const lotDefectKey = (defect) => defect.toLocaleLowerCase('fr').replace(/\b(rayure|frottement|bavure|particule)s\b/g, '$1');

// Preserve conformity notes in saved descriptions, but never count them as defects.
export const isConformityNote = (defect) => /^(?:ok|conforme?s?)$/i.test(String(defect).trim());

export function lotDefectQuantities(rows) {
  const defects = new Map();
  for (const row of rows) {
    for (const { defect, count } of parseLotDefects(row.defect)) {
      if (isConformityNote(defect)) continue;
      const key = lotDefectKey(defect);
      const entry = defects.get(key) || { defect, count: 0 };
      entry.count += count;
      defects.set(key, entry);
    }
  }
  const sorted = [...defects.values()].sort((a, b) => b.count - a.count || a.defect.localeCompare(b.defect, 'fr'));
  const total = sorted.reduce((sum, entry) => sum + entry.count, 0);
  let cumulative = 0;
  return sorted.map((entry) => {
    cumulative += entry.count;
    return { ...entry, cumulativePercent: cumulative / total * 100 };
  });
}

export function readLocalLots(storage, key = lotStorageKey) {
  const raw = storage.getItem(key);
  if (!raw) return [];
  const rows = JSON.parse(raw);
  if (!Array.isArray(rows) || rows.some((row) => !row?.id || validateLotInspection(row).length)) throw new Error('Les données LOT locales sont illisibles.');
  return rows;
}

export async function loadLotInspections(client, storage, source = lotSource) {
  if (!client) return { mode: 'local', rows: readLocalLots(storage, source.storageKey), pending: [] };
  try {
    const rows = await readAllRows(client, source.table, { orderBy: 'inspection_date' });
    let local = [];
    let localError = '';
    try { local = readLocalLots(storage, source.storageKey); } catch { localError = 'Les données LOT locales sont illisibles.'; }
    return { mode: 'remote', rows, pending: local.filter((row) => !rows.some((saved) => saved.id === row.id)), localError };
  } catch (error) {
    if (['PGRST205', '42P01'].includes(error.code)) return { mode: 'missing', rows: readLocalLots(storage, source.storageKey), pending: [] };
    throw error;
  }
}

export async function saveLotInspection(client, mode, row, storage, source = lotSource) {
  if (mode === 'remote') {
    const { data, error } = await client.from(source.table).upsert(row, { onConflict: 'id' }).select().single();
    if (error) throw lotSaveError(error, [row]);
    return data;
  }
  const rows = readLocalLots(storage, source.storageKey);
  if (rows.some((item) => item.id !== row.id && sameLot(item, row))) throw new Error('Ce lot existe déjà à cette date pour cet OF et cette référence. Modifiez le contrôle existant.');
  storage.setItem(source.storageKey, JSON.stringify([row, ...rows.filter((item) => item.id !== row.id)]));
  return row;
}

export async function transferLocalLots(client, rows, storage, source = lotSource) {
  if (!rows.length) return [];
  const { data, error } = await client.from(source.table).upsert(rows, { onConflict: 'id' }).select();
  if (error) throw lotSaveError(error, rows);
  const ids = new Set((data || []).map((row) => row.id));
  if (ids.size !== rows.length) throw new Error('Transfert incomplet. Actualisez les contrôles.');
  storage.setItem(source.storageKey, JSON.stringify(readLocalLots(storage, source.storageKey).filter((row) => !ids.has(row.id))));
  return data;
}

function lotSaveError(error, rows) {
  if (error.code === '23514' && /lot_inspections_check\d*/.test(String(error.message))
      && rows.some((row) => row.decision === 'OK' && row.defect?.trim())) {
    return new Error('Pour enregistrer un défaut sur un lot OK dans Supabase, exécutez supabase-lot-ok-defects.sql, puis réessayez.');
  }
  return error;
}
