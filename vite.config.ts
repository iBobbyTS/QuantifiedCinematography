import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'

const catalog = JSON.parse(readFileSync('.generated/index.json', 'utf8')).asset as string
export default defineConfig({
  base: './',
  plugins: [
    svelte(),
    {
      name: 'precompress-text-assets',
      apply: 'build',
      writeBundle(options, bundle) {
        if (!options.dir) return
        if (!bundle[catalog]) throw Error('缺少打包后的器材数据')
        for (const [name, asset] of Object.entries(bundle)) {
          if (!/\.(?:js|css|json)$/.test(name)) continue
          const content = asset.type === 'chunk' ? asset.code : asset.source
          writeFileSync(join(options.dir, name + '.gz'), gzipSync(content, { level: 9 }))
        }
      },
    },
  ],
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    rolldownOptions: {
      output: {
        assetFileNames: (info) =>
          info.names.some((name) => name === 'catalog.json') ? catalog : 'assets/[name]-[hash][extname]',
      },
    },
  },
})
