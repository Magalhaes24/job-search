// Verifica se as ligações das vagas ainda funcionam e se a página diz que a vaga acabou.
// Grava no Firestore: verificadaEm, verificacao («ligação ok», «possivelmente fechada», «ligação morta», «inconclusiva») e verificacaoNota.
// Não fecha vagas sozinho: quem decide é uma pessoa (a página pode precisar de JavaScript para mostrar o aviso).
//
// Uso (a partir de swipe-vagas):
//   node scripts/verificar-vagas.mjs                 só as vagas de que a Chancha gostou e que estão ativas
//   node scripts/verificar-vagas.mjs --todas         todas as vagas ativas
//   node scripts/verificar-vagas.mjs --gravar        grava o resultado (sem isto só mostra)
//   node scripts/verificar-vagas.mjs --gravar 24 158 só estas
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { credenciais } from './_ligar.mjs'

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const gravar = args.includes('--gravar')
const todas = args.includes('--todas')
const ids = args.filter((a) => /^\d+$/.test(a)).map(Number)

const FECHADA = /no longer available|no longer accepting|position (has been|is) (filled|closed)|job (is )?(closed|expired)|posting (has )?expired|applications? (are )?closed|vaga (encerrada|preenchida|expirada)|j[aá] n[aã]o est[aá] dispon[ií]vel|oferta (encerrada|expirada)|candidaturas encerradas|this job (is|has been) (removed|unavailable)|page not found|p[aá]gina n[aã]o encontrada|job not found/i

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

const base = JSON.parse(readFileSync(join(raiz, 'src/data/vagas.json'), 'utf8'))
const porId = new Map(base.map((v) => [v.id, v]))
for (const d of (await getDocs(collection(db, 'vagas'))).docs) porId.set(Number(d.id), { ...(porId.get(Number(d.id)) || {}), ...d.data() })
const gostos = new Set((await getDocs(collection(db, 'users', 'chancha', 'decisoes'))).docs.map((d) => d.data()).filter((d) => d.estado === 'like').map((d) => d.id))

let lista = [...porId.values()].filter((v) => !v.removida && v.link && /^https?:/.test(v.link))
if (ids.length) lista = lista.filter((v) => ids.includes(v.id))
else { lista = lista.filter((v) => v.ativa === 1); if (!todas) lista = lista.filter((v) => gostos.has(v.id)) }

async function verificar(v) {
  try {
    const ctl = new AbortController()
    const t = setTimeout(() => ctl.abort(), 20000)
    const r = await fetch(v.link, { redirect: 'follow', signal: ctl.signal, headers: { 'user-agent': 'Mozilla/5.0 (verificador de vagas)', 'accept-language': 'pt-PT,en;q=0.8' } })
    clearTimeout(t)
    if (r.status === 404 || r.status === 410) return ['ligação morta', `HTTP ${r.status}`]
    if (r.status >= 400) return ['inconclusiva', `HTTP ${r.status} (o site pode bloquear leituras automáticas)`]
    const txt = (await r.text()).slice(0, 400000)
    const achou = FECHADA.exec(txt.replace(/<[^>]+>/g, ' '))
    if (achou) return ['possivelmente fechada', `a página diz «${achou[0].slice(0, 60)}»`]
    const so = txt.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
    if (so.length < 800) return ['inconclusiva', 'a página precisa de JavaScript para mostrar a vaga']
    return ['ligação ok', 'a página abre e não indica que esteja fechada']
  } catch (e) {
    return ['inconclusiva', `não consegui abrir (${e.name === 'AbortError' ? 'demorou demasiado' : e.message})`]
  }
}

const hoje = new Date().toISOString().slice(0, 10)
let n = 0
for (let i = 0; i < lista.length; i += 6) {
  const lote = lista.slice(i, i + 6)
  const res = await Promise.all(lote.map(verificar))
  for (const [j, v] of lote.entries()) {
    const [estado, nota] = res[j]
    console.log(`#${v.id} ${v.empresa} | ${estado} | ${nota}`)
    if (gravar) { await setDoc(doc(db, 'vagas', String(v.id)), { id: v.id, verificadaEm: hoje, verificacao: estado, verificacaoNota: nota }, { merge: true }); n++ }
  }
}
console.log(gravar ? `Gravado em ${n} vagas.` : `Simulação (${lista.length} vagas). Acrescenta --gravar para guardar.`)
process.exit(0)
