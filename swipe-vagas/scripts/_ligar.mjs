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

export async function ligar() {
  const fonte = readFileSync(join(raiz, 'src/firebase.js'), 'utf8')
  const campo = (k) => new RegExp(`${k}:\\s*'([^']+)'`).exec(fonte)?.[1]
  const config = Object.fromEntries(['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'].map((k) => [k, campo(k)]))
  const m = credenciais('chancha')
  const { initializeApp } = await import('firebase/app')
  const { getAuth, signInWithEmailAndPassword } = await import('firebase/auth')
  const fs = await import('firebase/firestore')
  const app = initializeApp(config)
  await signInWithEmailAndPassword(getAuth(app), m[1], m[2])
  return { db: fs.getFirestore(app), ...fs }
}
