import { readAllRows } from './monthly.js';

export const morningStatuses = ['planned', 'on going', 'closed'];
export const morningStatusLabels = { planned: 'Planifiée', 'on going': 'En cours', closed: 'Clôturée' };
export const morningStorageKey = 'quality-morning-round-actions-v1';
export const morningMigrationMessage = 'Pour utiliser la Tournée Matinale en ligne, exécutez supabase-morning-round.sql dans Supabase, puis actualisez.';
export const noZoneLabel = 'Zone non renseignée';

export function newMorningAction(month, context = {}) {
  return { id: globalThis.crypto.randomUUID(), month, action_no: '', open_date: '', zone: '', task: '', owner: '',
    due_date: '', due_note: '', status: 'planned', closed_at: null, ...context };
}

// Next free number inside a month, so every action keeps a unique N° without manual typing.
export function nextActionNumber(rows, month) {
  return rows.filter((row) => row.month === month).reduce((max, row) => Math.max(max, Number(row.action_no) || 0), 0) + 1;
}

export function validateMorningAction(form) {
  const errors = [];
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(form.month || ''))) errors.push('Mois');
  if (!String(form.task || '').trim()) errors.push('Action / tâche');
  if (!morningStatuses.includes(form.status)) errors.push('Statut');
  for (const [key, label] of [['open_date', 'Date d’ouverture'], ['due_date', 'Échéance']]) {
    if (form[key] && !/^\d{4}-\d{2}-\d{2}$/.test(String(form[key]))) errors.push(label);
  }
  return errors;
}

const text = (value) => String(value ?? '').replace(/\s+/g, ' ').trim() || null;

export function morningActionPayload(form, existing = null) {
  const number = String(form.action_no ?? '').trim();
  return { id: form.id, month: form.month, action_no: number === '' ? null : Number(number),
    open_date: form.open_date || null, zone: text(form.zone), task: text(form.task), owner: text(form.owner),
    due_date: form.due_date || null, due_note: text(form.due_note), status: form.status,
    closed_at: form.status === 'closed' ? (existing?.status === 'closed' && existing.closed_at ? existing.closed_at : new Date().toISOString()) : null,
    updated_at: new Date().toISOString() };
}

// Progress = closed actions / all actions. An empty selection has no rate (null), never 0 %.
export function summarizeMorningActions(rows, today = '') {
  const count = (status) => rows.filter((row) => row.status === status).length;
  const closed = count('closed');
  const overdue = rows.filter((row) => row.status !== 'closed' && row.due_date && today && row.due_date < today).length;
  return { total: rows.length, closed, onGoing: count('on going'), planned: count('planned'), overdue,
    percent: rows.length ? Math.round(closed / rows.length * 1000) / 10 : null };
}

export function groupMorningActions(rows, keyOf, today = '') {
  const groups = new Map();
  for (const row of rows) {
    const key = keyOf(row);
    groups.set(key, [...(groups.get(key) || []), row]);
  }
  return [...groups].map(([key, items]) => ({ key, ...summarizeMorningActions(items, today) }));
}

export function readLocalMorningActions(storage) {
  const raw = storage?.getItem(morningStorageKey);
  if (!raw) return [];
  const rows = JSON.parse(raw);
  if (!Array.isArray(rows) || rows.some((row) => !row?.id || validateMorningAction(row).length)) throw new Error('Les données locales de la Tournée Matinale sont illisibles.');
  return rows;
}

export async function loadMorningActions(client, storage) {
  if (!client) return { mode: 'local', rows: readLocalMorningActions(storage) };
  try {
    return { mode: 'remote', rows: await readAllRows(client, 'morning_round_actions', { orderBy: 'month' }) };
  } catch (error) {
    if (['PGRST205', '42P01'].includes(error.code)) return { mode: 'missing', rows: readLocalMorningActions(storage) };
    throw error;
  }
}

export async function saveMorningAction(client, mode, form, existing, storage) {
  if (validateMorningAction(form).length) throw new Error('Vérifiez les champs de l’action.');
  const row = morningActionPayload(form, existing);
  if (mode === 'remote') {
    const { data, error } = await client.from('morning_round_actions').upsert(row, { onConflict: 'id' }).select().single();
    if (error) throw error;
    return data;
  }
  const saved = { ...existing, ...row, created_at: existing?.created_at || new Date().toISOString() };
  storage.setItem(morningStorageKey, JSON.stringify([saved, ...readLocalMorningActions(storage).filter((item) => item.id !== saved.id)]));
  return saved;
}

export async function deleteMorningAction(client, mode, id, storage) {
  if (mode === 'remote') {
    const { error } = await client.from('morning_round_actions').delete().eq('id', id);
    if (error) throw error;
    return;
  }
  storage.setItem(morningStorageKey, JSON.stringify(readLocalMorningActions(storage).filter((item) => item.id !== id)));
}
