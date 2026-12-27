import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { multiplayerPlugin } from './train/multiplayer-server.js';
import { characterRelease } from '../../scripts/characters/release.mjs';

const root = resolve(import.meta.dirname, 'train');
export default defineConfig({
  root,
  base: '/train-3D-2/',
  publicDir: false,
  build: {
    outDir: resolve(root, '../dist-train'),
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks: { three: ['three'] },
        // The release archive only accepts index.html and runtime assets.
        banner: chunk => chunk.isEntry
          ? '/*!\n' + readFileSync(resolve(root, 'geology/terrain-licenses.txt'), 'utf8') + '*/'
          : '',
      },
    },
  },
  plugins: [multiplayerPlugin(), characterRelease(root), {
    name: 'epub-pagehide',
    // Use the supported lifecycle event for the embedded EPUB manager as well.
    transform(code, id) {
      if (/epubjs\/(src|lib)\/managers\/(continuous|default)\/index\.js/.test(id)) {
        return code.replaceAll('window.addEventListener("unload",', 'window.addEventListener("pagehide",');
      }
    },
  }],
  server: {
    host: '127.0.0.1',
    port: 5188,
    proxy: {
      '/digital-study/': {
        target: process.env.TRAIN_ORIGIN || 'http://127.0.0.1:3000',
        changeOrigin: true,
        rewrite: path => process.env.TRAIN_ORIGIN ? path : path.replace(/^\/digital-study/, ''),
      },
    },
  },
});
