import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
// GitHub Pages hosts the app at /Sihatkah-ILMUcode/ — the base is injected at build
// time (CI sets VITE_PAGES_BASE), defaulting to '/' for local dev.
// Guard: Git Bash on Windows mangles leading-slash env values into local
// paths ("C:/Program Files/Git/..."), so only values that look like a clean
// web path are trusted.
const rawBase = process.env.VITE_PAGES_BASE ?? '/'
const base = /^\/([A-Za-z0-9._-]+\/)*$/.test(rawBase) ? rawBase : '/'

export default defineConfig({
  base,
  plugins: [react(), tailwindcss()],
})
