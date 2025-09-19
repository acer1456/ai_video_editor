import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 使用獨立後端 (server.js:3000) 時的 proxy 設定
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      }
    }
  }
});
