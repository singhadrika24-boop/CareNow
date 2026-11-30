import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The 3D ward and the simulator chart are lazy-loaded (React.lazy), so Vite
// splits three.js and Recharts out of the landing-page bundle automatically.
export default defineConfig({
  // BASE_PATH is set by the GitHub Pages workflow (e.g. /CareNow/); local runs use /.
  base: process.env.BASE_PATH ?? '/',
  plugins: [react()],
  server: { port: 5180, strictPort: true },
  preview: { port: 4180, strictPort: true },
  build: { chunkSizeWarningLimit: 1400 },
});
