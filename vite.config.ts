import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  resolve: {
    alias: {
      '@core': resolve(__dirname, 'src/core'),
      '@prototypes': resolve(__dirname, 'src/prototypes'),
      '@ui': resolve(__dirname, 'src/ui'),
    },
  },
  server: {
    host: true,
    port: 3000,
  },
});
