// Regras do Firestore, contra o emulador: npm run testar:regras. (Com o emulador já aberto: node tests/regras-firestore.mjs)
import { deleteApp, initializeApp } from 'firebase/app'
import { connectFirestoreEmulator, deleteDoc, doc, getDocFromServer, getFirestore, setDoc, setLogLevel } from 'firebase/firestore'

setLogLevel('silent')
const contas = { chancha: 'chancha@job-search.app', teste: 'teste@job-search.app', admin: 'admin@job-search.app', estranho: 'alguem@exemplo.pt', ninguem: null }
const apps = Object.fromEntries(Object.entries(contas).map(([nome, email]) => {
  const app = initializeApp({ projectId: 'demo-vagas', apiKey: 'x' }, nome)
  const db = getFirestore(app)
  connectFirestoreEmulator(db, '127.0.0.1', 8080, email ? { mockUserToken: { sub: nome, email } } : undefined)
  return [nome, { app, db }]
}))
const fazer = {
  ler: (db, p) => getDocFromServer(doc(db, p)),
  gravar: (db, p) => setDoc(doc(db, p), { id: 1, ts: 1 }, { merge: true }),
  apagar: (db, p) => deleteDoc(doc(db, p)),
}
// quem, o quê, onde, pode?
const casos = [
  ['chancha', 'gravar', 'users/chancha/decisoes/r1', true], ['chancha', 'ler', 'users/chancha/decisoes/r1', true],
  ['chancha', 'apagar', 'users/chancha/decisoes/r1', false], ['chancha', 'apagar', 'users/chancha/textos/r1', false],
  ['chancha', 'apagar', 'users/chancha/config/perfil', false], ['chancha', 'apagar', 'users/chancha/candidaturas/r1', true],
  ['chancha', 'apagar', 'users/chancha/eventos/r1', true], ['chancha', 'gravar', 'users/chancha/falhas/r1', true],
  ['chancha', 'ler', 'users/chancha/config/dossie', false], ['chancha', 'gravar', 'users/chancha/config/dossie', false],
  ['chancha', 'ler', 'users/chancha/config/perfil', true], ['chancha', 'gravar', 'users/teste/decisoes/r1', false],
  ['chancha', 'gravar', 'vagas/r1', true], ['chancha', 'apagar', 'vagas/r1', false],
  ['teste', 'gravar', 'users/teste/decisoes/r1', true], ['teste', 'apagar', 'users/teste/decisoes/r1', true],
  ['teste', 'ler', 'users/chancha/decisoes/r1', false], ['teste', 'ler', 'vagas/r1', true], ['teste', 'gravar', 'vagas/r1', false],
  ['admin', 'gravar', 'users/chancha/config/dossie', true], ['admin', 'ler', 'users/chancha/config/dossie', true],
  ['admin', 'apagar', 'users/chancha/decisoes/r1', true], ['admin', 'apagar', 'vagas/r1', true],
  ['estranho', 'ler', 'vagas/r1', false], ['estranho', 'ler', 'users/chancha/decisoes/r1', false], ['estranho', 'gravar', 'users/chancha/decisoes/r1', false],
  ['ninguem', 'ler', 'vagas/r1', false], ['ninguem', 'ler', 'users/chancha/candidaturas/r1', false], ['ninguem', 'gravar', 'outra/r1', false],
]
let falhou = 0
for (const [quem, acao, onde, pode] of casos) {
  const r = await fazer[acao](apps[quem].db, onde).then(() => true, (e) => { if (e.code !== 'permission-denied') throw e; return false })
  if (r !== pode) { falhou++; console.log(`FALHA: ${quem} ${r ? 'consegue' : 'não consegue'} ${acao} ${onde}`) }
}
console.log(`${casos.length - falhou} de ${casos.length} regras certas`)
await Promise.all(Object.values(apps).map((a) => deleteApp(a.app)))
process.exit(falhou ? 1 : 0)
