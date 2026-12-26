import assert from 'node:assert/strict';
import test from 'node:test';
import { lotDefectQuantities, parseLotDefects, serializeLotDefects, lotInspectionPayload, saveLotInspection, readLocalLots } from '../src/lotInspections.js';

test('legacy compact quantities open as separate editable names and quantities without changing storage', () => {
  const text = '66 particules /5 t.n/5bavures / 6t.b/10 rayure /3 t.h /5 ok';
  const entries = parseLotDefects(text);
  assert.deepEqual(entries, [
    { defect: 'particules', count: 66 }, { defect: 't.n', count: 5 }, { defect: 'bavures', count: 5 },
    { defect: 't.b', count: 6 }, { defect: 'rayure', count: 10 }, { defect: 't.h', count: 3 }, { defect: 'ok', count: 5 },
  ]);
  assert.deepEqual(parseLotDefects(serializeLotDefects(entries)), entries);
  assert.equal(serializeLotDefects([{ defect: '', count: '' }]), '');
  for (const count of ['', '0', '-1', '1.5', '9007199254740992']) {
    assert.throws(() => serializeLotDefects([{ defect: 'Rayure', count }]), /entier/);
  }
  for (const defect of ['', '2 rayures', 'rayure / bavure', 'rayure;bavure', 'rayure\nbavure']) {
    assert.throws(() => serializeLotDefects([{ defect, count: 2 }]), /nom de défaut/);
  }
});

test('separate defect edits persist, reload and recalculate chart quantities with the existing schema', async () => {
  const memory = new Map();
  const storage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) };
  const form = { department: 'Injection', inspection_date: '2026-12-26', work_order: 'OF-1', product_reference: 'REF-1', client_name: 'Client', lot_number: '1', inspector_name: 'A', lot_qty: 100, sample_qty: 100, decision: 'NOK', corrective_action: 'Tri', defect: '66 particules /5bavures' };
  const original = await saveLotInspection(null, 'local', lotInspectionPayload(form), storage);
  const entries = parseLotDefects(readLocalLots(storage)[0].defect);
  entries[1].count = 8;
  const saved = await saveLotInspection(null, 'local', lotInspectionPayload({ ...form, defect: serializeLotDefects(entries) }, original), storage);
  assert.equal(saved.id, original.id);
  assert.equal(readLocalLots(storage).length, 1);
  assert.equal(readLocalLots(storage)[0].defect, '66 particules / 8 bavures');
  assert.deepEqual(lotDefectQuantities(readLocalLots(storage)).map(({ count }) => count), [66, 8]);
});

test('LOT descriptions split quantities from defect names, including slash-separated numbers', () => {
  assert.deepEqual(parseLotDefects('1 frottement / 7 rayure / 1 tache blanche / 2 bavure'), [
    { defect: 'frottement', count: 1 }, { defect: 'rayure', count: 7 }, { defect: 'tache blanche', count: 1 }, { defect: 'bavure', count: 2 },
  ]);
  assert.deepEqual(parseLotDefects('1/ frottement / 7 rayure'), [{ defect: 'frottement', count: 1 }, { defect: 'rayure', count: 7 }]);
  assert.deepEqual(parseLotDefects('ARRACHEMENT emp12'), [{ defect: 'ARRACHEMENT emp12', count: 1 }]);
  assert.deepEqual(parseLotDefects('2x rayure; 3: bavures\n0 frottement'), [{ defect: 'rayure', count: 2 }, { defect: 'bavures', count: 3 }]);
  assert.deepEqual(parseLotDefects(null), []);
});

test('legacy quantities can precede or follow names without consuming embedded identifiers', () => {
  assert.deepEqual(parseLotDefects('Particules 103 / bavure 8 / rayures 5 / tâche huile 2 / défaut injection 2'), [
    { defect: 'Particules', count: 103 }, { defect: 'bavure', count: 8 }, { defect: 'rayures', count: 5 },
    { defect: 'tâche huile', count: 2 }, { defect: 'défaut injection', count: 2 },
  ]);
  assert.deepEqual(parseLotDefects('138 Particules / bavure 4 / t.b 1 / 5rayures / ARRACHEMENT emp12'), [
    { defect: 'Particules', count: 138 }, { defect: 'bavure', count: 4 }, { defect: 't.b', count: 1 },
    { defect: 'rayures', count: 5 }, { defect: 'ARRACHEMENT emp12', count: 1 },
  ]);
  const entries = [{ defect: 'défaut moule 2', count: 1 }, { defect: 'rayures', count: 12 }];
  assert.deepEqual(parseLotDefects(serializeLotDefects(entries)), entries, 'Explicit quantities preserve numeric names on reload');
});

test('conforming quantities stay editable but are excluded from defect totals and percentages', () => {
  const description = 'Particules 103 / bavure 8 / rayures 5 / tâche huile 2 / conforme 8 / 4 OK / 3 conformes';
  assert.equal(parseLotDefects(description).length, 7, 'Saved conformity notes remain visible');
  const rows = [{ defect: description }, { defect: '2 particule / 1 bavures / 2 RAYURE' }];
  const original = structuredClone(rows);
  const data = lotDefectQuantities(rows);
  assert.deepEqual(data.map(({ defect, count }) => [defect, count]), [['Particules', 105], ['bavure', 9], ['rayures', 7], ['tâche huile', 2]]);
  assert.equal(data.reduce((sum, entry) => sum + entry.count, 0), 123);
  assert.equal(data.at(-1).cumulativePercent, 100);
  assert.deepEqual(rows, original);
});

test('Pareto sums recorded defect quantities across OK and NOK lots instead of counting descriptions', () => {
  const rows = [{ decision: 'OK', lot_qty: 1000, defect: '1 frottement / 7 rayure' },
    { decision: 'NOK', lot_qty: 400, defect: '3 Rayures / 1 frottement / 2 bavures' }];
  const source = structuredClone(rows);
  const data = lotDefectQuantities(rows);
  assert.deepEqual(data.map(({ defect, count }) => ({ defect, count })), [
    { defect: 'rayure', count: 10 }, { defect: 'bavures', count: 2 }, { defect: 'frottement', count: 2 },
  ]);
  assert.ok(Math.abs(data[0].cumulativePercent - 1000 / 14) < 1e-9);
  assert.equal(data.at(-1).cumulativePercent, 100);
  assert.deepEqual(rows, source);
});
