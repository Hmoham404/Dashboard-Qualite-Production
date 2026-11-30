import assert from 'node:assert/strict';
import { writeFileSync, unlinkSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';
import { build } from 'esbuild';
import React, { act } from 'react';

test('installation offers browser instructions and a real APK URL, handles dismissal and an accepted install prompt', { skip: !process.env.JSDOM_MODULE }, async () => {
  const { JSDOM } = await import(pathToFileURL(process.env.JSDOM_MODULE).href);
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://quality.test/' });
  const values = { window: dom.window, document: dom.window.document, navigator: dom.window.navigator, IS_REACT_ACT_ENVIRONMENT: true };
  const originals = Object.fromEntries(Object.keys(values).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const path = fileURLToPath(new URL(`.install-ui-${process.pid}.mjs`, import.meta.url));
  let root;
  try {
    for (const [key, value] of Object.entries(values)) Object.defineProperty(globalThis, key, { configurable: true, value, writable: true });
    window.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
    window.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
    const result = await build({ entryPoints: [fileURLToPath(new URL('../src/InstallAppButton.jsx', import.meta.url))], bundle: true, platform: 'node', format: 'esm', write: false, external: ['react', 'lucide-react'], define: { 'import.meta.env': '{}' } });
    writeFileSync(path, result.outputFiles[0].text);
    const { default: Install } = await import(pathToFileURL(path).href);
    const { createRoot } = await import('react-dom/client');
    root = createRoot(document.getElementById('root'));
    await act(async () => root.render(React.createElement(Install)));
    const click = async (element) => act(async () => element.click());
    const button = () => document.querySelector('.install-app-button');
    await click(button());
    assert.ok(document.querySelector('dialog').open);
    assert.match(document.querySelector('dialog').textContent, /menu du navigateur/);
    assert.equal(document.querySelector('a[download]').getAttribute('href'), '/downloads/qualite-production.apk');
    await click(document.querySelector('[aria-label="Fermer"]'));
    assert.equal(document.activeElement, button());
    for (const outcome of ['dismissed', 'accepted']) {
      let prompted = false;
      const event = new window.Event('beforeinstallprompt', { cancelable: true });
      event.prompt = async () => { prompted = true; };
      event.userChoice = Promise.resolve({ outcome });
      await act(async () => window.dispatchEvent(event));
      assert.equal(event.defaultPrevented, true);
      await click(button());
      await click([...document.querySelectorAll('dialog button')].find((node) => node.textContent === 'Installer maintenant'));
      assert.equal(prompted, true);
      if (outcome === 'dismissed') {
        assert.ok(document.querySelector('dialog').open);
        await click(document.querySelector('[aria-label="Fermer"]'));
      } else {
        assert.equal(document.querySelector('dialog'), null);
        assert.equal(button().textContent, 'Application installée');
      }
    }
  } finally {
    if (root) await act(async () => root.unmount());
    dom.window.close();
    try { unlinkSync(path); } catch {}
    for (const [key, value] of Object.entries(originals)) { if (value) Object.defineProperty(globalThis, key, value); else delete globalThis[key]; }
  }
});
