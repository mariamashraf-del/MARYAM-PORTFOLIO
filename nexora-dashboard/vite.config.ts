import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// `--mode hash` produces a build that runs from any folder without server rewrites.
export default defineConfig(({ mode }) => ({
  base: mode === 'hash' ? './' : '/',
  plugins: [react()],
}))
