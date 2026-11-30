import assert from 'node:assert/strict';
import test from 'node:test';
import { lotDefectQuantities, parseLotDefects } from '../src/lotInspections.js';

test('LOT descriptions split quantities from defect names, including slash-separated numbers', () => {
  assert.deepEqual(parseLotDefects('1 frottement / 7 rayure / 1 tache blanche / 2 bavure'), [
    { defect: 'frottement', count: 1 }, { defect: 'rayure', count: 7 }, { defect: 'tache blanche', count: 1 }, { defect: 'bavure', count: 2 },
  ]);
  assert.deepEqual(parseLotDefects('1/ frottement / 7 rayure'), [{ defect: 'frottement', count: 1 }, { defect: 'rayure', count: 7 }]);
  assert.deepEqual(parseLotDefects('ARRACHEMENT emp12'), [{ defect: 'ARRACHEMENT emp12', count: 1 }]);
  assert.deepEqual(parseLotDefects('2x rayure; 3: bavures\n0 frottement'), [{ defect: 'rayure', count: 2 }, { defect: 'bavures', count: 3 }]);
  assert.deepEqual(parseLotDefects(null), []);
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
