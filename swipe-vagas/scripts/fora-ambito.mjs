// Marca vagas como fora do âmbito: ficam visíveis, inativas e com a nota do motivo.
// Uso: node scripts/fora-ambito.mjs "<motivo>" <id> [<id>...]
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { credenciais } from './_ligar.mjs'

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const [motivo, ...resto] = process.argv.slice(2)
const ids = resto.filter((a) => /^\d+$/.test(a)).map(Number)
if (!motivo || !ids.length) { console.error('Uso: node scripts/fora-ambito.mjs "<motivo>" <id> ...'); process.exit(1) }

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

const caminho = join(raiz, 'src/data/vagas.json')
const base = JSON.parse(readFileSync(caminho, 'utf8'))
const hoje = new Date().toISOString().slice(0, 10).split('-').reverse().join('-')
for (const id of ids) {
  const local = base.find((v) => v.id === id)
  const remoto = (await getDoc(doc(db, 'vagas', String(id)))).data()
  const atual = { ...(local || {}), ...(remoto || {}) }
  if (!atual.id) { console.log(`#${id}: não encontrada`); continue }
  const nota = `[${hoje}] Fora do âmbito: ${motivo}`
  const patch = { id, ativa: 0, estado: 'Fora do âmbito', notas: [nota, String(atual.notas || '').replace(nota, '')].filter(Boolean).join(' ').trim() }
  await setDoc(doc(db, 'vagas', String(id)), patch, { merge: true })
  if (local) Object.assign(local, patch)
  console.log(`#${id} ${atual.empresa} | ${atual.role}: fora do âmbito`)
}
writeFileSync(caminho, JSON.stringify(base), 'utf8')
process.exit(0)
