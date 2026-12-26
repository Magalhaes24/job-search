// Corrige textos de vagas no Firestore a partir de uma lista { id: { campo: { de, para } } }.
// Só muda um campo se lá estiver exatamente o texto antigo: o que alguém tenha editado entretanto fica como está.
//   node scripts/corrigir-textos.mjs scripts/textos-neutros-2026-12-26.json            (só mostra)
//   node scripts/corrigir-textos.mjs scripts/textos-neutros-2026-12-26.json --aplicar  (grava)
import { readFileSync } from 'node:fs'
import { ligar } from './_ligar.mjs'

const [ficheiro, ...resto] = process.argv.slice(2)
const lista = JSON.parse(readFileSync(ficheiro, 'utf8'))
const { db, collection, getDocs, doc, writeBatch } = await ligar()
const atuais = new Map((await getDocs(collection(db, 'vagas'))).docs.map((d) => [d.id, d.data()]))
const lote = writeBatch(db)
const conta = { mudar: 0, feitos: 0, diferentes: 0, semDoc: 0 }
for (const [id, campos] of Object.entries(lista)) {
  const v = atuais.get(id)
  if (!v) { conta.semDoc += 1; console.log(`#${id}: não está no Firestore (vale a do site)`); continue }
  const patch = {}
  for (const [k, { de, para }] of Object.entries(campos)) {
    if (v[k] === de) { patch[k] = para; conta.mudar += 1 }
    else if (v[k] === para || v[k] === undefined) conta.feitos += 1
    else { conta.diferentes += 1; console.log(`#${id} ${k}: foi editado, não mexo`) }
  }
  if (Object.keys(patch).length) lote.set(doc(db, 'vagas', id), patch, { merge: true })
}
console.log(conta)
if (resto.includes('--aplicar') && conta.mudar) { await lote.commit(); console.log('Gravado.') } else console.log('Nada foi gravado.')
process.exit(0)
