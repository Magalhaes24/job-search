// Esconde (removida: true) as vagas que a Chancha ainda não viu: sem gosto, sem passar, sem estrela e sem candidatura.
// Não apaga nada: voltam a aparecer pelo admin, em «escondidas». Correr antes de adicionar vagas novas.
// Uso: node scripts/esconder-nao-vistas.mjs [--ate <id>] [--gravar]
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ligar, raiz } from './_ligar.mjs'

const args = process.argv.slice(2)
const gravar = args.includes('--gravar')
const ate = args.includes('--ate') ? Number(args[args.indexOf('--ate') + 1]) : Infinity
const { db, collection, getDocs, doc, writeBatch } = await ligar()
const ler = async (...c) => (await getDocs(collection(db, ...c))).docs.map((d) => ({ _id: d.id, ...d.data() }))
const [remotas, decisoes, candidaturas] = await Promise.all([ler('vagas'), ler('users', 'chancha', 'decisoes'), ler('users', 'chancha', 'candidaturas')])

const caminho = join(raiz, 'src/data/vagas.json')
const base = JSON.parse(readFileSync(caminho, 'utf8'))
const vagas = new Map(base.map((v) => [String(v.id), v]))
for (const { _id, ...v } of remotas) vagas.set(_id, { ...vagas.get(_id), ...v })

const vistas = new Set(decisoes.filter((d) => d.estado === 'like' || d.estado === 'pass' || d.star).map((d) => d._id))
for (const c of candidaturas) { vistas.add(c._id); if (c.vagaId != null) vistas.add(String(c.vagaId)) }
const alvo = [...vagas].filter(([id, v]) => !vistas.has(id) && !v.removida && Number(id) <= ate).map(([id]) => id)

console.log(`${vagas.size} vagas, ${vistas.size} vistas ou com candidatura, ${alvo.length} a esconder:`)
console.log(alvo.map((id) => `#${id} ${vagas.get(id).empresa}`).join(' | '))
if (!gravar) { console.log('Simulação, nada gravado.'); process.exit(0) }

const lote = writeBatch(db)
for (const id of alvo) lote.set(doc(db, 'vagas', id), { removida: true }, { merge: true })
await lote.commit()
const ids = new Set(alvo)
for (const v of base) if (ids.has(String(v.id))) v.removida = true
writeFileSync(caminho, JSON.stringify(base), 'utf8')
console.log(`Escondidas: ${alvo.length}.`)
process.exit(0)
