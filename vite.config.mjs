import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
    plugins: [react()],
    // The API only accepts requests from FRONTEND_ORIGIN, so the port must not move
    server: { port: 3000, strictPort: true },
    build: { outDir: 'build' },
    test: { environment: 'jsdom', globals: true },
})
