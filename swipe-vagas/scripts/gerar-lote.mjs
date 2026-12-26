// Gera documentos de candidatura em lote com a equipa de agentes (Ollama) e, com --gravar, guarda-os em Textos.
//
// Uso (a partir da pasta swipe-vagas, com o Ollama aberto e com sessão iniciada):
//   node scripts/gerar-lote.mjs --pasta <pasta de saída> [--gravar] [--tipos carta,emailCandidatura] <id> <id> ...
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { build } from 'esbuild'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { tmpdir } from 'node:os'
import { credenciais } from './_ligar.mjs'

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const val = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null }
const gravar = args.includes('--gravar')
const pasta = resolve(val('--pasta') || join(tmpdir(), 'textos-lote'))
const tipos = (val('--tipos') || 'carta').split(',')
const ids = args.filter((a, i) => /^\d+$/.test(a) && !['--pasta', '--tipos'].includes(args[i - 1])).map(Number)
if (!ids.length) { console.error('Indica pelo menos um id de vaga.'); process.exit(1) }
mkdirSync(pasta, { recursive: true })

const saida = join(tmpdir(), `swipe-lote-${Date.now()}.mjs`)
await build({
  stdin: { contents: "export { gerarDocumento, TIPOS } from './src/lib/agentes.js'", resolveDir: raiz },
  bundle: true, platform: 'node', format: 'esm', outfile: saida, logLevel: 'error',
})
const { gerarDocumento } = await import(pathToFileURL(saida).href)

const fonte = readFileSync(join(raiz, 'src/firebase.js'), 'utf8')
const campo = (k) => new RegExp(`${k}:\\s*'([^']+)'`).exec(fonte)?.[1]
const config = Object.fromEntries(['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'].map((k) => [k, campo(k)]))
const m = credenciais('chancha')
const { initializeApp } = await import('firebase/app')
const { getAuth, signInWithEmailAndPassword } = await import('firebase/auth')
const { getFirestore, doc, getDoc, setDoc } = await import('firebase/firestore')
const app = initializeApp(config)
await signInWithEmailAndPassword(getAuth(app), m[1], m[2])
const db = getFirestore(app)
const perfil = (await getDoc(doc(db, 'users', 'chancha', 'config', 'perfil'))).data()
const base = JSON.parse(readFileSync(join(raiz, 'src/data/vagas.json'), 'utf8'))
const CHAVE = { carta: 'carta', emailCandidatura: 'emailCandidatura', seguimento: 'emailSeguimento' }

for (const id of ids) {
  let v = base.find((x) => x.id === id)
  const r = await getDoc(doc(db, 'vagas', String(id)))
  if (r.exists()) v = { ...(v || {}), ...r.data() }
  if (!v) { console.log(`#${id}: vaga não encontrada`); continue }
  let briefing
  const ficheiros = {}
  for (const tipo of tipos) {
    const t0 = Date.now()
    try {
      const res = await gerarDocumento({ vaga: v, tipo, perfil, briefing, extras: {}, onEvento: (e) => { if (e.agente === 'humanizador' && (e.estado === 'aviso' || e.estado === 'feito')) console.log(`   humanizador: ${e.estado === 'feito' ? 'aplicado' : e.avisos?.[0]}`) } })
      briefing = res.briefing || briefing
      writeFileSync(join(pasta, `${String(id).padStart(3, '0')}_${tipo}.txt`), res.texto, 'utf8')
      ficheiros[CHAVE[tipo]] = res.texto
      console.log(`#${id} ${v.empresa} | ${tipo} | ${res.lingua} | ${Math.round((Date.now() - t0) / 1000)} s | avisos: ${res.avisos.length ? res.avisos.join(' / ') : 'nenhum'}`)
    } catch (e) {
      console.log(`#${id} ${v.empresa} | ${tipo} | ERRO: ${e.message}`)
    }
  }
  if (gravar && Object.keys(ficheiros).length) {
    await setDoc(doc(db, 'users', 'chancha', 'textos', String(id)), { id, ficheiros, ts: Date.now() }, { merge: true })
  }
}
console.log('Fim.')
process.exit(0)
