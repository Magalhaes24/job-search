// Guarda o perfil da candidata no Firestore (users/<conta>/config/perfil), para o Assistente do admin o usar.
// O perfil tem dados pessoais, por isso fica na árvore privada da conta e nunca no código do site.
//
// Uso (a partir da pasta swipe-vagas):
//   node scripts/guardar-perfil.mjs ../gerar-candidaturas/dados/perfil.json chancha teste
//
// Também junta exemplos de estilo (corpo de uma carta e de um email já escritos) tirados de gerar-candidaturas/saidas.
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { credenciais } from './_ligar.mjs'

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const [caminho, ...contas] = process.argv.slice(2)
if (!caminho || !contas.length) { console.error('Uso: node scripts/guardar-perfil.mjs <perfil.json> <chancha|teste>...'); process.exit(1) }

const perfil = JSON.parse(readFileSync(resolve(caminho), 'utf8'))
delete perfil._ajuda

// Corpo de um texto já gerado: sem saudação, assunto, despedida nem assinatura.
const corpo = (t) => t
  .replace(/^\s*(Subject|Assunto):.*\n+/i, '')
  .replace(/^\s*(Dear [^\n]*|Exmos?\.[^\n]*),\s*\n+/i, '')
  .replace(/\n+\s*(Kind regards|Com os melhores cumprimentos|Cumprimentos),?[\s\S]*$/i, '')
  .trim()
const saidas = resolve(raiz, '..', 'gerar-candidaturas', 'saidas')
const pasta = (prefixo) => existsSync(saidas) ? readdirSync(saidas).find((d) => d.startsWith(prefixo)) : null
const ler = (prefixo, ficheiro) => { const d = pasta(prefixo); return d ? corpo(readFileSync(join(saidas, d, ficheiro), 'utf8')) : null }
const exemplos = {}
const pares = [['carta_pt', '171', '01_carta.txt'], ['carta_en', '012', '01_carta.txt'], ['emailCandidatura_pt', '171', '02_email_candidatura.txt'], ['emailCandidatura_en', '012', '02_email_candidatura.txt']]
for (const [k, p, f] of pares) { try { const t = ler(p, f); if (t) exemplos[k] = t } catch { /* sem exemplo */ } }
perfil.exemplos = exemplos
console.log(`Perfil de ${perfil.nome || '?'}, ${Object.keys(exemplos).length} exemplos de estilo.`)

const fonte = readFileSync(join(raiz, 'src/firebase.js'), 'utf8')
const campo = (k) => new RegExp(`${k}:\\s*'([^']+)'`).exec(fonte)?.[1]
const config = Object.fromEntries(['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'].map((k) => [k, campo(k)]))
const { initializeApp } = await import('firebase/app')
const { getAuth, signInWithEmailAndPassword, signOut } = await import('firebase/auth')
const { getFirestore, doc, setDoc, getDoc } = await import('firebase/firestore')
const app = initializeApp(config)
const auth = getAuth(app)
const db = getFirestore(app)

for (const conta of contas) {
  const m = credenciais(conta)
  if (!m) { console.error(`Conta desconhecida: ${conta}`); continue }
  await signInWithEmailAndPassword(auth, m[1], m[2])
  await setDoc(doc(db, 'users', conta, 'config', 'perfil'), perfil)
  const lido = await getDoc(doc(db, 'users', conta, 'config', 'perfil'))
  console.log(`${conta}: gravado (${lido.exists() ? 'confirmado' : 'não confirmado'}).`)
  await signOut(auth)
}
process.exit(0)
