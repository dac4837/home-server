import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// In dev, the Express server (npm run dev --workspace server) handles the API on port 8080.
const API_TARGET = process.env.API_TARGET ?? 'http://localhost:8080'

// Microsoft redirects to /auth_callback, which the Express server serves from auth-bridge.html.
// Do the same in dev, where Vite would otherwise answer with the React app.
const authBridgeDev: Plugin = {
  name: 'auth-bridge-dev',
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      if (req.url?.split('?')[0] === '/auth_callback') {
        req.url = req.url.replace('/auth_callback', '/auth-bridge.html')
      }
      next()
    })
  }
}

export default defineConfig({
  plugins: [react(), authBridgeDev],
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('index.html', import.meta.url)),
        authBridge: fileURLToPath(new URL('auth-bridge.html', import.meta.url))
      }
    }
  },
  server: {
    port: 3000,
    proxy: {
      '/api': API_TARGET,
      // only /files/<name> downloads and /magic/<id> card images; /files and /magic are React pages
      '^/files/.+': API_TARGET,
      '^/magic/.+': API_TARGET
    }
  }
})
