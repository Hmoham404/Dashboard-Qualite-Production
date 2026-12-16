import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Edit3, PlusCircle, RefreshCcw, Sunrise, Trash2, X } from 'lucide-react';
import { localDateKey } from './monthly.js';
import { deleteMorningAction, groupMorningActions, loadMorningActions, morningMigrationMessage, morningStatusLabels, morningStatuses,
  newMorningAction, nextActionNumber, noZoneLabel, saveMorningAction, summarizeMorningActions, validateMorningAction } from './morningRounds.js';
import WorkspaceNavigation from './WorkspaceNavigation.jsx';
import { SiteMeetingButton } from './SiteMeetingFrame.jsx';
import InstallAppButton from './InstallAppButton.jsx';
import { userMessage } from './userMessage.js';

const zoneOf = (row) => row.zone || noZoneLabel;

function ProgressBar({ percent, label }) {
  return <div className="morning-bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent ?? 0}>
    <span style={{ width: `${percent ?? 0}%` }} />
  </div>;
}

const matchesStatus = (row, status, today) => !status || (status === 'overdue' ? row.status !== 'closed' && row.due_date && row.due_date < today : row.status === status);

function StatusListDialog({ status, rows, today, onClose, t, locale }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  const label = status === 'overdue' ? 'En retard' : morningStatusLabels[status];
  const formatDate = (date) => new Date(`${date}T12:00:00`).toLocaleDateString(locale);
  return <dialog ref={ref} className="sorting-dialog morning-list-dialog" aria-labelledby="morning-list-title" onCancel={(event) => { event.preventDefault(); onClose(); }}
    onClick={(event) => { if (event.target === ref.current) onClose(); }}>
    <header><div><p>{t('Tournée Matinale')}</p><h2 id="morning-list-title">{t(label)} — {rows.length.toLocaleString(locale)}</h2></div>
      <button type="button" className="icon-only" aria-label={t('Fermer')} onClick={onClose}><X size={20} /></button></header>
    <div className="morning-list-scroll"><table className="sorting-operations-table morning-table">
      <thead><tr>{['N°', 'Mois', 'Zone', 'Action / tâche', 'Responsable', 'Échéance'].map((name) => <th scope="col" key={name}>{t(name)}</th>)}</tr></thead>
      <tbody>{rows.map((row) => <tr key={row.id}><td>{row.action_no ?? '—'}</td><td>{row.month}</td><td>{row.zone || '—'}</td><td className="morning-task">{row.task}</td><td>{row.owner || '—'}</td>
        <td className={row.status !== 'closed' && row.due_date && row.due_date < today ? 'morning-late' : undefined}>{row.due_date ? formatDate(row.due_date) : row.due_note || '—'}</td></tr>)}
        {!rows.length && <tr><td colSpan="6" className="empty-row">{t('Aucune action pour ces filtres.')}</td></tr>}</tbody>
    </table></div>
    <footer><button type="button" className="primary" onClick={onClose}>{t('Fermer')}</button></footer>
  </dialog>;
}

function ActionDialog({ draft, setDraft, existing, zones, nextNumber, onSave, onClose, saving, error, t }) {
  const ref = useRef(null);
  const [invalid, setInvalid] = useState([]);
  const [otherZone, setOtherZone] = useState(Boolean(draft.zone && !zones.includes(draft.zone)));
  const update = (key, value) => setDraft((current) => ({ ...current, [key]: value }));
  const changeMonth = (value) => setDraft((current) => ({ ...current, month: value, ...(existing || !/^\d{4}-\d{2}$/.test(value) ? {} : { action_no: nextNumber(value) }) }));
  useEffect(() => { ref.current.showModal(); }, []);
  function submit(event) {
    event.preventDefault();
    const fields = validateMorningAction(draft);
    setInvalid(fields);
    if (!fields.length) onSave(draft, existing);
  }
  return <dialog ref={ref} className="sorting-dialog morning-dialog" aria-labelledby="morning-dialog-title"
    onCancel={(event) => { event.preventDefault(); if (!saving) onClose(); }}>
    <form className="sorting-operation-form" onSubmit={submit} noValidate>
      <header><div><p>{t('Tournée Matinale')}</p><h2 id="morning-dialog-title">{t(existing ? 'Modifier l’action' : 'Ajouter une action')}</h2></div>
        <button type="button" className="icon-only" disabled={saving} aria-label={t('Fermer')} onClick={onClose}><X size={18} /></button></header>
      <fieldset disabled={saving} className="sorting-form-grid">
        <label>{t('Mois')}<input type="month" value={draft.month} onChange={(event) => changeMonth(event.target.value)} required /></label>
        <label>{t('N°')}<input type="number" value={draft.action_no ?? ''} readOnly aria-readonly="true" title={t('Numéro attribué automatiquement')} /></label>
        <label>{t('Date d’ouverture')}<input type="date" value={draft.open_date || ''} onChange={(event) => update('open_date', event.target.value)} /></label>
        <label>{t('Zone')}<select value={otherZone ? '__new__' : draft.zone || ''} onChange={(event) => { if (event.target.value === '__new__') { setOtherZone(true); update('zone', ''); } else { setOtherZone(false); update('zone', event.target.value); } }}>
          <option value="">{t('Choisir une zone')}</option>{zones.map((zone) => <option key={zone} value={zone}>{zone}</option>)}<option value="__new__">{t('Autre zone…')}</option></select></label>
        {otherZone && <label>{t('Nouvelle zone')}<input value={draft.zone || ''} onChange={(event) => update('zone', event.target.value)} autoFocus /></label>}
        <label className="morning-wide">{t('Action / tâche')}<textarea rows="3" value={draft.task} onChange={(event) => update('task', event.target.value)} required /></label>
        <label>{t('Responsable')}<input value={draft.owner || ''} onChange={(event) => update('owner', event.target.value)} /></label>
        <label>{t('Échéance')}<input type="date" value={draft.due_date || ''} onChange={(event) => update('due_date', event.target.value)} /></label>
        <label>{t('Précision d’échéance')}<input value={draft.due_note || ''} onChange={(event) => update('due_note', event.target.value)} /></label>
        <label>{t('Statut')}<select value={draft.status} onChange={(event) => update('status', event.target.value)}>{morningStatuses.map((status) => <option key={status} value={status}>{t(morningStatusLabels[status])}</option>)}</select></label>
      </fieldset>
      {invalid.length > 0 && <div role="alert" className="complaint-error">{t('Champs à vérifier')}<ul>{invalid.map((field) => <li key={field}>{t(field)}</li>)}</ul></div>}
      {error && <p role="alert" className="complaint-error">{t(userMessage(error))}</p>}
      <footer><button type="button" disabled={saving} onClick={onClose}>{t('Annuler')}</button><button type="submit" className="primary" disabled={saving}>{t(saving ? 'Enregistrement…' : 'Enregistrer')}</button></footer>
    </form>
  </dialog>;
}

export default function MorningRoundPage({ client = null, readOnly = false, today = localDateKey(), t = (value) => value, locale = 'fr-FR' }) {
  const [rows, setRows] = useState([]);
  const [mode, setMode] = useState('loading');
  const [reloadCount, setReloadCount] = useState(0);
  const [error, setError] = useState('');
  const [month, setMonth] = useState('');
  const [zone, setZone] = useState('');
  const [status, setStatus] = useState('');
  const [draft, setDraft] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [listStatus, setListStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const canWrite = !readOnly && ['local', 'remote', 'missing'].includes(mode) && !saving;
  const formatDate = (date) => new Date(`${date}T12:00:00`).toLocaleDateString(locale);
  const monthName = (value) => new Date(`${value}-01T12:00:00`).toLocaleDateString(locale, { month: 'long', year: 'numeric' });

  useEffect(() => {
    let active = true;
    setMode('loading'); setError('');
    loadMorningActions(client, window.localStorage)
      .then((result) => { if (active) { setRows(result.rows); setMode(result.mode); } })
      .catch((cause) => { if (active) { setError(cause.message); setMode('error'); } });
    return () => { active = false; };
  }, [client, reloadCount]);

  const months = useMemo(() => [...new Set(rows.map((row) => row.month))].sort().reverse(), [rows]);
  const zones = useMemo(() => [...new Set(rows.map(zoneOf))].sort((a, b) => a.localeCompare(b, 'fr')), [rows]);
  const scoped = useMemo(() => rows.filter((row) => (!month || row.month === month) && (!zone || zoneOf(row) === zone)), [rows, month, zone]);
  const summary = useMemo(() => summarizeMorningActions(scoped, today), [scoped, today]);
  const byMonth = useMemo(() => groupMorningActions(rows.filter((row) => !zone || zoneOf(row) === zone), (row) => row.month, today).sort((a, b) => b.key.localeCompare(a.key)), [rows, zone, today]);
  const byZone = useMemo(() => groupMorningActions(scoped, zoneOf, today).sort((a, b) => b.total - a.total || a.key.localeCompare(b.key, 'fr')), [scoped, today]);
  const visible = useMemo(() => scoped.filter((row) => matchesStatus(row, status, today))
    .sort((a, b) => b.month.localeCompare(a.month) || (Number(a.action_no) || 0) - (Number(b.action_no) || 0) || String(a.created_at || '').localeCompare(String(b.created_at || ''))), [scoped, status, today]);
  const openList = setListStatus;
  const listRows = useMemo(() => listStatus ? scoped.filter((row) => matchesStatus(row, listStatus, today)).sort((a, b) => b.month.localeCompare(a.month) || (Number(a.action_no) || 0) - (Number(b.action_no) || 0)) : [], [scoped, listStatus, today]);
  const displayed = showAll ? visible : visible.slice(0, 5);
  useEffect(() => { setShowAll(false); }, [month, zone, status]);
  const percentText = (value) => value == null ? '—' : `${value.toLocaleString(locale, { maximumFractionDigits: 1 })} %`;

  async function save(form, existing) {
    setSaving(true); setDialogError('');
    try {
      const saved = await saveMorningAction(client, mode, form, existing, window.localStorage);
      setRows((current) => [saved, ...current.filter((row) => row.id !== saved.id)]);
      setDraft(null);
    } catch (cause) { setDialogError(cause.message || 'Enregistrement impossible'); } finally { setSaving(false); }
  }
  async function changeStatus(row, next) {
    if (!canWrite || next === row.status) return;
    setSaving(true); setError('');
    try {
      const saved = await saveMorningAction(client, mode, { ...row, status: next }, row, window.localStorage);
      setRows((current) => current.map((item) => item.id === saved.id ? saved : item));
    } catch (cause) { setError(cause.message || 'Enregistrement impossible'); } finally { setSaving(false); }
  }
  async function remove(row) {
    if (!canWrite || !window.confirm(t('Supprimer cette action ?'))) return;
    setSaving(true); setError('');
    try {
      await deleteMorningAction(client, mode, row.id, window.localStorage);
      setRows((current) => current.filter((item) => item.id !== row.id));
    } catch (cause) { setError(cause.message || 'Suppression impossible'); } finally { setSaving(false); }
  }

  return <main className="lot-page morning-page">
    <header className="lot-page-header">
      <div className="lot-heading"><span className="lot-brand morning-brand"><Sunrise size={20} />TM</span><div><h1>{t('Tournée Matinale')}</h1><p>{t('Suivi des actions issues de la réunion de tournée matinale des ateliers.')}</p></div></div>
      <div className="workspace-header-actions"><a href="#"><ArrowLeft size={18} />{t('Retour au tableau de bord')}</a>{!readOnly && <InstallAppButton t={t} />}<SiteMeetingButton /></div>
      <WorkspaceNavigation current="morning" t={t} />
    </header>

    <section className="lot-toolbar" aria-label={t('Filtres de la Tournée Matinale')}>
      <label>{t('Mois')}<select value={month} onChange={(event) => setMonth(event.target.value)}><option value="">{t('Tous les mois')}</option>{months.map((value) => <option key={value} value={value}>{monthName(value)}</option>)}</select></label>
      <label>{t('Zone')}<select value={zone} onChange={(event) => setZone(event.target.value)}><option value="">{t('Toutes les zones')}</option>{zones.map((value) => <option key={value} value={value}>{value === noZoneLabel ? t(value) : value}</option>)}</select></label>
      <label>{t('Statut')}<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">{t('Tous les statuts')}</option>{morningStatuses.map((value) => <option key={value} value={value}>{t(morningStatusLabels[value])}</option>)}<option value="overdue">{t('En retard')}</option></select></label>
      <button type="button" disabled={mode === 'loading'} onClick={() => setReloadCount((value) => value + 1)}><RefreshCcw size={16} />{t('Actualiser')}</button>
      {!readOnly && <button type="button" className="primary" disabled={!canWrite} onClick={() => { setDialogError(''); const target = month || today.slice(0, 7); setDraft(newMorningAction(target, { action_no: nextActionNumber(rows, target), zone: zone === noZoneLabel ? '' : zone })); }}><PlusCircle size={17} />{t('Ajouter une action')}</button>}
    </section>
    {mode === 'loading' && <p role="status">{t('Chargement des données…')}</p>}
    {mode === 'error' && <p role="alert" className="complaint-error">{t('Chargement impossible')} {t(userMessage(error))}</p>}
    {mode === 'missing' && <p role="status" className="lot-storage-help">{t(morningMigrationMessage)}</p>}
    {mode === 'local' && !readOnly && <p className="lot-storage-help">{t('Ces actions sont conservées sur cet appareil.')}</p>}
    {error && mode !== 'error' && <p role="alert" className="complaint-error">{t(userMessage(error))}</p>}

    {!['loading', 'error'].includes(mode) && <>
      <section className="morning-hero" aria-labelledby="morning-progress-title">
        <div className="morning-hero-rate"><div className="morning-ring" style={{ '--p': summary.percent ?? 0 }}><strong>{percentText(summary.percent)}</strong></div>
          <div><h2 id="morning-progress-title">{t('Taux d’avancement')}</h2><span>{t('{closed} action(s) clôturée(s) sur {total}', { closed: summary.closed, total: summary.total })}</span></div></div>
        <div className="morning-hero-detail">
          <ProgressBar percent={summary.percent} label={t('Taux d’avancement')} />
          <dl className="morning-counters">
            {[['closed', 'is-closed', 'Clôturées', summary.closed], ['on going', 'is-going', 'En cours', summary.onGoing], ['planned', 'is-planned', 'Planifiées', summary.planned], ['overdue', 'is-late', 'En retard', summary.overdue]].map(([value, className, label, count]) =>
              <div className={className} key={value}><button type="button" aria-haspopup="dialog" title={t('Afficher la liste')} onClick={() => openList(value)}><dt>{t(label)}</dt><dd>{count}</dd></button></div>)}
          </dl>
        </div>
      </section>

      <div className="morning-grid">
        <section className="morning-card" aria-labelledby="morning-months-title"><h2 id="morning-months-title">{t('Avancement par mois')}</h2>
          {byMonth.map((item) => <div className="morning-row" key={item.key}><span>{monthName(item.key)}</span><ProgressBar percent={item.percent} label={monthName(item.key)} /><strong>{percentText(item.percent)}</strong><small>{item.closed}/{item.total}</small></div>)}
          {!byMonth.length && <p className="empty-row">{t('Aucune action enregistrée.')}</p>}
        </section>
        <section className="morning-card" aria-labelledby="morning-zones-title"><h2 id="morning-zones-title">{t('Avancement par zone')}</h2>
          {byZone.map((item) => <div className="morning-row" key={item.key}><span>{item.key === noZoneLabel ? t(item.key) : item.key}</span><ProgressBar percent={item.percent} label={item.key} /><strong>{percentText(item.percent)}</strong><small>{item.closed}/{item.total}</small></div>)}
          {!byZone.length && <p className="empty-row">{t('Aucune action enregistrée.')}</p>}
        </section>
      </div>

      <section className="morning-card" aria-labelledby="morning-table-title"><h2 id="morning-table-title">{t('Plan d’actions')}</h2>
        <div className="sorting-table-scroll"><table className="sorting-operations-table morning-table">
          <thead><tr>{['N°', 'Date d’ouverture', 'Zone', 'Action / tâche', 'Responsable', 'Échéance', 'Statut'].map((label) => <th scope="col" key={label}>{t(label)}</th>)}{!readOnly && <th scope="col">{t('Actions')}</th>}</tr></thead>
          <tbody>{displayed.map((row) => {
            const late = row.status !== 'closed' && row.due_date && row.due_date < today;
            return <tr key={row.id} className={row.status === 'closed' ? 'morning-closed' : undefined}>
              <td>{row.action_no ?? '—'}</td><td>{row.open_date ? formatDate(row.open_date) : '—'}</td><td>{row.zone || '—'}</td><td className="morning-task">{row.task}</td><td>{row.owner || '—'}</td>
              <td className={late ? 'morning-late' : undefined}>{row.due_date ? formatDate(row.due_date) : row.due_note || '—'}</td>
              <td>{readOnly ? <span className={`morning-status status-${row.status.replace(' ', '-')}`}>{t(morningStatusLabels[row.status])}</span>
                : <select className={`morning-status status-${row.status.replace(' ', '-')}`} aria-label={t('Statut')} value={row.status} disabled={!canWrite} onChange={(event) => changeStatus(row, event.target.value)}>{morningStatuses.map((value) => <option key={value} value={value}>{t(morningStatusLabels[value])}</option>)}</select>}</td>
              {!readOnly && <td><button type="button" disabled={!canWrite} aria-label={t('Modifier l’action')} onClick={() => { setDialogError(''); setDraft({ ...row }); }}><Edit3 size={16} /></button> <button type="button" disabled={!canWrite} aria-label={t('Supprimer')} onClick={() => remove(row)}><Trash2 size={16} /></button></td>}
            </tr>;
          })}{!visible.length && <tr><td colSpan={readOnly ? 7 : 8} className="empty-row">{t('Aucune action pour ces filtres.')}</td></tr>}</tbody>
        </table></div>
        {visible.length > 5 && <div className="incomplete-actions"><button type="button" aria-expanded={showAll} onClick={() => setShowAll((value) => !value)}>
          {showAll ? t('Réduire aux 5 premières actions') : t('Afficher tout ({count})', { count: visible.length.toLocaleString(locale) })}</button></div>}
      </section>
    </>}
    {listStatus && <StatusListDialog status={listStatus} rows={listRows} today={today} onClose={() => setListStatus('')} t={t} locale={locale} />}
    {!readOnly && draft && <ActionDialog draft={draft} setDraft={setDraft} existing={rows.find((row) => row.id === draft.id)} zones={zones.filter((value) => value !== noZoneLabel)} nextNumber={(value) => nextActionNumber(rows, value)}
      onSave={save} onClose={() => setDraft(null)} saving={saving} error={dialogError} t={t} />}
  </main>;
}
