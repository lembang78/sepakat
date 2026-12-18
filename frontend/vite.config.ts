import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// COOP/COEP make the page cross-origin isolated, which unlocks
// SharedArrayBuffer and therefore multi-threaded TFHE WASM in @fhevm/sdk.
// Without them the SDK silently degrades to single-thread encryption
// (much slower). Any production host MUST send these two headers — see README.
const crossOriginIsolation = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

export default defineConfig({
  plugins: [react()],
  server: { headers: crossOriginIsolation },
  preview: { headers: crossOriginIsolation, port: 4173 },
  build: {
    // The FHE SDK embeds its WASM as base64; it is large by nature.
    // Keep it in its own chunk so the app shell loads first and the
    // SDK is only fetched when a user actually encrypts/decrypts.
    chunkSizeWarningLimit: 20000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('@fhevm/sdk')) return 'fhevm';
          if (id.includes('node_modules/viem')) return 'viem';
          return undefined;
        },
      },
    },
  },
});
