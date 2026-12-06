import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  resolve: {
    alias: [
      { find: /^three$/, replacement: 'three/webgpu' },
    ],
  },
  build: {
    rollupOptions: {
      output: {
        onlyExplicitManualChunks: true,
        manualChunks(id) {
          if (id.endsWith('/three/build/three.core.js')) return 'three-core';
          if (id.endsWith('/three/build/three.webgpu.js') || id.endsWith('/three/build/three.tsl.js')) return 'three-webgpu';
        },
      },
    },
  },
});
