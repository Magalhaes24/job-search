// Ligação ao Firestore com a conta da Chancha, partilhada pelos scripts de dados.
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/** [, email, palavra-passe] de uma conta fixa. A palavra-passe vem de .env.local, que não vai para o git. */
export function credenciais(conta) {
  let env = ''
  try { env = readFileSync(join(raiz, '.env.local'), 'utf8') } catch { /* tratado abaixo */ }
  const senha = new RegExp(`^VITE_SENHA_${conta.toUpperCase()}=(['"]?)(.*)\\1\\s*$`, 'm').exec(env)?.[2]
  if (!senha) throw new Error(`Falta VITE_SENHA_${conta.toUpperCase()} em .env.local.`)
  return [null, `${conta}@job-search.app`, senha]
}

/**
 * Com FIRESTORE_EMULATOR_HOST definido, liga ao Firebase local (projeto «demo-vagas») e nunca ao verdadeiro.
 * Devolve também `projeto` e `emulador`, para quem grava saber onde está.
 */
export async function ligar() {
  const local = process.env.FIRESTORE_EMULATOR_HOST
  if (local) {
    const { initializeApp } = await import('firebase/app')
    const fs = await import('firebase/firestore')
    const projeto = 'demo-vagas'
    const db = fs.getFirestore(initializeApp({ projectId: projeto, apiKey: 'x' }))
    const [servidor, porta] = local.split(':')
    fs.connectFirestoreEmulator(db, servidor, Number(porta), { mockUserToken: { sub: 'chancha', email: 'chancha@job-search.app' } })
    return { ...fs, db, projeto, emulador: true }
  }
  const fonte = readFileSync(join(raiz, 'src/firebase.js'), 'utf8')
  const campo = (k) => new RegExp(`${k}:\\s*'([^']+)'`).exec(fonte)?.[1]
  const config = Object.fromEntries(['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'].map((k) => [k, campo(k)]))
  const m = credenciais('chancha')
  const { initializeApp } = await import('firebase/app')
  const { getAuth, signInWithEmailAndPassword } = await import('firebase/auth')
  const fs = await import('firebase/firestore')
  const app = initializeApp(config)
  await signInWithEmailAndPassword(getAuth(app), m[1], m[2])
  return { ...fs, db: fs.getFirestore(app), projeto: config.projectId, emulador: false }
}
