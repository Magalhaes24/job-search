import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// Sem as palavras-passe, o site publicado não conseguia entrar na conta. No CI não fazem falta: só se confirma que compila.
const confirmarSenhas = {
  name: 'confirmar-senhas',
  apply: 'build',
  config(_, { mode }) {
    if (!process.env.CI && !loadEnv(mode, process.cwd()).VITE_SENHA_CHANCHA) throw new Error('Falta VITE_SENHA_CHANCHA em .env.local.')
  },
}

// Escreve dist/sw.js com a lista dos ficheiros desta versão. Sem alterações no site, o ficheiro sai igual e ninguém recebe aviso.
const abrirSemRede = {
  name: 'abrir-sem-rede',
  apply: 'build',
  enforce: 'post',
  generateBundle(_, ficheiros) {
    const nomes = Object.keys(ficheiros).filter((f) => f !== 'index.html' && !f.endsWith('.map')).sort()
    const lista = ['./index.html', ...nomes.map((f) => `./${f}`), './manifest.webmanifest', './icone-192.png']
    const base = readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8')
    const versao = createHash('sha256').update(base + lista.join() + (ficheiros['index.html']?.source || '')).digest('hex').slice(0, 10)
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: base.replace('__VERSAO__', versao).replace('__FICHEIROS__', JSON.stringify(lista)) })
  },
}

export default defineConfig({
  plugins: [react(), confirmarSenhas, abrirSemRede],
  // Caminhos relativos: o mesmo build serve em raiz (Firebase, localhost) e em subpasta (GitHub Pages /job-search/).
  base: './',
  server: { port: 5173, open: true, watch: { ignored: ['**/copias/**', '**/dados-privados/**', '**/scripts/**'] } },
  test: { exclude: ['node_modules/**', 'dist/**', 'copias/**'] },
  build: {
    // Bibliotecas em ficheiros à parte: mudam pouco, ficam em cache entre versões do site.
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) return 'firebase'
          if (id.includes('node_modules/framer-motion')) return 'movimento'
          if (id.includes('node_modules/react')) return 'react'
        },
      },
    },
  },
})
