import assert from 'node:assert/strict';
import test from 'node:test';
import { lotWorkspaceRoute, lotWorkspaces } from '../src/lotWorkspaces.js';
import { lotInspectionPayload, loadLotInspections, readLocalLots, saveLotInspection, transferLocalLots } from '../src/lotInspections.js';
import { saveAnomalyReport } from '../src/anomalyReports.js';

test('four workspaces use independent tables and storage while preserving existing routes', () => {
  assert.deepEqual(Object.values(lotWorkspaces).map(({ label }) => label), ['LOT FQC', 'LOT REBUT', 'IPQC', 'QOC']);
  assert.equal(new Set(Object.values(lotWorkspaces).map(({ source }) => source.table)).size, 4);
  assert.equal(new Set(Object.values(lotWorkspaces).map(({ source }) => source.storageKey)).size, 4);
  for (const [variant, workspace] of Object.entries(lotWorkspaces)) {
    assert.equal(lotWorkspaceRoute(workspace.href).variant, variant);
    assert.equal(lotWorkspaceRoute(workspace.href).view, 'lot');
  }
  assert.equal(lotWorkspaceRoute('#reports').variant, 'lot');
  assert.equal(lotWorkspaceRoute('#qoc-reports').variant, 'qoc');
  assert.equal(lotWorkspaceRoute('#qoc-reports').view, 'reports');
  assert.equal(lotWorkspaceRoute('#unknown'), null);
  assert.equal(lotWorkspaces.ipqc.defects, lotWorkspaces.defect.defects);
  assert.equal(lotWorkspaces.qoc.defects, lotWorkspaces.lot.defects);
});

test('identical lot identities and QOC reports persist independently, including remote writes and transfer', async () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const form = { department: 'Injection', inspection_date: '2026-12-26', work_order: 'OF-1', product_reference: 'REF-1', client_name: 'Client', lot_number: 'SAME', inspector_name: 'A', lot_qty: 100, sample_qty: 10, decision: 'NOK', corrective_action: 'Tri', defect: '4 rayures' };
  const saved = {};
  for (const [variant, { source }] of Object.entries(lotWorkspaces)) {
    saved[variant] = await saveLotInspection(null, 'local', lotInspectionPayload(form), storage, source);
    assert.equal((await loadLotInspections(null, storage, source)).rows.length, 1);
  }
  const fqcBefore = storage.getItem(lotWorkspaces.lot.source.storageKey);
  const report = await saveAnomalyReport(null, 'local', saved.qoc, { root_cause: 'QOC only' }, storage, lotWorkspaces.qoc.source);
  assert.equal(readLocalLots(storage, lotWorkspaces.qoc.source.storageKey)[0].anomaly_report.root_cause, 'QOC only');
  assert.equal(storage.getItem(lotWorkspaces.lot.source.storageKey), fqcBefore);
  let patch;
  const client = { from(table) {
    assert.equal(table, 'qoc_inspections');
    return { update(value) { patch = value; return this; }, eq() { return this; }, select() { return this; }, single: async () => ({ data: { ...report, ...patch } }) };
  } };
  await saveAnomalyReport(client, 'remote', report, { root_cause: 'Shared QOC' }, storage, lotWorkspaces.qoc.source);
  let uploaded;
  const uploader = { from(table) {
    assert.equal(table, 'ipqc_inspections');
    return { upsert(rows) { uploaded = rows; return this; }, select: async () => ({ data: uploaded }) };
  } };
  await transferLocalLots(uploader, [saved.ipqc], storage, lotWorkspaces.ipqc.source);
  assert.equal(readLocalLots(storage, lotWorkspaces.ipqc.source.storageKey).length, 0);
  assert.equal(readLocalLots(storage, lotWorkspaces.qoc.source.storageKey).length, 1);
  assert.equal(storage.getItem(lotWorkspaces.lot.source.storageKey), fqcBefore);
});
