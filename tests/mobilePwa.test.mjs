import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { mobilePwa } from '../scripts/pwa-plugin.js';
import { mkdir, readFile } from 'node:fs/promises';

test('mobile manifest has standalone mode and real install icons', () => {
  const manifest = JSON.parse(readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, '/');
  for (const icon of manifest.icons) {
    const content = readFileSync(new URL(`../public${icon.src}`, import.meta.url));
    assert.equal(content.subarray(1, 4).toString(), 'PNG');
    const size = Number(icon.sizes.split('x')[0]);
    assert.equal(content.readUInt32BE(16), size);
    assert.equal(content.readUInt32BE(20), size);
  }
  assert.ok(existsSync(new URL('../public/icons/apple-touch-icon.png', import.meta.url)));
});

test('service worker precaches only the interface and never intercepts shared data or APK downloads', async () => {
  const directory = new URL('../tmp/pwa-worker-test/', import.meta.url);
  await mkdir(directory, { recursive: true });
  const { fileURLToPath } = await import('node:url');
  await mobilePwa().writeBundle({ dir: fileURLToPath(directory) }, { 'index.html': { source: 'app' }, 'assets/main.js': { source: 'code' } });
  const handlers = {};
  let precached;
  const self = { registration: { scope: 'https://quality.test/' }, location: { origin: 'https://quality.test' }, addEventListener: (type, fn) => { handlers[type] = fn; } };
  const cache = { addAll: async (assets) => { precached = assets; }, match: async (url) => ({ cached: url }) };
  const caches = { open: async () => cache, keys: async () => ['unrelated-app-cache'], delete: async () => { throw Error('Unrelated cache must survive'); } };
  vm.runInNewContext(await readFile(new URL('sw.js', directory), 'utf8'), { self, caches, URL, fetch: async () => { throw Error('offline'); } });
  await handlers.install({ waitUntil: (promise) => promise });
  assert.ok(precached.includes('https://quality.test/index.html'));
  assert.ok(!precached.some((url) => url.endsWith('.apk')));
  await handlers.activate({ waitUntil: (promise) => promise });
  for (const url of ['https://project.supabase.co/rest/v1/production_entries', 'https://quality.test/downloads/qualite-production.apk', 'https://quality.test/api/data']) {
    handlers.fetch({ request: { method: 'GET', url, mode: 'cors' }, respondWith: () => { throw Error('API and APK must use network'); } });
  }
  let offline;
  handlers.fetch({ request: { method: 'GET', url: 'https://quality.test/', mode: 'navigate' }, respondWith: (promise) => { offline = promise; } });
  assert.equal((await offline).cached, 'https://quality.test/index.html');
});
