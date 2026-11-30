import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { adminApi } from './scripts/adminApi.mjs'

export default defineConfig(({ command }) => ({
  base: '/WAO/',
  plugins: [react(), ...(command === 'serve' ? [adminApi()] : [])],
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
}))
