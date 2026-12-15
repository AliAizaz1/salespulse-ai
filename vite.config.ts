import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';

function getBackendPort() {
  try {
    const portFilePath = path.resolve(process.cwd(), 'port.json');
    if (fs.existsSync(portFilePath)) {
      const data = JSON.parse(fs.readFileSync(portFilePath, 'utf-8'));
      return data.port || 5200;
    }
  } catch (e) {
    // fallback
  }
  return 5200;
}

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 3000,
    strictPort: true,
    proxy: {
      '/api': {
        target: `http://127.0.0.1:${getBackendPort()}`,
        changeOrigin: true,
        configure: (proxy: any) => {
          proxy.on('proxyReq', () => {
            const currentPort = getBackendPort();
            proxy.options.target = `http://127.0.0.1:${currentPort}`;
          });
        }
      }
    }
  }
});