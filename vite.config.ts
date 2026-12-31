import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'

// Relative base ensures GitHub Pages works under /<repo-name>/ and custom domains
export default defineConfig({
  base: './',
  plugins: [svelte()],
})
