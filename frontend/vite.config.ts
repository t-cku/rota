import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// In development, /api/... is forwarded to the FastAPI backend
// (uvicorn on port 8000), so the backend needs no CORS setup.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
