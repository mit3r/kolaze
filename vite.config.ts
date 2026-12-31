import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Relative base ensures GitHub Pages works under /<repo-name>/ and custom domains
export default defineConfig({
  base: './',
  plugins: [react()],
})
