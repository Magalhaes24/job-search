// Acrescenta vagas de um ficheiro JSON (lista de vagas parciais) ao Firestore e ao src/data/vagas.json.
// Os ids são atribuídos a seguir ao maior existente. Não mexe nos gostos: ela decide a deslizar.
// Uso: node scripts/adicionar-json.mjs <ficheiro.json> [--gravar]
import { readFileSync, writeFileSync } from 'node:fs'
import { build } from 'esbuild'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { tmpdir } from 'node:os'
import { credenciais } from './_ligar.mjs'

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const gravar = args.includes('--gravar')
const ficheiro = args.find((a) => !a.startsWith('--'))
if (!ficheiro) { console.error('Indica o ficheiro JSON.'); process.exit(1) }
const entrada = JSON.parse(readFileSync(resolve(ficheiro), 'utf8'))

const saida = join(tmpdir(), `swipe-vaga-${Date.now()}.mjs`)
await build({ stdin: { contents: "export { completarVaga } from './src/lib/vaga.js'", resolveDir: raiz }, bundle: true, platform: 'node', format: 'esm', outfile: saida, logLevel: 'error' })
const { completarVaga } = await import(pathToFileURL(saida).href)

const caminho = join(raiz, 'src/data/vagas.json')
const base = JSON.parse(readFileSync(caminho, 'utf8'))
const fonte = readFileSync(join(raiz, 'src/firebase.js'), 'utf8')
const campo = (k) => new RegExp(`${k}:\\s*'([^']+)'`).exec(fonte)?.[1]
const config = Object.fromEntries(['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'].map((k) => [k, campo(k)]))
const m = credenciais('chancha')
const { initializeApp } = await import('firebase/app')
const { getAuth, signInWithEmailAndPassword } = await import('firebase/auth')
const { getFirestore, collection, getDocs, doc, setDoc } = await import('firebase/firestore')
const app = initializeApp(config)
await signInWithEmailAndPassword(getAuth(app), m[1], m[2])
const db = getFirestore(app)

const remotas = (await getDocs(collection(db, 'vagas'))).docs.map((d) => d.data())
const existentes = [...base, ...remotas]
const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const chaves = new Set(existentes.map((v) => `${norm(v.empresa)}|${norm(v.role)}`))
let prox = Math.max(0, ...existentes.map((v) => Number(v.id))) + 1
const comum = { pais: 'Portugal', lingua: 'EN', ativa: 1, qualidade: 'Verificada na página', tipoLink: 'Direto (site/ATS da empresa)', fIdioma: 1, fElegibilidade: 1, fonteSalario: 'Estimativa de mercado, valor bruto' }

const novas = []
for (const e of entrada) {
  const k = `${norm(e.empresa)}|${norm(e.role)}`
  if (chaves.has(k)) { console.log(`já existe: ${e.empresa} | ${e.role}`); continue }
  chaves.add(k)
  novas.push(completarVaga({ ...comum, ...e, id: prox++ }))
}
console.log(novas.map((v) => `#${v.id} ${v.empresa} | ${v.role} | ${v.cidade} | ${v.ativa ? 'ativa' : 'monitorizar'} | ${v.veredicto} | ${(v.pEfetiva * 100).toFixed(1)}%`).join('\n'))
if (!gravar) { console.log('Simulação, nada gravado.'); process.exit(0) }
for (const v of novas) await setDoc(doc(db, 'vagas', String(v.id)), v, { merge: true })
const ids = new Set(base.map((v) => v.id))
for (const v of novas) if (!ids.has(v.id)) base.push(v)
writeFileSync(caminho, JSON.stringify(base), 'utf8')
console.log(`Gravado: ${novas.length} vagas.`)
process.exit(0)
