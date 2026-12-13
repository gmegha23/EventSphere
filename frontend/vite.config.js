import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
export default defineConfig({
  plugins: [react(), tailwind()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        configure(proxy) {
          proxy.on('error', (_error, _request, response) => {
            if (!response.headersSent && !response.destroyed) {
              response.writeHead(502, { 'Content-Type': 'application/json' });
              response.end(JSON.stringify({ error: 'The API server is unavailable. Check that the backend is running and connected to MongoDB.' }));
            }
          });
        },
      },
    },
  },
});
