import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

// ID unik tiap build. Dipakai fitur Pengaturan → Update Aplikasi untuk mendeteksi versi web yang lebih baru.
const BUILD_ID = (process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || '').slice(0, 12) || Date.now().toString(36);

function bacaVersiApp(): {versionName: string; versionCode: number} {
  try {
    const v = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'public/app-version.json'), 'utf8'));
    return {versionName: String(v.versionName ?? ''), versionCode: Number(v.versionCode) || 0};
  } catch {
    return {versionName: '', versionCode: 0};
  }
}

/** Menulis build-info.json ke hasil build supaya aplikasi yang sudah terbuka bisa membandingkan ID build-nya. */
function buildInfoPlugin(): Plugin {
  return {
    name: 'portal-slo-build-info',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'build-info.json',
        source: JSON.stringify({buildId: BUILD_ID, builtAt: new Date().toISOString()}),
      });
    },
  };
}

export default defineConfig(() => {
  const versi = bacaVersiApp();
  return {
    plugins: [react(), tailwindcss(), buildInfoPlugin()],
    define: {
      __BUILD_ID__: JSON.stringify(BUILD_ID),
      __APP_VERSION_NAME__: JSON.stringify(versi.versionName),
      __APP_VERSION_CODE__: JSON.stringify(versi.versionCode),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
