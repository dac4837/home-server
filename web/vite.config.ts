import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// In dev, the Express server (npm run dev --workspace server) handles the API on port 8080.
const API_TARGET = process.env.API_TARGET ?? 'http://localhost:8080'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: {
      '/api': API_TARGET,
      // only /files/<name> downloads; /files itself is the React page
      '^/files/.+': API_TARGET
    }
  }
})
