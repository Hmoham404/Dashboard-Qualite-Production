let pendingInstall = null;
let installedThisSession = false;
const listeners = new Set();
const notify = () => listeners.forEach((listener) => listener());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    pendingInstall = event;
    notify();
  });
  window.addEventListener('appinstalled', () => { pendingInstall = null; installedThisSession = true; notify(); });
  if (import.meta.env?.PROD && 'serviceWorker' in navigator && !window.Capacitor?.isNativePlatform?.()) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
        // Installation remains available when the browser cannot register offline support.
      });
    });
  }
}

export const subscribeInstall = (listener) => { listeners.add(listener); return () => listeners.delete(listener); };
export const canPromptInstall = () => Boolean(pendingInstall);
export const isAppInstalled = () => Boolean(installedThisSession || window.Capacitor?.isNativePlatform?.() || window.navigator.standalone
  || window.matchMedia?.('(display-mode: standalone)').matches);
export async function promptInstall() {
  const event = pendingInstall;
  if (!event) return false;
  pendingInstall = null;
  notify();
  await event.prompt();
  const result = await event.userChoice;
  return result.outcome === 'accepted';
}
