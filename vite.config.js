import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const protocolDir = fileURLToPath(new URL('./node_modules/@mozilla-protocol/core/protocol', import.meta.url));
const publicDir = fileURLToPath(new URL('./public', import.meta.url));

/** Recursively list files in public/ so the service worker can precache them. */
function listPublic(dir, base = '') {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    const rel = `${base}/${name}`;
    return statSync(full).isDirectory() ? listPublic(full, rel) : [rel];
  });
}

/**
 * Emits precache-manifest.json listing every built asset plus everything in
 * public/. The service worker reads it at install time, so a walker can
 * download the whole tour (audio + photos) on Wi-Fi before heading out.
 */
function precacheManifest() {
  return {
    name: 'precache-manifest',
    apply: 'build',
    generateBundle(_, bundle) {
      const built = Object.keys(bundle).map((f) => `/${f}`);
      const pub = listPublic(publicDir).filter((f) => !/sw\.js$|\.DS_Store$/.test(f));
      const files = ['/', ...built, ...pub].filter((f) => f !== '/precache-manifest.json');
      // The version changes whenever any asset name changes (Vite hashes contents).
      const version = Buffer.from(files.join('|')).toString('base64').slice(-16);
      this.emitFile({
        type: 'asset',
        fileName: 'precache-manifest.json',
        source: JSON.stringify({ version, files }),
      });
    },
  };
}

export default defineConfig({
  resolve: {
    alias: { '~protocol': protocolDir },
  },
  css: {
    preprocessorOptions: {
      scss: {
        api: 'modern-compiler',
        loadPaths: [fileURLToPath(new URL('./node_modules', import.meta.url))],
        // Protocol's Sass emits a few deprecation warnings we can't fix upstream.
        quietDeps: true,
        silenceDeprecations: ['import', 'global-builtin', 'color-functions'],
      },
    },
  },
  build: {
    target: 'es2020',
    assetsInlineLimit: 0,
  },
  plugins: [precacheManifest()],
});
