import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { buildAnomalyReport } from '../src/anomalyReports.js';

const sql = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8')
  .replace('create extension if not exists pgcrypto;', '');

test('daily lot identity upgrades legacy databases, preserves reports and blocks only same-day duplicates', { skip: !process.env.PGLITE_MODULE }, async () => {
  const { PGlite } = await import(pathToFileURL(process.env.PGLITE_MODULE).href);
  for (const installer of ['supabase-lot-daily-identity.sql', 'supabase-lot-inspections.sql', 'supabase-install-complete.sql']) {
    const db = new PGlite();
    try {
      await db.exec('create role anon; create role authenticated;');
      await db.exec(sql('supabase-lot-inspections.sql'));
      await db.exec(sql('supabase-lot-anomaly-reports.sql'));
      await db.exec(`alter table public.lot_inspections drop constraint lot_inspections_daily_identity_key;
        alter table public.lot_inspections add constraint legacy_identity_custom_name
          unique(department, work_order, product_reference, client_name, lot_number);`);
      const insert = (date) => db.query(`insert into public.lot_inspections
        (inspection_date,department,work_order,product_reference,client_name,lot_number,lot_qty,sample_qty,decision,defect,corrective_action,inspector_name)
        values($1,'Serigraphie','202610-00139','YZA037BA','KIKO','1',4080,200,'NOK','Rayure','Tri','Eya') returning *`, [date]);
      const first = (await insert('2026-11-10')).rows[0];
      const report = buildAnomalyReport({ ...first, inspection_date: '2026-11-10' }, { root_cause: 'Cause conservée' });
      await db.query('update public.lot_inspections set anomaly_report=$1 where id=$2', [report, first.id]);
      await assert.rejects(insert('2026-11-12'), /unique/);
      await db.exec(sql(installer));
      const second = (await insert('2026-11-12')).rows[0];
      assert.notEqual(second.id, first.id);
      await assert.rejects(insert('2026-11-12'), /unique/);
      await assert.rejects(db.query('update public.lot_inspections set inspection_date=$1 where id=$2', ['2026-11-10', second.id]), /unique/);
      // Reinstalling either entry point must never restore the old global rule.
      for (const name of ['supabase-lot-daily-identity.sql', 'supabase-lot-inspections.sql', 'supabase-install-complete.sql', 'supabase-lot-daily-identity.sql']) {
        await db.exec(sql(name));
        assert.equal((await db.query('select count(*)::int as count from public.lot_inspections')).rows[0].count, 2);
        const saved = (await db.query('select * from public.lot_inspections where id=$1', [first.id])).rows[0];
        assert.deepEqual(saved.anomaly_report, report);
        assert.equal(saved.lot_qty, 4080);
        assert.equal(saved.sample_qty, 200);
        await assert.rejects(insert('2026-11-10'), /unique/);
      }
      await db.exec('set role anon;');
      await insert('2026-11-13');
      await assert.rejects(insert('2026-11-13'), /unique/);
    } finally { await db.close(); }
  }
});
