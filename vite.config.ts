import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('three/build/three.core')) return 'three-core'
          if (id.includes('three/build/three.module')) return 'webgl'
        },
      },
    },
  },
})
