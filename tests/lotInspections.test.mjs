import assert from 'node:assert/strict';
import test from 'node:test';
import { loadLotInspections, lotDailySummary, lotDefectPareto, lotInspectionPayload, lotStorageKey, lotTotals, lotTrend, readLocalLots, saveLotInspection, transferLocalLots, validateLotInspection } from '../src/lotInspections.js';

const form = { department: 'Injection', inspection_date: '2026-11-03', work_order: 'OF-1', product_reference: 'REF-1', client_name: 'Client A', lot_number: 'LOT-1', lot_qty: '100', sample_qty: '10', decision: 'OK', defect: '', corrective_action: '', inspector_name: 'Qualiticien A' };
const storage = () => {
  const values = new Map();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
};

test('sampling and NOK validation reject incomplete or inconsistent controls', () => {
  assert.deepEqual(validateLotInspection(form), []);
  for (const sample_qty of ['0', '101', '2.5', '']) assert.ok(validateLotInspection({ ...form, sample_qty }).length);
  for (const lot_qty of ['0', '-1', '1.5', '2147483648']) assert.ok(validateLotInspection({ ...form, lot_qty }).length);
  assert.ok(validateLotInspection({ ...form, inspection_date: '2026-02-30' }).includes('Date'));
  assert.ok(validateLotInspection({ ...form, decision: 'NOK' }).includes('Défaut'));
  assert.ok(validateLotInspection({ ...form, decision: 'NOK', defect: 'Rayure' }).includes('Action'));
  assert.ok(validateLotInspection({ ...form, inspector_name: ' ' }).includes('Nom du qualiticien'));
  for (const corrective_action of ['Tri', 'Rebut', 'Dérogation']) assert.deepEqual(validateLotInspection({ ...form, decision: 'NOK', defect: 'Rayure', corrective_action }), []);
});

test('an OK lot is fully conforming and a NOK lot is fully blocked, independently of its sample size', () => {
  const ok = lotInspectionPayload({ ...form, defect: 'Old defect', corrective_action: 'Tri' });
  const nok = lotInspectionPayload({ ...form, lot_number: 'LOT-2', lot_qty: '200', sample_qty: '5', decision: 'NOK', defect: 'Rayure', corrective_action: 'Dérogation' });
  assert.equal(ok.defect, 'Old defect');
  assert.equal(ok.corrective_action, null);
  assert.deepEqual(lotTotals([ok, nok]), { controlled: 300, conforming: 100, blocked: 200 });
  const trend = lotTrend([ok, nok], '2026-11');
  assert.equal(trend.length, 30);
  assert.deepEqual(trend[2], { date: '2026-11-03', controlled: 300, conforming: 100, blocked: 200 });
  assert.deepEqual(trend[0], { date: '2026-11-01', controlled: 0, conforming: 0, blocked: 0 });
});

test('OK defects are optional and survive saving, reloading, editing and transfer without blocking the lot', async () => {
  const local = storage();
  const ok = lotInspectionPayload({ ...form, defect: '  Rayure  ' });
  assert.deepEqual(validateLotInspection(ok), []);
  assert.equal(ok.defect, 'Rayure');
  await saveLotInspection(null, 'local', ok, local);
  assert.equal(readLocalLots(local)[0].defect, 'Rayure');
  assert.deepEqual(lotTotals(readLocalLots(local)), { controlled: 100, conforming: 100, blocked: 0 });
  const edited = lotInspectionPayload({ ...form, defect: 'Bavure' }, ok);
  await saveLotInspection(null, 'local', edited, local);
  let uploaded;
  const uploader = { from: () => ({ upsert(rows) { uploaded = rows; return this; }, select: async () => ({ data: uploaded, error: null }) }) };
  await transferLocalLots(uploader, readLocalLots(local), local);
  assert.equal(uploaded[0].defect, 'Bavure');
  assert.equal(uploaded[0].decision, 'OK');
  assert.equal(uploaded[0].corrective_action, null);
  assert.deepEqual(readLocalLots(local), []);
  assert.equal(lotInspectionPayload({ ...form, defect: '   ' }).defect, null);
});

test('Pareto counts OK and NOK lots by normalized defect and orders frequencies with cumulative percentages', () => {
  const rows = [
    { ...form, decision: 'OK', defect: ' Rayure ', lot_qty: 900 },
    { ...form, decision: 'NOK', defect: 'rayure', lot_qty: 10 },
    { ...form, decision: 'OK', defect: 'Bavure' },
    { ...form, decision: 'NOK', defect: 'Manque  matière' },
    { ...form, decision: 'NOK', defect: 'Manque matière' },
    { ...form, defect: null }, { ...form, defect: '  ' },
  ];
  const pareto = lotDefectPareto(rows);
  assert.deepEqual(pareto, [
    { defect: 'Manque matière', lots: 2, cumulativePercent: 40 },
    { defect: 'Rayure', lots: 2, cumulativePercent: 80 },
    { defect: 'Bavure', lots: 1, cumulativePercent: 100 },
  ]);
  assert.deepEqual(lotDefectPareto([]), []);
  assert.deepEqual(lotDefectPareto([{ defect: null }]), []);
  assert.equal(lotDefectPareto([{ defect: 'Défaut' }, { defect: 'De\u0301faut' }])[0].lots, 2);
});

test('an outdated shared LOT constraint explains the migration without losing local controls', async () => {
  const local = storage();
  const row = lotInspectionPayload({ ...form, defect: 'Rayure' });
  await saveLotInspection(null, 'local', row, local);
  const error = { code: '23514', message: 'violates check constraint "lot_inspections_check1"' };
  const client = { from: () => ({ upsert() { return this; }, select() { return this; },
    single: async () => ({ error }), then: (resolve) => Promise.resolve({ error }).then(resolve) }) };
  await assert.rejects(saveLotInspection(client, 'remote', row, local), /supabase-lot-ok-defects.sql/);
  await assert.rejects(transferLocalLots(client, [row], local), /supabase-lot-ok-defects.sql/);
  assert.equal(readLocalLots(local)[0].id, row.id);
});

test('daily histograms separate lot counts from whole-lot quantities and isolate date and department', () => {
  const rows = [
    { ...form, lot_qty: 100, sample_qty: 10 },
    { ...form, lot_number: 'LOT-2', lot_qty: 250, sample_qty: 5, decision: 'NOK', corrective_action: 'Dérogation' },
    { ...form, lot_number: 'LOT-3', lot_qty: 40, sample_qty: 40 },
    { ...form, inspection_date: '2026-11-02', lot_qty: 900 },
    { ...form, inspection_date: '2026-10-03', lot_qty: 800 },
    { ...form, department: 'Soudure', lot_qty: 700 },
  ];
  assert.deepEqual(lotDailySummary(rows, '2026-11-03', 'Injection'), {
    lots: { controlled: 3, conforming: 2, blocked: 1 },
    quantities: { controlled: 390, conforming: 140, blocked: 250 },
  });
  assert.deepEqual(lotDailySummary(rows, '2026-11-04', 'Injection'), {
    lots: { controlled: 0, conforming: 0, blocked: 0 },
    quantities: { controlled: 0, conforming: 0, blocked: 0 },
  });
  assert.equal(lotDailySummary(rows, '2026-11-03', 'Soudure').quantities.controlled, 700);
  const released = rows.map((row, index) => index === 1 ? { ...row, decision: 'OK' } : row);
  assert.deepEqual(lotDailySummary(released, '2026-11-03', 'Injection'), {
    lots: { controlled: 3, conforming: 3, blocked: 0 },
    quantities: { controlled: 390, conforming: 390, blocked: 0 },
  });
});

test('full-history summaries and trends include different months and years without mixing departments', () => {
  const rows = [
    { ...form, inspection_date: '2025-12-31', lot_qty: 100, decision: 'OK' },
    { ...form, inspection_date: '2026-11-03', lot_qty: 200, decision: 'NOK' },
    { ...form, inspection_date: '2026-12-01', lot_qty: 50, decision: 'OK' },
    { ...form, department: 'Soudure', lot_qty: 999, decision: 'NOK' },
  ];
  assert.deepEqual(lotDailySummary(rows, null, 'Injection'), {
    lots: { controlled: 3, conforming: 2, blocked: 1 },
    quantities: { controlled: 350, conforming: 150, blocked: 200 },
  });
  const trend = lotTrend(rows.filter((row) => row.department === 'Injection'));
  assert.deepEqual(trend.map((row) => row.date), ['2025-12-31', '2026-11-03', '2026-12-01']);
  assert.equal(trend.reduce((sum, row) => sum + row.controlled, 0), 350);
  assert.deepEqual(lotTrend([]), []);
});

test('local save persists and edits a single control, and rejects duplicate lot identities', async () => {
  const local = storage();
  const row = lotInspectionPayload(form);
  await saveLotInspection(null, 'local', row, local);
  assert.equal(readLocalLots(local).length, 1);
  const edited = lotInspectionPayload({ ...form, decision: 'NOK', defect: 'Bavure', corrective_action: 'Tri' }, row);
  await saveLotInspection(null, 'local', edited, local);
  assert.equal(readLocalLots(local).length, 1);
  assert.equal(readLocalLots(local)[0].id, row.id);
  assert.equal(readLocalLots(local)[0].decision, 'NOK');
  await assert.rejects(saveLotInspection(null, 'local', lotInspectionPayload(form), local), /existe déjà/);
  local.setItem(lotStorageKey, 'invalid');
  await assert.rejects(loadLotInspections(null, local));
});

test('lot numbers can repeat on another date while same-day duplicates and date moves remain blocked', async () => {
  const local = storage();
  const first = await saveLotInspection(null, 'local', lotInspectionPayload(form), local);
  const nextForm = { ...form, inspection_date: '2026-11-04', lot_qty: '200' };
  const next = await saveLotInspection(null, 'local', lotInspectionPayload(nextForm), local);
  assert.equal(readLocalLots(local).length, 2);
  assert.notEqual(first.id, next.id);
  await assert.rejects(saveLotInspection(null, 'local', lotInspectionPayload(nextForm), local), /existe déjà à cette date/);
  await assert.rejects(saveLotInspection(null, 'local', lotInspectionPayload(form, next), local), /existe déjà à cette date/);
  await saveLotInspection(null, 'local', lotInspectionPayload({ ...nextForm, sample_qty: '20' }, next), local);
  const loaded = await loadLotInspections(null, local);
  assert.equal(loaded.rows.length, 2);
  assert.equal(loaded.rows.find((row) => row.id === first.id).lot_qty, 100);
  assert.equal(loaded.rows.find((row) => row.id === next.id).sample_qty, 20);
});

test('a missing Supabase table permits an explicit local mode; network errors never silently fall back', async () => {
  const local = storage();
  const client = (result) => ({ from: () => ({ select() { return this; }, order() { return this; }, range: async () => result }) });
  const missing = await loadLotInspections(client({ error: { code: 'PGRST205' } }), local);
  assert.equal(missing.mode, 'missing');
  await assert.rejects(loadLotInspections(client({ error: new Error('Network failed') }), local), /Network failed/);
  const row = lotInspectionPayload(form);
  await saveLotInspection(null, 'local', row, local);
  const remote = await loadLotInspections(client({ data: [], count: 0, error: null }), local);
  assert.equal(remote.mode, 'remote');
  assert.equal(remote.pending.length, 1);
  let uploaded;
  const uploader = { from: () => ({ upsert(rows) { uploaded = rows; return this; }, select: async () => ({ data: uploaded, error: null }) }) };
  await transferLocalLots(uploader, remote.pending, local);
  assert.equal(uploaded[0].id, row.id);
  assert.equal(readLocalLots(local).length, 0);
});
