import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// PPT Studio AI 构建配置（base 相对路径，任意静态托管可用）
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2018',
    chunkSizeWarningLimit: 1600
  },
  server: { host: '0.0.0.0', port: 5174 },
  preview: { host: '0.0.0.0', port: 4174 }
})
