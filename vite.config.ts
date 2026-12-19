import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Relative paths let the built site run at any folder, including GitHub Pages
  // project sites such as https://<user>.github.io/<repo>/.
  base: './',
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 3003,
    strictPort: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 3003,
    strictPort: true,
  },
});
