import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    {
      name: 'precompress-text-assets',
      apply: 'build',
      writeBundle(options, bundle) {
        if (!options.dir) return
        for (const [name, asset] of Object.entries(bundle)) {
          if (!/\.(?:js|css)$/.test(name)) continue
          const content = asset.type === 'chunk' ? asset.code : asset.source
          writeFileSync(join(options.dir, name + '.gz'), gzipSync(content, { level: 9 }))
        }
      },
    },
  ],
  build: {
    target: 'es2022',
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'measurements', test: /\/src\/data\/videos\//, maxSize: 320 * 1024 },
            { name: 'runtime', test: /\/node_modules\/(?:react|react-dom|scheduler)\// },
          ],
        },
      },
    },
  },
})
