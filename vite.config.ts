import { defineConfig, normalizePath } from 'vite';
import react from '@vitejs/plugin-react';
import electron from 'vite-plugin-electron';
import renderer from 'vite-plugin-electron-renderer';
import { resolve } from 'path';
import { copyFile, mkdir } from 'node:fs/promises';
import { build as buildOverlay } from 'esbuild';

const nativeAddonExternal = ['node-llama-cpp', /^@node-llama-cpp\//, '@lydell/node-pty', 'koffi'];
const qrTerminalExternal = ['qrcode-terminal', /^qrcode-terminal\//];
const rendererRoot = normalizePath(__dirname);
const rendererSourceRoots = ['src', 'public'].map((dir) => `${rendererRoot}/${dir}`);

function clearElectronRunAsNodeForDev(): void {
  if (process.env.ELECTRON_RUN_AS_NODE === '1') {
    // 防止同一终端执行过 `$env:ELECTRON_RUN_AS_NODE=1` 后污染 Electron 主进程启动。
    // 该变量会让 Electron 以 Node 模式运行，`electron.app` 为空并导致主进程崩溃。
    delete process.env.ELECTRON_RUN_AS_NODE;
  }
}

clearElectronRunAsNodeForDev();

function getNodeModulePackageName(id: string): string | null {
  const normalizedId = id.replace(/\\/g, '/');
  const marker = '/node_modules/';
  const markerIndex = normalizedId.lastIndexOf(marker);
  if (markerIndex < 0) {
    return null;
  }

  let request = normalizedId.slice(markerIndex + marker.length);
  if (request.startsWith('.pnpm/')) {
    const segments = request.split('/');
    const nestedNodeModulesIndex = segments.lastIndexOf('node_modules');
    if (nestedNodeModulesIndex >= 0 && nestedNodeModulesIndex < segments.length - 1) {
      request = segments.slice(nestedNodeModulesIndex + 1).join('/');
    }
  }

  const parts = request.split('/');
  if (parts.length === 0) {
    return null;
  }
  if (parts[0].startsWith('@') && parts.length > 1) {
    return `${parts[0]}/${parts[1]}`;
  }
  return parts[0] || null;
}

function resolveManualChunk(id: string): string | undefined {
  const packageName = getNodeModulePackageName(id);
  if (!packageName) {
    return undefined;
  }

  if (
    packageName === 'react'
    || packageName === 'react-dom'
    || packageName === 'react-router-dom'
    || packageName === 'zustand'
    || packageName === 'scheduler'
  ) {
    return 'vendor-react-core';
  }

  if (
    packageName.startsWith('@radix-ui/')
    || packageName === 'lucide-react'
    || packageName === 'framer-motion'
  ) {
    return 'vendor-ui';
  }

  if (packageName === 'i18next' || packageName === 'react-i18next') {
    return 'vendor-i18n';
  }

  if (packageName === 'react-markdown' || packageName === 'remark-gfm') {
    return 'vendor-markdown';
  }
  if (packageName === 'sonner') {
    return 'vendor-ui-toast';
  }

  return undefined;
}

// https://vitejs.dev/config/
export default defineConfig(({ command, mode }) => ({
  // Required for Electron: all asset URLs must be relative because the renderer
  // loads via file:// in production. vite-plugin-electron-renderer sets this
  // automatically, but we declare it explicitly so the intent is clear and the
  // build remains correct even if plugin order ever changes.
  base: './',
  optimizeDeps: {
    entries: ['index.html'],
  },
  plugins: [
    react(),
    electron([
      {
        // Main process entry file
        entry: 'electron/main/index.ts',
        onstart(options) {
          options.startup(['.', '--no-sandbox', '--remote-debugging-port=9222']);
        },
        vite: {
          plugins: [{
            name: 'iab-overlay-assets',
            buildStart() {
              for (const file of ['index.html', 'overlay.css', 'overlay.tsx', 'download-row.tsx', 'labels.ts']) {
                this.addWatchFile(resolve(__dirname, 'electron/main/iab/overlay', file));
              }
            },
            async writeBundle() {
              const output = resolve(__dirname, mode === 'e2e' ? 'e2e/.cache/app/dist-electron/main/iab/overlay' : 'dist-electron/main/iab/overlay');
              await mkdir(output, { recursive: true });
              await Promise.all(['index.html', 'overlay.css'].map((file) => copyFile(resolve(__dirname, 'electron/main/iab/overlay', file), resolve(output, file))));
              await buildOverlay({
                entryPoints: [resolve(__dirname, 'electron/main/iab/overlay/overlay.tsx')],
                outfile: resolve(output, 'overlay.js'), bundle: true, platform: 'browser', format: 'iife',
                target: 'chrome152', jsx: 'automatic', minify: command !== 'serve',
                define: { 'process.env.NODE_ENV': JSON.stringify(command === 'serve' ? 'development' : 'production') },
              });
            },
          }, {
            name: 'storage-setup-assets',
            buildStart() {
              this.addWatchFile(resolve(__dirname, 'src/assets/logo.svg'));
              for (const file of ['index.html', 'setup.css', 'setup.ts']) {
                this.addWatchFile(resolve(__dirname, 'electron/main/storage/setup-ui', file));
              }
            },
            async writeBundle() {
              const output = resolve(__dirname, mode === 'e2e' ? 'e2e/.cache/app/dist-electron/main/storage/setup' : 'dist-electron/main/storage/setup');
              await mkdir(output, { recursive: true });
              await Promise.all(['index.html', 'setup.css'].map((file) => copyFile(resolve(__dirname, 'electron/main/storage/setup-ui', file), resolve(output, file))));
              await copyFile(resolve(__dirname, 'src/assets/logo.svg'), resolve(output, 'logo.svg'));
              await buildOverlay({
                entryPoints: [resolve(__dirname, 'electron/main/storage/setup-ui/setup.ts')],
                outfile: resolve(output, 'setup.js'), bundle: true, platform: 'browser', format: 'iife',
                target: 'chrome152', minify: command !== 'serve',
              });
            },
          }],
          resolve: {
            alias: {
              '@electron/e2e-fixture-loader': resolve(
                __dirname,
                mode === 'e2e'
                  ? 'electron/testing/fixture-loader.ts'
                  : 'electron/testing/fixture-loader.noop.ts',
              ),
            },
          },
          build: {
            outDir: mode === 'e2e' ? 'e2e/.cache/app/dist-electron/main' : 'dist-electron/main',
            emptyOutDir: command === 'build',
            watch: command === 'serve' ? {} : undefined,
            rollupOptions: {
              output: { chunkFileNames: '[name]-[hash].js' },
              external: [
                'electron-store',
                'electron-updater',
                'ws',
                ...nativeAddonExternal,
                ...qrTerminalExternal,
              ],
            },
          },
        },
      },
      {
        entry: 'electron/main/storage/relocate.ts',
        vite: {
          build: {
            outDir: mode === 'e2e' ? 'e2e/.cache/app/dist-electron/storage' : 'dist-electron/storage',
            emptyOutDir: command === 'build',
            watch: command === 'serve' ? {} : undefined,
            rollupOptions: {
              external: ['bun:sqlite'],
              output: { entryFileNames: 'relocate.cjs', format: 'cjs', inlineDynamicImports: true },
            },
          },
        },
      },
      {
        entry: 'electron/main/storage/openclaw-cli.ts',
        vite: {
          build: {
            outDir: mode === 'e2e' ? 'e2e/.cache/app/dist-electron/storage' : 'dist-electron/storage',
            emptyOutDir: false,
            watch: command === 'serve' ? {} : undefined,
            rollupOptions: { output: { entryFileNames: 'openclaw-cli.cjs', format: 'cjs', inlineDynamicImports: true } },
          },
        },
      },
      {
        entry: 'electron/main/storage/setup-cli.ts',
        vite: {
          build: {
            outDir: mode === 'e2e' ? 'e2e/.cache/app/dist-electron/storage' : 'dist-electron/storage',
            emptyOutDir: false,
            watch: command === 'serve' ? {} : undefined,
            rollupOptions: { output: { entryFileNames: 'setup.cjs', format: 'cjs', inlineDynamicImports: true } },
          },
        },
      },
      {
        entry: 'electron/main/iab/automation-worker.ts',
        vite: {
          build: {
            outDir: mode === 'e2e' ? 'e2e/.cache/app/dist-electron/main/iab' : 'dist-electron/main/iab',
            emptyOutDir: false,
            watch: command === 'serve' ? {} : undefined,
            rollupOptions: { output: { entryFileNames: 'automation-worker.js', format: 'cjs' } },
          },
        },
      },
      {
        entry: 'electron/main/app-plugins/worker.ts',
        vite: {
          build: {
            outDir: mode === 'e2e' ? 'e2e/.cache/app/dist-electron/main/extensions' : 'dist-electron/main/extensions',
            emptyOutDir: false,
            watch: command === 'serve' ? {} : undefined,
            rollupOptions: { output: { entryFileNames: 'worker.js', format: 'cjs' } },
          },
        },
      },
      {
        entry: 'electron/main/app-plugins/package-worker.ts',
        vite: {
          build: {
            outDir: mode === 'e2e' ? 'e2e/.cache/app/dist-electron/main/extensions' : 'dist-electron/main/extensions',
            emptyOutDir: false,
            watch: command === 'serve' ? {} : undefined,
            rollupOptions: { output: { entryFileNames: 'package-worker.js', format: 'cjs' } },
          },
        },
      },
      {
        entry: 'electron/preload/iab-overlay.ts',
        vite: {
          build: {
            outDir: mode === 'e2e' ? 'e2e/.cache/app/dist-electron/preload' : 'dist-electron/preload',
            emptyOutDir: command === 'build',
            watch: command === 'serve' ? {} : undefined,
            rollupOptions: { external: ['electron'], output: { entryFileNames: 'iab-overlay.js', format: 'cjs' } },
          },
        },
      },
      {
        entry: 'electron/preload/storage-setup.ts',
        vite: {
          build: {
            outDir: mode === 'e2e' ? 'e2e/.cache/app/dist-electron/preload' : 'dist-electron/preload',
            emptyOutDir: false,
            watch: command === 'serve' ? {} : undefined,
            rollupOptions: { external: ['electron'], output: { entryFileNames: 'storage-setup.js', format: 'cjs' } },
          },
        },
      },
      {
        // Preload scripts entry file
        entry: 'electron/preload/index.ts',
        onstart(options) {
          options.reload();
        },
        vite: {
          build: {
            outDir: mode === 'e2e' ? 'e2e/.cache/app/dist-electron/preload' : 'dist-electron/preload',
            watch: command === 'serve' ? {} : undefined,
            rollupOptions: {
              external: ['electron'],
            },
          },
        },
      },
    ]),
    renderer(),
  ],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
      '@electron': resolve(__dirname, 'electron'),
    },
  },
  server: {
    port: 5173,
    watch: {
      ignored: (file, stats?: { isDirectory(): boolean }) => {
        if (!stats?.isDirectory()) return false;
        const directory = normalizePath(file);
        return directory.startsWith(`${rendererRoot}/`)
          && !rendererSourceRoots.some((root) => directory === root || directory.startsWith(`${root}/`));
      },
    },
  },
  build: {
    outDir: mode === 'e2e' ? 'e2e/.cache/app/dist' : 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks: resolveManualChunk,
      },
      external: [
        ...nativeAddonExternal,
        ...qrTerminalExternal,
      ],
    },
  },
}));
