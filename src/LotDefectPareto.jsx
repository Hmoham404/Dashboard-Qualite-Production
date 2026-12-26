import React, { useEffect, useMemo, useState } from 'react';
import { Bar, CartesianGrid, Cell, ComposedChart, LabelList, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { lotDefectKey, lotDefectQuantities } from './lotInspections.js';
import { entryDateForMonth, localDateKey, monthBounds } from './monthly.js';
import { analysisDates } from './scrapAnalysis.js';
import { productionClientKey as filterKey } from './productionFilters.js';

function DefectAxisTick({ x, y, payload }) {
  const text = String(payload.value);
  const words = text.trim().split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    if (line && `${line} ${word}`.length > 20) {
      lines.push(line);
      line = '';
    }
    // Split identifiers that have no spaces so they cannot overlap adjacent labels.
    let remaining = word;
    while (remaining.length > 20) {
      if (line) { lines.push(line); line = ''; }
      lines.push(remaining.slice(0, 20));
      remaining = remaining.slice(20);
    }
    line = line ? `${line} ${remaining}` : remaining;
  }
  if (line) lines.push(line);
  const visible = lines.slice(0, 3);
  if (lines.length > 3) visible[2] = `${visible[2].slice(0, 19)}…`;
  return <g transform={`translate(${x},${y})`}>
    <title>{text}</title>
    <text textAnchor="middle" fill="#60738b" fontSize={11}>
      {visible.map((value, index) => <tspan key={index} x={0} dy={index === 0 ? 16 : 15}>{value}</tspan>)}
    </text>
  </g>;
}

export default function LotDefectPareto({ rows, department, departmentOptions = ['Injection', 'Metallisation', 'Assemblage', 'Serigraphie', 'Soudure'], month = localDateKey().slice(0, 7), today = localDateKey(), monthLabel, allHistory = false, stacked = false, mode, t, locale }) {
  const [selectedDepartment, setSelectedDepartment] = useState(department);
  useEffect(() => { setSelectedDepartment(department); }, [department]);
  const [reference, setReference] = useState('');
  const [client, setClient] = useState('');
  const [periodMode, setPeriodMode] = useState(stacked ? 'day' : 'cumulative');
  const [period, setPeriod] = useState(null);
  const [day, setDay] = useState(null);
  const departmentRows = useMemo(() => rows.filter((row) => row.department === selectedDepartment), [rows, selectedDepartment]);
  const dates = useMemo(() => departmentRows.map((row) => row.inspection_date).sort(), [departmentRows]);
  const bounds = allHistory ? { from: dates[0] || today, to: dates.at(-1) || today } : monthBounds(month);
  const selectedDay = day ?? (allHistory ? today : entryDateForMonth(month, today));
  const range = periodMode === 'period' ? period || bounds : ['day', 'j1'].includes(periodMode)
    ? { from: selectedDay, to: selectedDay } : bounds;
  const validRange = useMemo(() => analysisDates(range.from, range.to).length > 0, [range.from, range.to]);
  const options = (field) => {
    const values = new Map();
    for (const row of departmentRows) {
      const value = String(row[field] || '').trim();
      if (value && !values.has(filterKey(value))) values.set(filterKey(value), value);
    }
    return [...values.values()].sort((a, b) => a.localeCompare(b));
  };
  const references = useMemo(() => options('product_reference'), [departmentRows]);
  const clients = useMemo(() => options('client_name'), [departmentRows]);
  const filteredRows = useMemo(() => validRange ? departmentRows.filter((row) =>
    row.inspection_date >= range.from && row.inspection_date <= range.to
    && (!reference || filterKey(row.product_reference) === filterKey(reference))
    && (!client || filterKey(row.client_name) === filterKey(client))) : [], [departmentRows, range.from, range.to, reference, client, validRange]);
  const data = useMemo(() => lotDefectQuantities(filteredRows), [filteredRows]);
  const total = data.reduce((sum, entry) => sum + entry.count, 0);
  const chartData = useMemo(() => data.map((entry) => ({ ...entry, share: total ? entry.count / total * 100 : 0 })), [data, total]);
  const minimum = data.at(-1)?.count || 0;
  const maximum = data[0]?.count || 0;
  const quantityColor = (count) => `hsl(${maximum === minimum ? 25 : 45 * (1 - (count - minimum) / (maximum - minimum))} 85% 48%)`;
  const percent = (value) => `${Number(value).toLocaleString(locale, { maximumFractionDigits: 1 })} %`;
  const barLabel = (value, entry) => { if (!stacked) return Number(value).toLocaleString(locale); const share = entry?.payload?.share ?? entry?.share; return share == null ? Number(value).toLocaleString(locale) : `${Number(value).toLocaleString(locale)} (${percent(share)})`; };
  const ready = !['loading', 'error'].includes(mode);
  const formatDate = (date) => new Date(`${date}T12:00:00`).toLocaleDateString(locale);
  const rangeLabel = periodMode === 'cumulative' ? allHistory ? t('Tout l’historique') : monthLabel : validRange ? `${formatDate(range.from)} — ${formatDate(range.to)}` : t('Période');

  return <section className="lot-analysis lot-pareto-analysis" aria-labelledby="lot-pareto-title">
    <div className="lot-section-heading">
      <div><h2 id="lot-pareto-title">{t('Pareto des défauts')} — {t(selectedDepartment)}</h2><p>{rangeLabel}</p></div>
      {ready && validRange && <dl className="lot-pareto-total"><dt>{t('Nombre de défauts')}</dt><dd>{total.toLocaleString(locale)}</dd></dl>}
    </div>
    <div className="defect-pareto-controls">
      <label htmlFor="lot-pareto-department">{t('Departement')}
        <select id="lot-pareto-department" value={selectedDepartment} onChange={(event) => {
          setSelectedDepartment(event.target.value); setReference(''); setClient('');
        }}>
          {[...new Set([selectedDepartment, ...departmentOptions])].map((value) => <option key={value} value={value}>{t(value)}</option>)}
        </select>
      </label>
      <label htmlFor="lot-pareto-reference">{t('Reference article')}
        <select id="lot-pareto-reference" value={reference} onChange={(event) => setReference(event.target.value)}>
          <option value="">{t('Tous')}</option>
          {reference && !references.includes(reference) && <option value={reference}>{reference}</option>}
          {references.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>
      <label htmlFor="lot-pareto-client">{t('Client')}
        <select id="lot-pareto-client" value={client} onChange={(event) => setClient(event.target.value)}>
          <option value="">{t('Tous')}</option>
          {client && !clients.includes(client) && <option value={client}>{client}</option>}
          {clients.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>
      {periodMode === 'period' ? <>
        <label htmlFor="lot-pareto-from">{t('Date de début')}
          <input id="lot-pareto-from" type="date" value={range.from} max={range.to || today}
            aria-invalid={!validRange} aria-describedby={!validRange ? 'lot-pareto-period-error' : undefined}
            onChange={(event) => setPeriod({ ...range, from: event.target.value })} />
        </label>
        <label htmlFor="lot-pareto-to">{t('Date de fin')}
          <input id="lot-pareto-to" type="date" value={range.to} min={range.from} max={monthBounds(today.slice(0, 7)).to}
            aria-invalid={!validRange} aria-describedby={!validRange ? 'lot-pareto-period-error' : undefined}
            onChange={(event) => setPeriod({ ...range, to: event.target.value })} />
        </label>
      </> : <label htmlFor="lot-pareto-date">{t('Date à analyser')}
        <input id="lot-pareto-date" type="date" value={selectedDay} max={monthBounds(today.slice(0, 7)).to}
          onChange={(event) => { setDay(event.target.value); setPeriodMode('day'); }} />
      </label>}
      <div className="defect-mode-toggle" role="group" aria-label={t('Période du Pareto')}>
        <button type="button" aria-pressed={periodMode === 'day'} className={periodMode === 'day' ? 'active' : ''} onClick={() => setPeriodMode('day')}>{t('Jour')}</button>
        <button type="button" aria-pressed={periodMode === 'j1'} className={periodMode === 'j1' ? 'active' : ''} onClick={() => {
          const yesterday = new Date(`${today}T12:00:00`);
          yesterday.setDate(yesterday.getDate() - 1);
          setDay(localDateKey(yesterday)); setPeriodMode('j1');
        }}>{t('J-1')}</button>
        <button type="button" aria-pressed={periodMode === 'cumulative'} className={periodMode === 'cumulative' ? 'active' : ''} onClick={() => setPeriodMode('cumulative')}>{t('Cumul')}</button>
        <button type="button" aria-pressed={periodMode === 'period'} className={periodMode === 'period' ? 'active' : ''} onClick={() => setPeriodMode('period')}>{t('Période')}</button>
      </div>
    </div>
    <p className="lot-chart-rule">{t('Une barre par défaut, pour le département et les dates sélectionnés. Les mentions OK et conforme sont exclues.')}</p>
    {!ready ? <p className="empty-row" role="status">{t(mode === 'loading' ? 'Chargement des données…' : 'Chargement impossible')}</p>
      : !validRange ? <p id="lot-pareto-period-error" className="defect-breakdown-error" role="alert">{t('Choisissez une période valide : la date de fin doit suivre la date de début.')}</p>
      : !data.length ? <p className="empty-row" role="status">{t('Aucun défaut renseigné pour cette sélection.')}</p>
        : <>
          <div className="lot-pareto-chart-scroll">
            <div className="lot-pareto-chart" style={{ minWidth: Math.max(600, data.length * 160 + 120) }}>
              <ResponsiveContainer width="100%" height={360}>
                <ComposedChart data={chartData} margin={{ top: 34, right: 28, bottom: 16, left: 8 }} accessibilityLayer>
                  <CartesianGrid stroke="#e1e8ef" vertical={false} />
                  <XAxis dataKey="defect" interval={0} height={80} tick={<DefectAxisTick />} tickLine={false} />
                  <YAxis yAxisId="defects" allowDecimals={false} domain={[0, (maximum) => Math.max(1, Math.ceil(maximum * 1.15))]} width={55} />
                  <YAxis yAxisId="percent" orientation="right" domain={[0, 100]} ticks={[0, 20, 40, 60, 80, 100]} tickFormatter={percent} width={65} />
                  <Tooltip contentStyle={{ maxWidth: 360, whiteSpace: 'normal', overflowWrap: 'anywhere' }}
                    formatter={(value, name) => [name === t('Cumul (%)') ? percent(value) : Number(value).toLocaleString(locale), name]} />
                  <Legend />
                  <ReferenceLine yAxisId="percent" y={80} stroke="#9baabd" strokeDasharray="5 5" label={{ value: '80 %', position: 'insideTopLeft', fill: '#60738b', fontSize: 11 }} />
                  <Bar yAxisId="defects" dataKey="count" name={t('Nombre de défauts')} fill="#e28212" legendType="none" maxBarSize={64} radius={[4, 4, 0, 0]} isAnimationActive={false}>
                    {data.map((entry) => <Cell key={entry.defect} fill={quantityColor(entry.count)} />)}
                    <LabelList dataKey="count" position="top" fill="#24466e" fontSize={13} fontWeight={700} formatter={barLabel} />
                  </Bar>
                  <Line yAxisId="percent" dataKey="cumulativePercent" name={t('Cumul (%)')} type="linear" stroke="#c42b76" strokeWidth={3} dot={{ r: 4 }} isAnimationActive={false}>
                    {stacked && <LabelList dataKey="cumulativePercent" position="top" offset={12} fill="#c42b76" fontSize={12} formatter={percent} />}
                  </Line>
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
          <p className="lot-chart-rule">{t('Couleurs selon la quantité de défauts :')}{' '}
            <span className="lot-defect-color" style={{ backgroundColor: quantityColor(minimum) }} aria-hidden="true" />{minimum.toLocaleString(locale)}
            {maximum !== minimum && <>{' — '}<span className="lot-defect-color" style={{ backgroundColor: quantityColor(maximum) }} aria-hidden="true" />{maximum.toLocaleString(locale)}</>}
          </p>
          <details className="lot-pareto-details">
            <summary>{t('Voir les données du Pareto')}</summary>
            <div className="lot-table-scroll"><table className="lot-inspections-table">
              <thead><tr><th scope="col">{t('Défaut')}</th><th scope="col">{t('Nombre de défauts')}</th>{stacked && <th scope="col">{t('Part (%)')}</th>}<th scope="col">{t('Cumul (%)')}</th></tr></thead>
              <tbody>{data.map((entry) => <tr key={entry.defect}><th scope="row"><span className="lot-defect-color" style={{ backgroundColor: quantityColor(entry.count) }} aria-hidden="true" />{entry.defect}</th><td>{entry.count.toLocaleString(locale)}</td>{stacked && <td>{percent(total ? entry.count / total * 100 : 0)}</td>}<td>{percent(entry.cumulativePercent)}</td></tr>)}</tbody>
            </table></div>
          </details>
        </>}
  </section>;
}
