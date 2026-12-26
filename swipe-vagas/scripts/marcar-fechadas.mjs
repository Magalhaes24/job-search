// Marca vagas como já não disponíveis: ficam visíveis no site, com o aviso e a nota do motivo.
// Uso: node scripts/marcar-fechadas.mjs [lista.json] [--gravar]
// Com uma lista ({ data, fechadas: { id: [estado, motivo, prazo?] } }) usa-a em vez da que está aqui em baixo.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { credenciais } from './_ligar.mjs'

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const gravar = process.argv.includes('--gravar')
const ficheiro = process.argv.slice(2).find((a) => a.endsWith('.json'))
const lista = ficheiro ? JSON.parse(readFileSync(resolve(ficheiro), 'utf8')) : null
const DATA = lista?.data || '09-11-2026'
const FECHADAS = lista?.fechadas || {
  1: ['Prazo expirado', 'Oferta já não está disponível no site da Rothschild & Co.'],
  2: ['Prazo expirado', 'Oferta já não está disponível no site da Rothschild & Co.'],
  135: ['Prazo expirado', 'Oferta da Mediobanca já não está disponível (a Mediobanca tem agora outras vagas, como Milão e Frankfurt).'],
  160: ['Prazo expirado', 'Oferta da Accenture já não está disponível; há vagas parecidas em Lisboa (ver #225 e #226).'],
  162: ['Prazo expirado', 'Prazo da oferta da Mastercard terminou a 25-10; sem vagas de estágio em Portugal neste momento.'],
  164: ['Prazo expirado', 'A página da vaga da CCEP já não existe; sem programa de graduados em Portugal.'],
  165: ['Prazo expirado', 'Página da CP já não existe. O programa CPTrainUP 2026 fechou a 18-09-2026.'],
  167: ['Prazo expirado', 'Oferta da Auchan já não está disponível; sem programa de trainees aberto em 2026.'],
  168: ['Prazo expirado', 'Oferta da AstraZeneca já não está disponível; sem vagas de estágio em Lisboa.'],
  171: ['Prazo expirado', 'Oferta da CGD preenchida ou fechada; sem estágios abertos.'],
  177: ['Prazo expirado', 'Oferta da BNP Paribas já preenchida.'],
  216: ['Prazo expirado', 'Oferta da BNP Paribas fechou a 13 de setembro.'],
  218: ['Prazo expirado', 'Hilton: «This job is no longer available».'],
  78: ['Prazo expirado', 'Oferta (jobup) já não está disponível.'],
  175: ['Prazo expirado', 'Oferta (iAgora) já não está disponível.'],
  176: ['Prazo expirado', 'Oferta (iAgora) já não está disponível.'],
  186: ['Prazo expirado', 'Oferta (iAgora) já não está disponível.'],
  187: ['Prazo expirado', 'Oferta (iAgora) já não está disponível.'],
  194: ['Prazo expirado', 'Oferta (iAgora) já não está disponível.'],
  36: ['Prazo expirado', 'Não há vaga concreta de estágio no site do Santander; só páginas gerais de carreiras.'],
  222: ['Prazo expirado', 'Sem canal de candidatura (só contacto geral por email).'],
  223: ['Prazo expirado', 'Sem canal de candidatura (só contacto geral por email).'],
  265: ['Prazo expirado', 'A página da vaga no Workday da Mastercard já não existe e a pesquisa de Lisboa não devolve o programa Launch Graduate 2027.'],
  291: ['Prazo expirado', 'Já não aparece no quadro oficial de vagas da Feedzai (verificado a 16-11-2026). Só havia referências em agregadores.'],
  22: ['Monitorizar (não aberta)', 'Sem traineeships abertos no portal do EIB. Voltar a ver quando abrir a sessão de março-abril de 2027.'],
}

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
let n = 0
for (const [idTxt, [estado, motivo, prazo]] of Object.entries(FECHADAS)) {
  const id = Number(idTxt)
  const local = base.find((v) => v.id === id)
  const remoto = (await getDoc(doc(db, 'vagas', idTxt))).data()
  const atual = { ...(local || {}), ...(remoto || {}) }
  if (!atual.id) { console.log(`#${id}: não encontrada`); continue }
  const nota = `[${DATA}] ${motivo}`
  const notas = String(atual.notas || '').includes(nota) ? atual.notas : [nota, atual.notas].filter(Boolean).join(' ')
  const patch = { id, ativa: 0, estado, notas, deadline: prazo || (atual.deadline && atual.deadline !== 'Não indicado' ? atual.deadline : estado === 'Prazo expirado' ? 'Já não disponível' : atual.deadline) }
  console.log(`#${id} ${atual.empresa}: ${estado}`)
  n++
  if (gravar) {
    await setDoc(doc(db, 'vagas', idTxt), patch, { merge: true })
    if (local) Object.assign(local, patch)
  }
}
if (gravar) writeFileSync(caminho, JSON.stringify(base), 'utf8')
console.log(gravar ? `Gravado: ${n} vagas.` : 'Simulação, nada gravado.')
process.exit(0)
