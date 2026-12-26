import assert from 'node:assert/strict';
import { writeFileSync, unlinkSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';
import { build } from 'esbuild';
import React, { act } from 'react';
import { createTranslator } from '../src/i18n.js';

test('LOT Pareto combines article, client and inclusive cross-month dates and recalculates cumulative percentages', { skip: !process.env.JSDOM_MODULE }, async () => {
  const { JSDOM } = await import(pathToFileURL(process.env.JSDOM_MODULE).href);
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/' });
  const globals = { window: dom.window, document: dom.window.document, navigator: dom.window.navigator, IS_REACT_ACT_ENVIRONMENT: true };
  const originals = Object.fromEntries(Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const bundlePath = fileURLToPath(new URL(`.lot-pareto-ui-${process.pid}.mjs`, import.meta.url));
  let root;
  try {
    for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    const output = await build({
      entryPoints: [fileURLToPath(new URL('../src/LotDefectPareto.jsx', import.meta.url))], bundle: true, platform: 'node', format: 'esm', write: false, external: ['react'],
      plugins: [{ name: 'chart-geometry', setup(builder) {
        builder.onResolve({ filter: /^recharts$/ }, () => ({ path: 'recharts', namespace: 'test-chart' }));
        builder.onLoad({ filter: /.*/, namespace: 'test-chart' }, () => ({ loader: 'js', contents: `
          import React from 'react';
          export const ResponsiveContainer=({children})=>React.createElement('div',null,children);
          export const ComposedChart=({data,children})=>React.createElement('svg',{'data-pareto':JSON.stringify(data)},children);
          export const BarChart=ComposedChart;
          const Empty=()=>null;
          export const Bar=Empty,CartesianGrid=Empty,Cell=Empty,LabelList=Empty,Legend=Empty,Line=Empty,ReferenceLine=Empty,Tooltip=Empty,XAxis=Empty,YAxis=Empty;
        ` }));
      } }],
    });
    writeFileSync(bundlePath, output.outputFiles[0].text);
    const { default: Pareto } = await import(pathToFileURL(bundlePath).href);
    const { createRoot } = await import('react-dom/client');
    const lot = (date, defect, extra = {}) => ({ inspection_date: date, department: 'Injection', product_reference: 'REF-1', client_name: 'A', defect, decision: 'OK', lot_qty: 100, ...extra });
    const rows = [lot('2026-10-31', 'Bavure'), lot('2026-11-01', 'Bavure', { decision: 'NOK' }), lot('2026-11-02', 'Rayure'),
      lot('2026-11-01', 'Rayure', { product_reference: 'REF-2' }), lot('2026-11-01', 'Rayure', { client_name: 'B' }),
      lot('2026-11-01', 'Rayure', { department: 'Assemblage' }), lot('2026-11-01', ''), lot('2026-11-03', 'Bavure')];
    const originalRows = structuredClone(rows);
    root = createRoot(document.getElementById('root'));
    await act(async () => root.render(React.createElement(Pareto, { rows, department: 'Injection', month: '2026-11', today: '2026-11-03', monthLabel: 'novembre 2026', mode: 'local', t: createTranslator('fr'), locale: 'fr-FR' })));
    const change = async (id, value) => act(async () => {
      const node = document.getElementById(id);
      const prototype = node.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, 'value').set.call(node, value);
      node.dispatchEvent(new window.Event('change', { bubbles: true }));
    });
    const clickMode = async (text) => act(async () => [...document.querySelectorAll('button')].find((button) => button.textContent === text).click());
    const data = () => JSON.parse(document.querySelector('[data-pareto]').getAttribute('data-pareto')).map(({ share, ...entry }) => entry);
    await change('lot-pareto-reference', 'REF-1');
    await change('lot-pareto-client', 'A');
    assert.equal(document.querySelector('.lot-pareto-total dd').textContent, '3');
    await clickMode('Période');
    await change('lot-pareto-from', '2026-10-31');
    await change('lot-pareto-to', '2026-11-02');
    assert.deepEqual(data().map(({ defect, count }) => ({ defect, count })), [{ defect: 'Bavure', count: 2 }, { defect: 'Rayure', count: 1 }]);
    assert.ok(Math.abs(data()[0].cumulativePercent - 200 / 3) < 1e-9);
    assert.equal(data()[1].cumulativePercent, 100);
    assert.equal(document.querySelector('.lot-pareto-total dd').textContent, '3');
    assert.match(document.querySelector('.lot-section-heading p').textContent, /31\/10\/2026.*02\/11\/2026/);
    await change('lot-pareto-from', '2026-11-02');
    assert.deepEqual(data(), [{ defect: 'Rayure', count: 1, cumulativePercent: 100 }], 'A single-day period is inclusive');
    await change('lot-pareto-to', '2026-10-01');
    assert.ok(document.getElementById('lot-pareto-period-error'));
    assert.equal(document.querySelector('[data-pareto]'), null);
    await clickMode('J-1');
    assert.equal(document.getElementById('lot-pareto-date').value, '2026-11-02');
    assert.deepEqual(data(), [{ defect: 'Rayure', count: 1, cumulativePercent: 100 }]);
    await change('lot-pareto-date', '2026-10-31');
    assert.deepEqual(data(), [{ defect: 'Bavure', count: 1, cumulativePercent: 100 }]);
    await clickMode('Cumul');
    assert.equal(document.querySelector('.lot-pareto-total dd').textContent, '3', 'Monthly mode returns to the displayed month');
    await change('lot-pareto-client', 'B');
    assert.deepEqual(data(), [{ defect: 'Rayure', count: 1, cumulativePercent: 100 }]);
    await change('lot-pareto-reference', 'REF-2');
    assert.equal(document.querySelector('[data-pareto]'), null, 'No unrelated article or client is substituted');
    assert.match(document.querySelector('[role="status"]').textContent, /Aucun défaut/);
    await act(async () => root.render(React.createElement(Pareto, { rows, department: 'Injection', allHistory: true, today: '2026-12-03', mode: 'local', t: createTranslator('fr'), locale: 'fr-FR' })));
    await change('lot-pareto-reference', 'REF-1');
    await change('lot-pareto-client', 'A');
    assert.equal(document.querySelector('.lot-pareto-total dd').textContent, '4', 'All-history mode includes October and November even in December');
    assert.deepEqual(data(), [{ defect: 'Bavure', count: 3, cumulativePercent: 75 }, { defect: 'Rayure', count: 1, cumulativePercent: 100 }]);
    assert.deepEqual(rows, originalRows, 'Analysis leaves source controls unchanged');
    await act(async () => root.unmount());
    const dailyRows = [
      lot('2026-12-26', 'Particules 103 / bavure 8 / rayures 5 / conforme 8', { department: 'Metallisation', lot_number: '1' }),
      lot('2026-12-26', '2 particule / 3 bavures / 4 OK', { department: 'Metallisation', lot_number: '2' }),
      lot('2026-12-25', 'Particules 138 / bavure 4', { department: 'Metallisation' }),
      lot('2026-12-26', 'rayures 70', { department: 'Injection' }),
    ];
    root = createRoot(document.getElementById('root'));
    await act(async () => root.render(React.createElement(Pareto, { rows: dailyRows, department: 'Metallisation', month: '2026-11', allHistory: true, stacked: true, today: '2026-12-26', mode: 'local', t: createTranslator('fr'), locale: 'fr-FR' })));
    assert.equal(document.getElementById('lot-pareto-date').value, '2026-12-26');
    assert.match(document.querySelector('.lot-section-heading p').textContent, /26\/12\/2026/);
    assert.deepEqual(data().map(({ defect, count }) => [defect, count]), [['Particules', 105], ['bavure', 11], ['rayures', 5]], 'One bar per defect across all lots in this department and day');
    assert.equal(document.querySelector('.lot-pareto-total dd').textContent, '121');
    assert.equal(document.querySelector('.lot-stacked-defects'), null, 'The chart no longer groups bars by lot number');
    assert.equal(data().at(-1).cumulativePercent, 100);
    await change('lot-pareto-date', '2026-12-25');
    assert.deepEqual(data().map(({ defect, count }) => [defect, count]), [['Particules', 138], ['bavure', 4]]);
    await change('lot-pareto-department', 'Injection');
    assert.equal(document.querySelector('[data-pareto]'), null, 'An empty department/day never falls back to another date');
    await change('lot-pareto-date', '2026-12-26');
    assert.deepEqual(data().map(({ defect, count }) => [defect, count]), [['rayures', 70]]);
  } finally {
    if (root) await act(async () => root.unmount());
    dom.window.close();
    try { unlinkSync(bundlePath); } catch {}
    for (const [key, value] of Object.entries(originals)) {
      if (value) Object.defineProperty(globalThis, key, value);
      else delete globalThis[key];
    }
  }
});
