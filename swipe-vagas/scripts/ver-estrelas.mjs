// Lista as vagas a que a Chancha deu estrela (prioridade) e o estado da candidatura.
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { credenciais } from './_ligar.mjs'

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const fonte = readFileSync(join(raiz, 'src/firebase.js'), 'utf8')
const campo = (k) => new RegExp(`${k}:\\s*'([^']+)'`).exec(fonte)?.[1]
const config = Object.fromEntries(['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'].map((k) => [k, campo(k)]))
const m = credenciais('chancha')
const { initializeApp } = await import('firebase/app')
const { getAuth, signInWithEmailAndPassword } = await import('firebase/auth')
const { getFirestore, collection, getDocs, doc, getDoc } = await import('firebase/firestore')
const app = initializeApp(config)
await signInWithEmailAndPassword(getAuth(app), m[1], m[2])
const db = getFirestore(app)

const decs = (await getDocs(collection(db, 'users', 'chancha', 'decisoes'))).docs.map((d) => d.data())
const estrelas = decs.filter((d) => d.star || d.estado === 'star')
console.log(`Estrelas: ${estrelas.length}`)
const recentes = [...decs].sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 5)
console.log('Últimas decisões:', recentes.map((d) => `#${d.id} ${d.estado}${d.star ? ' ★' : ''} ${new Date(d.ts).toISOString()}`).join(' | '))
for (const d of estrelas) {
  const v = (await getDoc(doc(db, 'vagas', String(d.id)))).data()
  const c = (await getDoc(doc(db, 'users', 'chancha', 'candidaturas', String(d.id)))).data()
  console.log(`\n★ #${d.id} ${v?.empresa} | ${v?.role} | ${v?.cidade}, ${v?.pais} | ${new Date(d.ts).toISOString()}`)
  console.log(`  link: ${v?.link}`)
  console.log(`  ativa: ${v?.ativa} | estado: ${v?.estado} | candidatura: ${c?.estado || 'nenhuma'}`)
}
process.exit(0)
