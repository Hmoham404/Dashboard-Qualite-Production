import React, { useEffect, useRef, useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { canPromptInstall, isAppInstalled, promptInstall, subscribeInstall } from './pwa.js';

export default function InstallAppButton({ t = (text) => text }) {
  const [open, setOpen] = useState(false);
  const [available, setAvailable] = useState(canPromptInstall);
  const [installed, setInstalled] = useState(isAppInstalled);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const dialogRef = useRef(null);
  const triggerRef = useRef(null);
  const native = Boolean(window.Capacitor?.isNativePlatform?.());
  const apple = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  useEffect(() => subscribeInstall(() => { setAvailable(canPromptInstall()); setInstalled(isAppInstalled()); }), []);
  useEffect(() => {
    if (!open) return;
    dialogRef.current.showModal();
    return () => { dialogRef.current?.close(); triggerRef.current?.focus(); };
  }, [open]);
  if (native) return null;
  async function install() {
    setBusy(true); setMessage('');
    try {
      if (await promptInstall()) { setInstalled(true); setOpen(false); }
    } catch { setMessage('L’installation est indisponible. Utilisez le menu de votre navigateur.'); }
    finally { setBusy(false); }
  }
  return <>
    <button ref={triggerRef} className="install-app-button" type="button" onClick={() => setOpen(true)}><Smartphone size={17} />{t(installed ? 'Application installée' : 'Installer l’application')}</button>
    {open && <dialog ref={dialogRef} className="install-app-dialog" aria-labelledby="install-app-title" onCancel={() => setOpen(false)}
      onClick={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <div className="install-app-heading"><div><span className="install-app-eyebrow">{t('Qualité & Production')}</span><h2 id="install-app-title">{t('Votre application mobile')}</h2></div><button type="button" className="icon-only" aria-label={t('Fermer')} onClick={() => setOpen(false)}><X size={19} /></button></div>
      <p>{t('Retrouvez vos tableaux de bord et vos contrôles depuis l’écran d’accueil de votre téléphone.')}</p>
      <section className="install-app-option"><Smartphone size={25} /><div><h3>{t('Installer sur cet appareil')}</h3>
        {installed ? <p role="status">{t('L’application est déjà installée sur cet appareil.')}</p>
          : available ? <><p>{t('Ajoutez l’application à votre écran d’accueil.')}</p><button type="button" className="primary" disabled={busy} onClick={install}>{t(busy ? 'Installation…' : 'Installer maintenant')}</button></>
            : <p>{t(apple ? 'Dans Safari : Partager, puis Sur l’écran d’accueil.' : 'Dans le menu du navigateur, choisissez Installer l’application ou Ajouter à l’écran d’accueil.')}</p>}
      </div></section>
      <section className="install-app-option"><Download size={25} /><div><h3>{t('Version Android')}</h3><p>{t('Téléchargez le fichier APK pour installer l’application sur un téléphone Android.')}</p>
        <a className="install-apk-button" href="/downloads/qualite-production.apk" download="qualite-production.apk"><Download size={17} />{t('Télécharger APK')}</a>
      </div></section>
      <p className="install-app-note">{t('Une connexion Internet reste nécessaire pour consulter et enregistrer les données partagées.')}</p>
      {message && <p role="status">{t(message)}</p>}
    </dialog>}
  </>;
}
