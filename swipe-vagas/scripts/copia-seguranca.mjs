// Guarda uma cópia completa do Firestore (vagas, decisões, candidaturas, textos, eventos) em copias/.
// Uso: node scripts/copia-seguranca.mjs
import { mkdirSync, writeFileSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'
import { ligar, raiz } from './_ligar.mjs'

const { db, collection, doc, getDoc, getDocs } = await ligar()
const ler = async (...p) => Object.fromEntries((await getDocs(collection(db, ...p))).docs.map((d) => [d.id, d.data()]))
const c = { feitaEm: new Date().toISOString(), vagas: await ler('vagas') }
for (const n of ['decisoes', 'candidaturas', 'textos', 'eventos', 'conquistas']) c[n] = await ler('users', 'chancha', n)
// Na configuração só o perfil: o dossiê é exclusivo do admin (ver firestore.rules) e tem cópia em dados-privados/.
const perfil = await getDoc(doc(db, 'users', 'chancha', 'config', 'perfil'))
c.config = perfil.exists() ? { perfil: perfil.data() } : {}
const pasta = join(raiz, 'copias')
mkdirSync(pasta, { recursive: true })
const nome = c.feitaEm.slice(0, 16).replace(/[:T]/g, '-')
writeFileSync(join(pasta, `firestore-${nome}.json`), JSON.stringify(c), 'utf8')
copyFileSync(join(raiz, 'src/data/vagas.json'), join(pasta, `vagas-base-${nome}.json`))
console.log(`copias/firestore-${nome}.json`, Object.entries(c).filter(([, v]) => typeof v === 'object').map(([k, v]) => `${k}: ${Object.keys(v).length}`).join(' | '))
process.exit(0)
