import {defineConfig, loadEnv} from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({mode}) => {
  const detectionTarget = loadEnv(mode, '.').VITE_D1_API_BASE_URL?.trim();
  return {
    plugins: [react()],
    build: {outDir: 'dist'},
    server: {
      proxy: {
        '/api/evidence': 'http://127.0.0.1:8001',
        ...(detectionTarget && {'/api/d1/': {target: detectionTarget, changeOrigin: true}}),
      },
    },
  };
});
