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

export default defineConfig({
  plugins: [react(), confirmarSenhas],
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
