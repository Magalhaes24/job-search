// Marca candidaturas como enviadas no Firestore (conta da Chancha).
// Uso: node scripts/marcar-enviada.mjs <id> [<id> ...]
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { credenciais } from './_ligar.mjs'

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const ids = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number)
if (!ids.length) { console.error('Indica ids.'); process.exit(1) }

const fonte = readFileSync(join(raiz, 'src/firebase.js'), 'utf8')
const campo = (k) => new RegExp(`${k}:\\s*'([^']+)'`).exec(fonte)?.[1]
const config = Object.fromEntries(['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'].map((k) => [k, campo(k)]))
const m = credenciais('chancha')
const { initializeApp } = await import('firebase/app')
const { getAuth, signInWithEmailAndPassword } = await import('firebase/auth')
const { getFirestore, doc, setDoc } = await import('firebase/firestore')
const app = initializeApp(config)
await signInWithEmailAndPassword(getAuth(app), m[1], m[2])
const db = getFirestore(app)

const hoje = new Date()
const iso = (d) => d.toISOString().slice(0, 10)
const seg = new Date(hoje.getTime() + 8 * 864e5)
for (const id of ids) {
  const dados = { id, estado: 'enviada', dataEnvio: iso(hoje), seguimento: iso(seg), ts: Date.now() }
  await setDoc(doc(db, 'users', 'chancha', 'candidaturas', String(id)), dados, { merge: true })
  await setDoc(doc(db, 'users', 'chancha', 'eventos', `${Date.now()}-${id}`), { tipo: 'candidatou', id, ts: Date.now(), dia: iso(hoje) }, { merge: true })
  console.log(`#${id} marcada como enviada (${dados.dataEnvio}), seguimento ${dados.seguimento}`)
}
process.exit(0)
