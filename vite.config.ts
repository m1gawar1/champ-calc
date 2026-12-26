import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { existsSync, readFileSync } from 'node:fs'

// アーティファクト版（--mode artifact）だけ、scripts/fetch-images.mjs が用意した画像を埋め込む
function embeddedImages(enabled: boolean): Plugin {
  const id = 'virtual:embedded-images'
  const file = new URL('./.artifact/images.json', import.meta.url)
  return {
    name: 'embedded-images',
    resolveId: source => (source === id ? `\0${id}` : undefined),
    load(source) {
      if (source !== `\0${id}`) return
      if (enabled && !existsSync(file)) this.error('先に node scripts/fetch-images.mjs を実行してください')
      return `export default ${enabled ? readFileSync(file, 'utf8') : '{ pokemon: {}, items: {} }'}`
    },
  }
}

// アーティファクト版だけ、scripts/fetch-usage.mjs が取得した技の採用率を入れる
function moveUsage(enabled: boolean): Plugin {
  const id = 'virtual:move-usage'
  const file = new URL('./.artifact/usage.json', import.meta.url)
  return {
    name: 'move-usage',
    resolveId: source => (source === id ? `\0${id}` : undefined),
    load(source) {
      if (source !== `\0${id}`) return
      return `export default ${enabled && existsSync(file) ? readFileSync(file, 'utf8') : "{ date: '', moves: {} }"}`
    },
  }
}

// アーティファクト版は JS と CSS も index.html に入れて1ファイルにする
function singleFile(): Plugin {
  return {
    name: 'single-file',
    enforce: 'post',
    generateBundle(_, bundle) {
      const html = bundle['index.html']
      if (html?.type !== 'asset') return
      let page = String(html.source).replace(/\s*<link rel="icon"[^>]*>/, '')
      for (const [name, file] of Object.entries(bundle)) {
        const tag = file.type === 'chunk'
          ? page.match(new RegExp(`<script[^>]*src="[^"]*${name}"[^>]*></script>`))
          : page.match(new RegExp(`<link[^>]*href="[^"]*${name}"[^>]*>`))
        if (!tag) continue
        const inline = file.type === 'chunk'
          ? `<script type="module">${file.code.replace(/<(\/script|!--)/gi, '\\x3C$1')}</script>`
          : `<style>${file.source}</style>`
        page = page.replace(tag[0], () => inline)
        delete bundle[name]
      }
      html.source = page
    },
  }
}

export default defineConfig(({ mode }) => {
  const artifact = mode === 'artifact'
  return {
    plugins: [react(), tailwindcss(), embeddedImages(artifact), moveUsage(artifact), artifact && singleFile()],
    ...(artifact && { publicDir: false, build: { outDir: '.artifact/dist' } }),
  }
})
