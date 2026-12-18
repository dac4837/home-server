import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

// In dev, the Express server (npm run dev --workspace server) handles the API on port 8080.
const API_TARGET = process.env.API_TARGET ?? 'http://localhost:8080'

const createSitePlugin = (siteName: string): Plugin => {
  const manifest = {
    short_name: siteName,
    name: siteName,
    icons: [
      {
        src: 'favicon.ico',
        sizes: '64x64 32x32 24x24 16x16',
        type: 'image/x-icon'
      },
      {
        src: 'ice-cream-128.png',
        type: 'image/png',
        sizes: '128x128'
      },
      {
        src: 'ice-cream-512.png',
        type: 'image/png',
        sizes: '512x512'
      }
    ],
    start_url: '.',
    display: 'standalone',
    theme_color: '#000000',
    background_color: '#ffffff'
  }

  return {
    name: 'site-metadata',
    transformIndexHtml(html) {
      return html.replace(
        '__SITE_NAME__',
        siteName.replace(/[&<>"]/g, (char) => {
          const entities: Record<string, string> = {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;'
          }
          return entities[char] ?? char
        })
      )
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split('?')[0] !== '/manifest.json') {
          next()
          return
        }

        res.setHeader('Content-Type', 'application/manifest+json')
        res.end(JSON.stringify(manifest))
      })
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'manifest.json',
        source: JSON.stringify(manifest, null, 2)
      })
    }
  }
}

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

export default defineConfig(({ mode }) => {
  const { VITE_SITE_NAME = 'Home Server' } = loadEnv(mode, process.cwd(), 'VITE_')

  return {
    plugins: [react(), authBridgeDev, createSitePlugin(VITE_SITE_NAME)],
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
  }
})
