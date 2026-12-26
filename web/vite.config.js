import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
const backend = 'http://127.0.0.1:3210'
const proxy = {
  target: backend,
  changeOrigin: true,
  configure(server) {
    server.on('proxyReq', (out, req) => {
      if (req.headers.origin === 'http://' + req.headers.host)
        out.setHeader('origin', backend)
    })
  },
}
export default defineConfig({
  resolve: {
    alias: {
      'monaco-editor/esm': fileURLToPath(
        new URL('./node_modules/monaco-editor/esm', import.meta.url),
      ),
    },
  },
  plugins: [react(), tailwindcss()],
  server: {
    host: '127.0.0.1',
    cors: false,
    proxy: { '/api': proxy, '/auth': proxy },
  },
})
