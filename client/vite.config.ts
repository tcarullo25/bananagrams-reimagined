/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Dev: `npm run dev` serves the client on :5173 and proxies the SignalR hub to the .NET server on :5080.
// Build: output goes straight into the server's wwwroot so one process serves everything.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/hub': { target: 'http://localhost:5080', ws: true, changeOrigin: true },
      '/healthz': { target: 'http://localhost:5080' },
    },
  },
  build: {
    outDir: '../src/TileParty.Server/wwwroot',
    emptyOutDir: true,
    // Smart-TV browsers lag (a Samsung TV runs an older Chrome): lower newer syntax for them.
    target: ['chrome99', 'safari15', 'firefox100'],
    cssTarget: ['chrome99', 'safari15', 'firefox100'],
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
