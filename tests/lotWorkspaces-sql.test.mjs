import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { buildAnomalyReport } from '../src/anomalyReports.js';

test('IPQC and QOC SQL preserves existing data, isolates matching identities and validates QOC reports on reapply', { skip: !process.env.PGLITE_MODULE }, async () => {
  const { PGlite } = await import(pathToFileURL(process.env.PGLITE_MODULE).href);
  const db = new PGlite();
  const sql = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8').replaceAll('create extension if not exists pgcrypto;', '');
  const insert = table => db.query(`insert into public.${table}(inspection_date,department,work_order,product_reference,client_name,lot_number,lot_qty,sample_qty,decision,defect,corrective_action,inspector_name)
    values ('2026-12-26','Injection','OF-1','REF-1','Client','SAME',100,10,'NOK','4 rayures','Tri','A') returning *`);
  try {
    await db.exec('create role anon; create role authenticated;');
    await db.exec(sql('supabase-install-complete.sql'));
    await db.exec('set role anon;');
    await insert('lot_inspections');
    await insert('lot_defects');
    await insert('ipqc_inspections');
    const qoc = (await insert('qoc_inspections')).rows[0];
    const report = buildAnomalyReport({ ...qoc, inspection_date: '2026-12-26' }, { root_cause: 'QOC' });
    await db.query('update public.qoc_inspections set anomaly_report=$1 where id=$2', [report, qoc.id]);
    await assert.rejects(db.query('update public.qoc_inspections set anomaly_report=$1 where id=$2', [{ ...report, lot_id: 'wrong' }, qoc.id]), /invalide/);
    await assert.rejects(db.exec('update public.qoc_inspections set anomaly_report=null'), /conservé/);
    await assert.rejects(insert('ipqc_inspections'), /unique/);
    await assert.rejects(db.exec('update public.ipqc_inspections set sample_qty=101'), /check constraint/);
    await assert.rejects(db.exec('delete from public.qoc_inspections'), /permission denied/);
    await db.exec('reset role;');
    await db.exec(sql('supabase-ipqc-qoc.sql'));
    await db.exec(sql('supabase-install-complete.sql'));
    for (const table of ['lot_inspections', 'lot_defects', 'ipqc_inspections', 'qoc_inspections']) {
      assert.equal((await db.query(`select count(*)::int as count from public.${table}`)).rows[0].count, 1);
    }
    assert.equal((await db.query('select anomaly_report from public.qoc_inspections')).rows[0].anomaly_report.root_cause, 'QOC');
    assert.equal((await db.query('select anomaly_report from public.lot_inspections')).rows[0].anomaly_report, null);
  } finally { await db.close(); }
});
