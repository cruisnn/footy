import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: { license: { fileName: 'licenses.md' }, chunkSizeWarningLimit: 700 },
  plugins: [
    {
      // Vite includes JS packages in licenses.md, but CSS font assets need their own notices.
      name: 'font-notices',
      generateBundle() {
        const fonts = ['@fontsource/barlow', '@fontsource-variable/inter']
        const source = fonts
          .map((name) => readFileSync('node_modules/' + name + '/LICENSE', 'utf8'))
          .join('\n\n')
        this.emitFile({ type: 'asset', fileName: 'font-licenses.txt', source })
      },
    },
  ],
})
