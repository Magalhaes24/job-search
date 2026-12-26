// Importa vagas de ficheiros Excel para o Firestore, com as mesmas regras do modo admin do site.
//
// Uso (a partir da pasta swipe-vagas):
//   node scripts/importar-excel.mjs ../novas-vagas/lisboa-1.xlsx ../novas-vagas/lisboa-2.xlsx          (simulação, não grava)
//   --so-lisboa   importa só as vagas cuja cidade é Lisboa ou Grande Lisboa
//   node scripts/importar-excel.mjs --gravar ../novas-vagas/lisboa-1.xlsx ../novas-vagas/lisboa-2.xlsx
//
// Entra no Firestore com a conta da Chancha, que é a que o próprio site usa para guardar vagas.
import { readFileSync } from 'node:fs'
import { build } from 'esbuild'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { credenciais } from './_ligar.mjs'

const aqui = dirname(fileURLToPath(import.meta.url))
const raiz = resolve(aqui, '..')
const args = process.argv.slice(2)
const gravar = args.includes('--gravar')
const soLisboa = args.includes('--so-lisboa')
const ficheiros = args.filter((a) => !a.startsWith('--'))
if (!ficheiros.length) { console.error('Indica pelo menos um ficheiro .xlsx.'); process.exit(1) }

// As funções do site (leitura do Excel, planeamento e estimativas) são compiladas à parte para correrem em Node.
const saida = join(tmpdir(), `swipe-importar-${Date.now()}.mjs`)
await build({
  stdin: {
    contents: "export { lerExcel, planearImportacao } from './src/lib/excel.js'; export { completarVaga } from './src/lib/vaga.js'",
    resolveDir: raiz,
  },
  bundle: true, platform: 'node', format: 'esm', outfile: saida, logLevel: 'error',
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
})
const { lerExcel, planearImportacao, completarVaga } = await import(pathToFileURL(saida).href)

const { initializeApp } = await import('firebase/app')
const { getAuth, signInWithEmailAndPassword } = await import('firebase/auth')
const { getFirestore, collection, getDocs, writeBatch, doc } = await import('firebase/firestore')

// Configuração e conta da Chancha lidas do próprio código do site.
const fonte = readFileSync(join(raiz, 'src/firebase.js'), 'utf8')
const campo = (k) => new RegExp(`${k}:\\s*'([^']+)'`).exec(fonte)?.[1]
const config = Object.fromEntries(['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'].map((k) => [k, campo(k)]))
const chancha = credenciais('chancha')
if (!config.projectId || !chancha) { console.error('Não consegui ler a configuração de src/firebase.js.'); process.exit(1) }

const app = initializeApp(config)
await signInWithEmailAndPassword(getAuth(app), chancha[1], chancha[2])
const db = getFirestore(app)

// Vagas já existentes: as do ficheiro base mais as que estão no Firestore.
const base = JSON.parse(readFileSync(join(raiz, 'src/data/vagas.json'), 'utf8'))
const remotas = (await getDocs(collection(db, 'vagas'))).docs.map((d) => d.data())
const porId = new Map(base.map((v) => [v.id, v]))
for (const r of remotas) if (r?.id != null) porId.set(Number(r.id), { ...(porId.get(Number(r.id)) || {}), ...r })
const existentes = [...porId.values()].filter((v) => !v.removida)

const importadas = []
for (const f of ficheiros) {
  const ficheiro = { arrayBuffer: async () => { const b = readFileSync(resolve(f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) } }
  const r = await lerExcel(ficheiro)
  r.avisos.forEach((a) => console.warn(`${f}: ${a}`))
  console.log(`${f}: ${r.vagas.length} linhas`)
  importadas.push(...r.vagas)
}

const GRANDE_LISBOA = /lisboa|oeiras|cascais|amadora|sintra|almada|carnaxide|alges|parque das na|loures|odivelas|barreiro|seixal/i
const escolhidas = soLisboa ? importadas.filter((v) => GRANDE_LISBOA.test(v.cidade || '')) : importadas
if (soLisboa) console.log(`Filtro Lisboa: ${escolhidas.length} de ${importadas.length} linhas.`)
const plano = planearImportacao(escolhidas, existentes)
const conta = (t) => plano.filter((p) => p.tipo === t).length
console.log(`\nNovas: ${conta('nova')} · a atualizar: ${conta('atualiza')} · iguais: ${conta('igual')} · ignoradas: ${conta('ignorada')}`)
plano.filter((p) => p.tipo === 'ignorada').forEach((p) => console.log(`  ignorada (linha ${p.linha}): ${p.motivo}`))

// Repetidas dentro dos próprios ficheiros (mesma empresa e função): fica a primeira.
const norm = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const vistos = new Set()
const novas = []
for (const p of plano.filter((x) => x.tipo === 'nova')) {
  const k = `${norm(p.dados.empresa)}|${norm(p.dados.role)}`
  if (vistos.has(k)) { console.log(`  repetida nos ficheiros: ${p.dados.empresa} · ${p.dados.role}`); continue }
  vistos.add(k)
  novas.push(p.dados)
}

let prox = Math.max(0, ...existentes.map((v) => Number(v.id))) + 1
const prontas = novas.map((v) => completarVaga({ ...v, id: v.id ? Number(v.id) : prox++ }))
console.log(`A gravar ${prontas.length} vagas novas, com ids ${prontas[0]?.id ?? '-'} a ${prontas.at(-1)?.id ?? '-'}.`)

if (!gravar) {
  console.log('\nSimulação: nada foi gravado. Acrescenta --gravar para escrever no Firestore.')
  process.exit(0)
}
for (let i = 0; i < prontas.length; i += 400) {
  const lote = writeBatch(db)
  prontas.slice(i, i + 400).forEach((v) => lote.set(doc(db, 'vagas', String(v.id)), v, { merge: true }))
  await lote.commit()
}
const depois = (await getDocs(collection(db, 'vagas'))).size
console.log(`Gravado. O Firestore tem agora ${depois} documentos em «vagas».`)
process.exit(0)
