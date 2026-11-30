import assert from 'node:assert/strict';
import test from 'node:test';
import { analysisDates, buildScrapDetails, filterScrapArticles, scrapArticleOptions } from '../src/scrapAnalysis.js';
import { filterProductionByClient } from '../src/productionFilters.js';
import { buildDefectEvolution } from '../src/defectEvolution.js';

test('scrap selection combines article metadata, client and inclusive dates across months', () => {
  const rows = [
    { production_date: '2026-10-31', department: 'Injection', article_reference: ' ART-1 ', client_name: 'A', scrap_qty: 2 },
    { production_date: '2026-11-01', department: 'Injection', note: 'REF_ARTICLE: art-1\nCLIENT: A', scrap_qty: 3 },
    { production_date: '2026-11-02', department: 'Injection', article_reference: 'ART-1', client_name: 'A', scrap_qty: 100 },
    { production_date: '2026-11-01', department: 'Injection', article_reference: 'ART-2', client_name: 'A', scrap_qty: 200 },
    { production_date: '2026-11-01', department: 'Injection', article_reference: 'ART-1', client_name: 'B', scrap_qty: 300 },
  ];
  assert.deepEqual(scrapArticleOptions(rows), ['ART-1', 'ART-2']);
  const selected = filterScrapArticles(filterProductionByClient(rows, 'A'), 'ART-1');
  const defects = (row) => [['Rayure', row.scrap_qty]];
  assert.deepEqual(buildScrapDetails(selected, '2026-10-31', '2026-11-01', defects), {
    data: [{ type: 'Rayure', count: 5 }], total: 5, hasEntries: true,
  });
  const trend = buildDefectEvolution(selected, { from: '2026-10-31', to: '2026-11-01', department: 'Injection', type: 'Rayure' }, defects);
  assert.deepEqual(trend.map(({ date, count }) => ({ date, count })), [{ date: '2026-10-31', count: 2 }, { date: '2026-11-01', count: 3 }]);
  assert.equal(filterScrapArticles(rows, '').length, rows.length);
  assert.deepEqual(buildScrapDetails(selected, '2026-11-01', '2026-11-01', defects).data, [{ type: 'Rayure', count: 3 }]);
});

test('period analysis handles empty, incomplete, inverted and invalid dates and leap years', () => {
  for (const [from, to] of [['', '2026-11-01'], ['2026-11-01', ''], ['2026-11-02', '2026-11-01'], ['2026-02-30', '2026-03-01']]) {
    assert.deepEqual(analysisDates(from, to), []);
    assert.deepEqual(buildScrapDetails([], from, to, () => []), { data: [], total: 0, hasEntries: false });
  }
  assert.deepEqual(analysisDates('2024-02-28', '2024-03-01'), ['2024-02-28', '2024-02-29', '2024-03-01']);
  assert.deepEqual(buildScrapDetails([], '2026-11-01', '2026-11-02', () => []), { data: [], total: 0, hasEntries: false });
});
