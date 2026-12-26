import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, Edit3, FileText, Package, PlusCircle, RefreshCcw, Save, ShieldAlert, X } from 'lucide-react';
import { CartesianGrid, ComposedChart, LabelList, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { localDateKey, monthDates } from './monthly.js';
import { loadLotInspections, lotActions, lotDefectSource, lotSource, lotDailySummary, lotInspectionPayload, lotTotals, lotTrend, parseLotDefects, serializeLotDefects, sameLot, saveLotInspection, transferLocalLots, validateLotInspection } from './lotInspections.js';
import AnomalyReportPage from './AnomalyReportPage.jsx';
import LotDailyHistograms from './LotDailyHistograms.jsx';
import LotDefectPareto from './LotDefectPareto.jsx';
import LotReportIndex from './LotReportIndex.jsx';
import WorkspaceNavigation from './WorkspaceNavigation.jsx';
import { SiteMeetingButton } from './SiteMeetingFrame.jsx';
import { userMessage } from './userMessage.js';
import InstallAppButton from './InstallAppButton.jsx';
import { lotWorkspaces } from './lotWorkspaces.js';

function blankInspection(department, date, context = {}) {
  return { department, inspection_date: date, work_order: '', product_reference: '', client_name: '', lot_number: '',
    lot_qty: '', sample_qty: '', decision: '', defect: '', defect_entries: [{ defect: '', count: '' }], corrective_action: '', inspector_name: '', ...context };
}

export default function LotWorkspacePage({ variant = 'lot', client = null, readOnly = false, view = 'lot', departmentOptions = [], initialDepartment = 'Injection',
  today = localDateKey(), references = [], clients = [], workOrders = [], t = (value) => value, locale = 'fr-FR', downloadReport }) {
  const [analysisDateOverride, setAnalysisDateOverride] = useState(null);
  const [form, setForm] = useState(() => blankInspection(initialDepartment, today));
  const [rows, setRows] = useState([]);
  const [showAllControls, setShowAllControls] = useState(true);
  const [pending, setPending] = useState([]);
  const [mode, setMode] = useState('loading');
  const [reloadCount, setReloadCount] = useState(0);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [transferring, setTransferring] = useState(false);
  const [error, setError] = useState('');
  const [missingFields, setMissingFields] = useState([]);
  const [notice, setNotice] = useState('');
  const [reportLot, setReportLot] = useState(null);
  const lotNumberRef = useRef(null);
  const analysisDate = analysisDateOverride;
  const formatDate = (date) => new Date(`${date}T12:00:00`).toLocaleDateString(locale);
  const busy = saving || transferring || mode === 'loading';
  const canSave = !readOnly && !busy && ['local', 'missing', 'remote'].includes(mode);
  const departments = departmentOptions.length ? departmentOptions : ['Injection', 'Metallisation', 'Assemblage', 'Serigraphie', 'Soudure'];
  const workspace = lotWorkspaces[variant] || lotWorkspaces.lot;
  const isDefect = workspace.defects;
  const source = workspace.source;
  const ControlsContainer = readOnly ? 'section' : 'form';

  useEffect(() => { setReportLot(null); }, [view]);
  useEffect(() => { if (readOnly && reportLot && !reportLot.anomaly_report) setReportLot(null); }, [readOnly, reportLot]);
  useEffect(() => { document.querySelector('.lot-page')?.scrollIntoView?.({ block: 'start' }); }, [view, reportLot?.id]);

  useEffect(() => {
    let cancelled = false;
    setMode('loading');
    setError('');
    loadLotInspections(client, window.localStorage, source).then((result) => {
      if (!cancelled) { setRows(result.rows); setPending(result.pending); setMode(result.mode); setError(result.localError || ''); }
    }).catch((cause) => {
      if (!cancelled) { setMode('error'); setError(cause.message || 'Chargement impossible'); }
    });
    return () => { cancelled = true; };
  }, [client, reloadCount, source]);

  const visibleRows = useMemo(() => rows.filter((row) => row.department === form.department)
    .sort((a, b) => b.inspection_date.localeCompare(a.inspection_date) || String(b.created_at).localeCompare(String(a.created_at))), [rows, form.department]);
  useEffect(() => { setShowAllControls(true); }, [form.department]);
  const displayedControls = showAllControls ? visibleRows : visibleRows.slice(0, 2);
  const totals = useMemo(() => lotTotals(visibleRows), [visibleRows]);
  const trend = useMemo(() => lotTrend(visibleRows), [visibleRows]);
  const dailySummary = useMemo(() => lotDailySummary(rows, analysisDate, form.department), [rows, analysisDate, form.department]);
  const clientSuggestions = [...new Set([...clients, ...rows.map((row) => row.client_name)].filter(Boolean))].sort();
  const update = (field, value) => setForm((current) => ({ ...current, [field]: value }));
  const updateDefect = (index, field, value) => setForm((current) => ({ ...current,
    defect_entries: current.defect_entries.map((entry, position) => position === index ? { ...entry, [field]: value } : entry) }));

  function newInspection() {
    setForm(blankInspection(form.department, today));
    setEditingId(null); setMissingFields([]); setError(''); setNotice('');
  }

  async function saveInspection(event, openReport = false) {
    event.preventDefault();
    if (!canSave) return;
    let draft;
    try { draft = { ...form, defect: serializeLotDefects(form.defect_entries) }; }
    catch (cause) { setError(cause.message); setMissingFields([]); setNotice(''); return; }
    const invalid = validateLotInspection(draft);
    setMissingFields(invalid); setError(''); setNotice('');
    if (invalid.length) return;
    if (rows.some((row) => row.id !== editingId && sameLot(row, form))) {
      setError('Ce lot existe déjà à cette date pour cet OF et cette référence. Modifiez le contrôle existant.'); return;
    }
    setSaving(true);
    try {
      const payload = lotInspectionPayload(draft, rows.find((row) => row.id === editingId));
      const saved = await saveLotInspection(client, mode, payload, window.localStorage, source);
      if (!saved) throw new Error('Enregistrement impossible');
      setRows((current) => [saved, ...current.filter((row) => row.id !== saved.id)]);
      setEditingId(null);
      setForm(blankInspection(form.department, form.inspection_date, { work_order: form.work_order, product_reference: form.product_reference,
        client_name: form.client_name, inspector_name: form.inspector_name }));
      setNotice('Contrôle enregistré.');
      if (openReport && !isDefect) setReportLot(saved);
    } catch (cause) {
      setError(cause.code === '23505' ? 'Ce lot existe déjà à cette date pour cet OF et cette référence. Modifiez le contrôle existant.' : cause.message);
    } finally { setSaving(false); }
  }

  function editInspection(row) {
    const entries = parseLotDefects(row.defect);
    setForm({ ...row, defect: row.defect || '', defect_entries: entries.length ? entries : [{ defect: row.defect || '', count: '' }], corrective_action: row.corrective_action || '' });
    setEditingId(row.id); setMissingFields([]); setError(''); setNotice('');
    lotNumberRef.current?.focus();
    lotNumberRef.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }

  async function transferInspections() {
    if (readOnly || busy || mode !== 'remote') return;
    setTransferring(true); setError(''); setNotice('');
    try {
      const saved = await transferLocalLots(client, pending, window.localStorage, source);
      setRows((current) => [...saved, ...current.filter((row) => !saved.some((item) => item.id === row.id))]);
      setPending([]); setNotice('Les contrôles ont été transférés.');
    } catch (cause) { setError(cause.message); } finally { setTransferring(false); }
  }

  if (reportLot) return <AnomalyReportPage lot={reportLot} client={client} mode={mode} readOnly={readOnly} source={source} workspaceLabel={workspace.label} sourceView={view === 'reports' ? workspace.reportKey : variant} t={t} locale={locale}
    downloadReport={downloadReport}
    onBack={() => setReportLot(null)} onSaved={(saved) => { setRows((current) => current.map((row) => row.id === saved.id ? saved : row)); setReportLot(saved); }} />;

  return <main className="lot-page">
    <header className="lot-page-header">
      <div className="lot-heading"><span className="lot-brand"><Package size={20} />{workspace.label}</span><div><h1>{t(view === 'reports' ? 'Rapports d’anomalie' : workspace.title)}</h1><p>{t(view === 'reports' ? readOnly ? 'Consultez tous les rapports d’anomalie.' : 'Retrouvez les rapports enregistrés et les lots NOK à documenter.' : isDefect ? 'Suivi des défauts et de leurs quantités par département.' : 'Suivi des décisions et des quantités par département.')}</p></div></div>
      <div className="workspace-header-actions"><a href="#"><ArrowLeft size={18} />{t('Retour au tableau de bord')}</a>{!readOnly && <InstallAppButton t={t} />}<SiteMeetingButton /></div>
      <WorkspaceNavigation current={view === 'reports' ? workspace.reportKey : variant} t={t} />
    </header>

    <section className="lot-toolbar" aria-label={t('Gestion des contrôles de lots')}>
      <strong>{t('Tout l’historique')}</strong>
      {['loading', 'error'].includes(mode) && <span role="status">{t(mode === 'loading' ? 'Chargement des données…' : 'Chargement impossible')}</span>}
      <button type="button" disabled={busy} onClick={() => setReloadCount((value) => value + 1)}><RefreshCcw size={16} />{t('Actualiser')}</button>
      {!readOnly && pending.length > 0 && mode === 'remote' && <button className="lot-transfer-button" type="button" disabled={busy} onClick={transferInspections}>{t('Transférer {count} contrôle(s) local(aux)', { count: pending.length })}</button>}
      {!readOnly && ['local', 'missing'].includes(mode) && <p className="lot-storage-help">{t('Ces contrôles sont conservés sur cet appareil.')}</p>}
    </section>

    {view === 'reports' ? <LotReportIndex rows={visibleRows} department={form.department} departments={departments} onDepartmentChange={(value) => update('department', value)} onOpen={setReportLot}
      readOnly={readOnly} loading={mode === 'loading'} error={mode === 'error' ? t('Chargement impossible') : t(userMessage(error))} t={t} locale={locale} /> : <>
    <LotDailyHistograms summary={dailySummary} date={analysisDate} today={today} department={form.department} mode={mode} t={t} locale={locale}
      departments={departments} onDepartmentChange={(value) => update('department', value)} departmentDisabled={busy}
      onDateChange={(date) => {
        if (!/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(date) || date > today || !monthDates(date.slice(0, 7)).includes(date)) return;
        setAnalysisDateOverride(date);
      }}
      onToday={() => setAnalysisDateOverride(today)} onAll={() => setAnalysisDateOverride(null)} />

    <ControlsContainer className="lot-entry-panel" onSubmit={readOnly ? undefined : saveInspection} noValidate={readOnly ? undefined : true}>
      {!readOnly && <div className="lot-section-heading"><h2>{t(editingId ? 'Modifier le contrôle' : 'Nouveau contrôle')}</h2>{editingId && <button type="button" disabled={busy} onClick={newInspection}><PlusCircle size={16} />{t('Nouveau contrôle')}</button>}</div>}
      <fieldset disabled={!canSave && !readOnly} className="lot-context-fields">
        <label>{t('Departement')}<select id="lot-department" value={form.department} onChange={(event) => update('department', event.target.value)}>{departments.map((department) => <option value={department} key={department}>{t(department)}</option>)}</select></label>
        {!readOnly && <><label>{t('OF / Bon')}<input id="lot-work-order" list="lot-work-orders" value={form.work_order} onChange={(event) => update('work_order', event.target.value)} /></label>
        <label>{t('Date')}<input id="lot-date" type="date" max={today} value={form.inspection_date} onChange={(event) => update('inspection_date', event.target.value)} /></label>
        <label>{t('Reference produit')}<input id="lot-reference" list="lot-references" value={form.product_reference} onChange={(event) => update('product_reference', event.target.value)} /></label>
        <label>{t('Client')}<input id="lot-client" list="lot-clients" value={form.client_name} onChange={(event) => update('client_name', event.target.value)} /></label></>}
      </fieldset>
      <datalist id="lot-work-orders">{[...new Set(workOrders)].filter(Boolean).map((value) => <option key={value} value={value} />)}</datalist>
      <datalist id="lot-references">{[...new Set(references)].filter(Boolean).map((value) => <option key={value} value={value} />)}</datalist>
      <datalist id="lot-clients">{clientSuggestions.map((value) => <option key={value} value={value} />)}</datalist>
      <div className="lot-table-scroll">
        <table className="lot-inspections-table">
          <thead><tr>{['Numéro de lot', 'Quantité du lot', 'Échantillonnage', 'Décision', 'Défaut', 'Action', 'Nom du qualiticien', 'Actions'].map((label) => <th key={label} scope="col">{t(label)}</th>)}</tr></thead>
          <tbody>
            {!readOnly && <tr className="lot-entry-row">
              <td><input ref={lotNumberRef} id="lot-number" aria-label={t('Numéro de lot')} value={form.lot_number} disabled={!canSave} onChange={(event) => update('lot_number', event.target.value)} /></td>
              <td><input id="lot-quantity" aria-label={t('Quantité du lot')} type="number" min="1" step="1" max="2147483647" value={form.lot_qty} disabled={!canSave} onChange={(event) => update('lot_qty', event.target.value)} /></td>
              <td><input id="lot-sample" aria-label={t('Échantillonnage')} type="number" min="1" step="1" max={form.lot_qty || undefined} value={form.sample_qty} disabled={!canSave} onChange={(event) => update('sample_qty', event.target.value)} /></td>
              <td><select id="lot-decision" aria-label={t('Décision')} className={`lot-decision-select ${form.decision === 'OK' ? 'lot-is-ok' : form.decision === 'NOK' ? 'lot-is-nok' : ''}`} value={form.decision} disabled={!canSave} onChange={(event) => setForm({ ...form, decision: event.target.value, corrective_action: event.target.value === 'NOK' ? form.corrective_action : '' })}><option value="">{t('Choisir')}</option><option value="OK">{t('OK')}</option><option value="NOK">{t('NOK')}</option></select></td>
              <td><div className="lot-defect-editor">
                <div className="lot-defect-labels"><span>{t('Défaut')}</span><span>{t('Quantité du défaut')}</span></div>
                {form.defect_entries.map((entry, index) => <div className="lot-defect-entry" key={index}>
                  <input id={index === 0 ? 'lot-defect' : `lot-defect-${index}`} aria-label={t('Défaut {number}', { number: index + 1 })} value={entry.defect} disabled={!canSave || !form.decision} placeholder={t('Défaut constaté')} onChange={(event) => updateDefect(index, 'defect', event.target.value)} />
                  <input id={`lot-defect-count-${index}`} aria-label={t('Quantité du défaut {number}', { number: index + 1 })} type="number" min="1" step="1" max="9007199254740991" value={entry.count} disabled={!canSave || !form.decision} onChange={(event) => updateDefect(index, 'count', event.target.value)} />
                  <button type="button" className="icon-only" aria-label={t('Supprimer le défaut {number}', { number: index + 1 })} disabled={!canSave || !form.decision} onClick={() => setForm((current) => ({ ...current, defect_entries: current.defect_entries.length === 1 ? [{ defect: '', count: '' }] : current.defect_entries.filter((_, position) => position !== index) }))}><X size={14} /></button>
                </div>)}
                <button type="button" className="lot-add-defect" disabled={!canSave || !form.decision} onClick={() => setForm((current) => ({ ...current, defect_entries: [...current.defect_entries, { defect: '', count: '' }] }))}><PlusCircle size={14} />{t('Ajouter un defaut')}</button>
              </div></td>
              <td><select id="lot-action" aria-label={t('Action')} value={form.corrective_action} disabled={!canSave || form.decision !== 'NOK'} onChange={(event) => update('corrective_action', event.target.value)}><option value="">{form.decision === 'NOK' ? t('Choisir') : '—'}</option>{lotActions.map((action) => <option key={action} value={action}>{t(action)}</option>)}</select></td>
              <td><input id="lot-inspector" aria-label={t('Nom du qualiticien')} value={form.inspector_name} disabled={!canSave} onChange={(event) => update('inspector_name', event.target.value)} /></td>
              <td><div className="lot-draft-actions"><span className="lot-draft-marker">{t(editingId ? 'Modification' : 'Saisie')}</span>{!isDefect && form.decision === 'NOK' && <button className="lot-anomaly-button" type="button" disabled={!canSave} onClick={(event) => saveInspection(event, true)}><FileText size={15} />{t('Rapport d’anomalie')}</button>}</div></td>
            </tr>}
            {displayedControls.map((row) => <tr key={row.id} className={row.id === editingId ? 'lot-editing-row' : ''}>
              <td><strong>{row.lot_number}</strong><small className="lot-row-context">{formatDate(row.inspection_date)} · {row.work_order}<br />{row.product_reference} · {row.client_name}</small></td>
              <td>{row.lot_qty.toLocaleString(locale)}</td><td>{row.sample_qty.toLocaleString(locale)}</td>
              <td><span className={`lot-decision-badge ${row.decision === 'OK' ? 'lot-is-ok' : 'lot-is-nok'}`}>{row.decision === 'OK' ? <CheckCircle2 size={15} /> : <ShieldAlert size={15} />}{row.decision}</span></td>
              <td>{parseLotDefects(row.defect).length ? <dl className="lot-defect-values">{parseLotDefects(row.defect).map((entry, index) => <div key={index}><dt>{entry.defect}</dt><dd aria-label={t('Quantité du défaut')}>{entry.count.toLocaleString(locale)}</dd></div>)}</dl> : row.defect || '—'}</td><td>{row.corrective_action ? t(row.corrective_action) : '—'}</td><td>{row.inspector_name}</td>
              <td><div className="lot-row-actions">{!readOnly && <button type="button" className="icon-only" disabled={!canSave} onClick={() => editInspection(row)} aria-label={t('Modifier le lot {lot}', { lot: row.lot_number })}><Edit3 size={17} /></button>}
                {!isDefect && ((!readOnly && row.decision === 'NOK') || row.anomaly_report) && <button type="button" className="lot-anomaly-button" disabled={busy || mode === 'error'} onClick={() => setReportLot(row)}><FileText size={15} />{t('Rapport d’anomalie')}</button>}
              </div></td>
            </tr>)}
            {!visibleRows.length && <tr><td colSpan="8" className="empty-row">{t('Aucun lot contrôlé pour ce département.')}</td></tr>}
          </tbody>
        </table>
      </div>
      {visibleRows.length > 2 && <div className="incomplete-actions">
        <button type="button" aria-expanded={showAllControls} onClick={() => setShowAllControls((current) => !current)}>
          {showAllControls ? t('Afficher les 2 derniers contrôles') : t('Afficher la suite ({count})', { count: (visibleRows.length - 2).toLocaleString(locale) })}
        </button>
      </div>}
      {!readOnly && <><div className="lot-entry-footer"><p>{t('L’action et le défaut sont obligatoires uniquement pour une décision NOK.')}</p><div>{editingId && <button type="button" disabled={busy} onClick={newInspection}>{t('Annuler')}</button>}<button className="lot-save-button" type="submit" disabled={!canSave}><Save size={17} />{t(saving ? 'Enregistrement…' : 'Enregistrer le contrôle')}</button></div></div>
      {missingFields.length > 0 && <div className="lot-feedback lot-feedback-error" role="alert"><strong>{t('Champs à vérifier')}</strong><ul>{missingFields.map((field) => <li key={field}>{t(field)}</li>)}</ul></div>}
      {notice && <p className="lot-feedback lot-feedback-success" role="status">{t(notice)}</p>}</>}
      {error && <p className="lot-feedback lot-feedback-error" role="alert">{t(userMessage(error))}</p>}
    </ControlsContainer>

    {!isDefect && <>
    <section className="lot-analysis lot-blocking-analysis" aria-labelledby="lot-blocking-title">
      <div className="lot-section-heading lot-blocking-heading">
        <div><h2 id="lot-blocking-title">{t('Évolution des blocages')} — {t(form.department)}</h2><p>{t('Tout l’historique')}</p></div>
        {!['loading', 'error'].includes(mode) && <dl className="lot-blocking-total"><dt>{t('Quantité bloquée')}</dt><dd>{totals.blocked.toLocaleString(locale)}</dd></dl>}
      </div>
      <p className="lot-chart-rule">{t('Quantité des lots NOK par date de contrôle, sur tout l’historique.')}</p>
      {mode === 'loading' || mode === 'error' ? <p className="empty-row" role="status">{t(mode === 'loading' ? 'Chargement des données…' : 'Chargement impossible')}</p> : <>
        <div className="lot-blocking-chart-scroll">
          <div className="lot-blocking-chart">
            <ResponsiveContainer width="100%" height={300}>
              <ComposedChart data={trend} margin={{ top: 28, right: 24, bottom: 12, left: 8 }}>
                <CartesianGrid stroke="#e1e8ef" vertical={false} />
                <XAxis dataKey="date" minTickGap={28} tickFormatter={formatDate} tick={{ fontSize: 11 }} tickLine={false} />
                <YAxis allowDecimals={false} domain={[0, (maximum) => Math.max(1, Math.ceil(maximum * 1.15))]} tickFormatter={(value) => Number(value).toLocaleString(locale)} width={72} />
                <Tooltip labelFormatter={formatDate} formatter={(value, name) => [Number(value).toLocaleString(locale), name]} />
                <Line dataKey="blocked" name={t('Quantité bloquée')} type="linear" stroke="#dc3545" strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 6 }} isAnimationActive={false}>
                  <LabelList dataKey="blocked" position="top" formatter={(value) => value > 0 ? Number(value).toLocaleString(locale) : ''} fill="#b02435" fontSize={11} />
                </Line>
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
        {totals.blocked === 0 && <p className="lot-blocking-empty">{t('Aucun lot bloqué pour ce département.')}</p>}
      </>}
    </section>

    <section className="lot-analysis" aria-labelledby="lot-analysis-title">
      <div className="lot-section-heading"><div><h2 id="lot-analysis-title">{t('Évolution des quantités')} — {t(form.department)}</h2><p>{t('Tout l’historique')}</p></div></div>
      <div className="lot-statistics">
        <div><span>{t('Lots contrôlés')}</span><strong>{visibleRows.length.toLocaleString(locale)}</strong></div>
        <div><span>{t('Quantité contrôlée')}</span><strong>{totals.controlled.toLocaleString(locale)}</strong></div>
        <div className="lot-stat-ok"><span>{t('Quantité conforme')}</span><strong>{totals.conforming.toLocaleString(locale)}</strong></div>
        <div className="lot-stat-nok"><span>{t('Quantité bloquée')}</span><strong>{totals.blocked.toLocaleString(locale)}</strong></div>
      </div>
      <p className="lot-chart-rule">{t('Un lot OK est entièrement conforme ; un lot NOK est entièrement bloqué. L’échantillonnage est suivi séparément.')}</p>
      {mode === 'loading' || mode === 'error' ? <p className="empty-row">{t(mode === 'loading' ? 'Chargement des données…' : 'Chargement impossible')}</p> : <ResponsiveContainer width="100%" height={320}>
        <ComposedChart data={trend} margin={{ top: 20, right: 24, bottom: 12, left: 8 }}>
          <CartesianGrid stroke="#e1e8ef" vertical={false} />
          <XAxis dataKey="date" minTickGap={28} tickFormatter={formatDate} />
          <YAxis allowDecimals={false} domain={[0, 'auto']} tickFormatter={(value) => Number(value).toLocaleString(locale)} />
          <Tooltip labelFormatter={formatDate} formatter={(value, name) => [Number(value).toLocaleString(locale), name]} />
          <Legend />
          <Line dataKey="controlled" name={t('Quantité contrôlée')} type="linear" stroke="#2462a0" strokeWidth={3} dot={{ r: 3 }} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>}
    </section>
    </>}
    <LotDefectPareto stacked={isDefect} rows={rows} department={form.department} departmentOptions={departments} allHistory today={today} mode={mode} t={t} locale={locale} />
    </>}
  </main>;
}
