import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import electron from 'vite-plugin-electron/simple';
import path from 'node:path';

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [
    react(),
    ...(mode === 'test'
      ? []
      : [
          electron({
            main: {
              entry: 'electron/main/index.ts',
              onstart({ startup }) {
                delete process.env.ELECTRON_RUN_AS_NODE;
                void startup();
              },
              vite: {
                resolve: {
                  alias: {
                    '@shared': path.resolve(__dirname, 'shared'),
                    '@native': path.resolve(__dirname, 'native'),
                  },
                },
                build: {
                  outDir: 'dist-electron/main',
                  rollupOptions: {
                    external: ['electron', 'node:sqlite', 'koffi'],
                  },
                },
              },
            },
            preload: {
              input: 'electron/preload/index.ts',
              vite: {
                resolve: {
                  alias: {
                    '@shared': path.resolve(__dirname, 'shared'),
                  },
                },
                build: {
                  outDir: 'dist-electron/preload',
                  rollupOptions: {
                    output: {
                      format: 'cjs',
                      entryFileNames: 'index.js',
                    },
                  },
                },
              },
            },
          }),
        ]),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@shared': path.resolve(__dirname, 'shared'),
    },
  },
  build: {
    outDir: 'dist-renderer',
    emptyOutDir: true,
  },
}));
