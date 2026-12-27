// Corre os testes no browser, cada um com o seu projeto no Firebase local (npm run testar:navegador).
// Só alguns: node scripts/emulador.mjs auth,firestore "tests/browser/todos.mjs passos ecras"
import { spawn } from 'node:child_process'
import { join } from 'node:path'

const correr = (nome, n, env = {}) => new Promise((r) => {
  const p = spawn(process.execPath, [join(import.meta.dirname, `${nome}.mjs`)], { env: { ...process.env, VITE_EMULADOR: `demo-${nome}${n}`, PORTA_TESTE: String(4180 + n), ...env } })
  let texto = ''
  const inicio = Date.now()
  p.stdout.on('data', (d) => { texto += d })
  p.stderr.on('data', (d) => { texto += d })
  p.on('exit', (codigo) => { console.log(`\n== ${nome} (${Math.round((Date.now() - inicio) / 1000)} s)\n${texto.trim()}`); r(codigo) })
})
// Três de cada vez, os mais demorados primeiro: com todos ao mesmo tempo, um computador ocupado dava falhas que não existem.
const fila = ['ligacao', 'macaco', 'falhas', 'ecras', 'passos', 'admin']
  .map((nome, i) => [nome, i + 1])
  .filter(([nome]) => process.argv.length < 3 || process.argv.includes(nome))
const codigos = []
await Promise.all([1, 2, 3].map(async () => { while (fila.length) codigos.push(await correr(...fila.shift())) }))
process.exit(codigos.some(Boolean) ? 1 : 0)
