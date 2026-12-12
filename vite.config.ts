import { defineConfig, loadEnv, type Plugin, type PreviewServer, type ViteDevServer } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { onRequestGet } from './functions/api/analyze.ts'

// Local Vite and preview share the production handler. Nothing here gets bundled
// into the client. Cloudflare supplies the same two names via context.env.
function localApi(mode: string): Plugin {
  const keys = loadEnv(mode, process.cwd(), 'COINGECKO_')
  const env = {
    COINGECKO_PRO_API_KEY: keys.COINGECKO_PRO_API_KEY,
    COINGECKO_DEMO_API_KEY: keys.COINGECKO_DEMO_API_KEY,
  }
  function register(server: ViteDevServer | PreviewServer) {
    server.middlewares.use('/api/analyze', async (req, res) => {
      res.setHeader('Content-Type', 'application/json')
      res.setHeader('Cache-Control', 'no-store')
      if (req.method !== 'GET') {
        res.statusCode = 405
        res.end(JSON.stringify({ error: 'Only GET requests are allowed.' }))
        return
      }
      try {
        const query = new URL(req.url ?? '/', 'http://localhost').search
        const request = new Request('http://localhost/api/analyze' + query)
        const response = await onRequestGet({ request, env })
        res.statusCode = response.status
        res.end(await response.text())
      } catch {
        res.statusCode = 500
        res.end(JSON.stringify({ error: 'Unable to load this report. Please try again.' }))
      }
    })
  }
  return { name: 'poollens-local-pages', configureServer: register, configurePreviewServer: register }
}

export default defineConfig(({ mode }) => ({
  base: process.env.VITE_BASE || '/',
  plugins: [react(), tailwind(), localApi(mode)],
  server: {
    host: '127.0.0.1',
    watch: { ignored: ['**/.local/**'] },
    fs: { deny: ['.env', '.env.*', '.dev.vars*', '*.{crt,pem}', '**/.git/**', '**/.local/**'] },
  },
  preview: { host: '127.0.0.1' },
}))
