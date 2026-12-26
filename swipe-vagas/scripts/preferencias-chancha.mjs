// Mostra o que a Chancha gosta (países, cidades, áreas, tipos de empresa), a partir das decisões no Firestore.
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
const { getFirestore, collection, getDocs } = await import('firebase/firestore')
const app = initializeApp(config)
await signInWithEmailAndPassword(getAuth(app), m[1], m[2])
const db = getFirestore(app)

const base = JSON.parse(readFileSync(join(raiz, 'src/data/vagas.json'), 'utf8'))
const por = new Map(base.map((v) => [v.id, v]))
for (const d of (await getDocs(collection(db, 'vagas'))).docs) por.set(Number(d.id), { ...(por.get(Number(d.id)) || {}), ...d.data() })
const dec = (await getDocs(collection(db, 'users', 'chancha', 'decisoes'))).docs.map((d) => d.data())
const conta = (est, chave) => {
  const o = {}
  for (const d of dec.filter((x) => x.estado === est)) { const v = por.get(Number(d.id)); const k = v?.[chave] || '(vazio)'; o[k] = (o[k] || 0) + 1 }
  return Object.entries(o).sort((a, b) => b[1] - a[1])
}
console.log(`Gostos: ${dec.filter((x) => x.estado === 'like').length} | Passos: ${dec.filter((x) => x.estado === 'pass').length}`)
for (const ch of ['pais', 'cidade', 'area', 'tipoEmpresa']) {
  const g = conta('like', ch)
  const p = Object.fromEntries(conta('pass', ch))
  console.log(`\n${ch}: gostos (passos)`)
  g.slice(0, 12).forEach(([k, n]) => console.log(`  ${k}: ${n} (${p[k] || 0})`))
}
process.exit(0)
