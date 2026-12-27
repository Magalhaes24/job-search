import { initializeApp } from 'firebase/app'
import { getAnalytics, isSupported } from 'firebase/analytics'
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth, onAuthStateChanged, signInWithEmailAndPassword } from 'firebase/auth'
import { connectFirestoreEmulator, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore'

// `npm run dev:emulador`: a app inteira contra um Firebase local, com um projeto «demo-» que não chega ao verdadeiro.
const EMULADOR = import.meta.env.VITE_EMULADOR

const firebaseConfig = {
  apiKey: 'AIzaSyClboYRMWQZQg71SdH0962ht94jxqX328o',
  authDomain: 'job-search-ce7e0.firebaseapp.com',
  projectId: 'job-search-ce7e0',
  storageBucket: 'job-search-ce7e0.firebasestorage.app',
  messagingSenderId: '198084748549',
  appId: '1:198084748549:web:7f18ef475fc2e042a7436c',
  measurementId: 'G-V5QGLDY3K7',
}
if (EMULADOR) firebaseConfig.projectId = EMULADOR

// Em desenvolvimento (npm run dev) o padrão é o utilizador de teste; na versão
// publicada é a Chancha. O endereço aceita ?perfil=teste ou ?perfil=chancha.
const pedido = new URLSearchParams(window.location.search).get('perfil')
export const PERFIL =
  pedido === 'teste' || pedido === 'chancha' ? pedido : import.meta.env.DEV ? 'teste' : 'chancha'
export const EM_TESTE = PERFIL === 'teste'

// Painel de admin (para quem faz as candidaturas por ela): endereço com ?modo=admin.
// Trabalha sobre os mesmos dados do perfil escolhido. Na versão da Chancha entra com uma
// conta própria, cuja palavra-passe é pedida no ecrã de entrada.
export const ADMIN = new URLSearchParams(window.location.search).get('modo') === 'admin'
export const ADMIN_EMAIL = 'admin@job-search.app'
export const ADMIN_PRECISA_LOGIN = ADMIN && PERFIL === 'chancha'

// Cada conta tem a sua sessão. O Firebase partilha a sessão entre separadores do mesmo browser: com o admin e o site
// abertos ao mesmo tempo, o último a entrar tirava o outro da conta e o servidor recusava-lhe as gravações.
// O site da Chancha fica com a sessão de sempre, para não perder o que tenha por enviar.
export const app = initializeApp(firebaseConfig, EM_TESTE ? 'teste' : ADMIN ? 'admin' : undefined)

// Cache local persistente: as escritas feitas sem rede ficam em fila e sincronizam depois.
let _db
try {
  _db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    ignoreUndefinedProperties: true, // um campo sem valor não pode fazer falhar a gravação inteira
  })
} catch {
  _db = initializeFirestore(app, { ignoreUndefinedProperties: true })
}
export const db = _db
export const auth = getAuth(app)
if (EMULADOR) {
  connectFirestoreEmulator(db, '127.0.0.1', Number(import.meta.env.VITE_EMULADOR_PORTA) || 8080)
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
}

isSupported()
  .then((ok) => ok && !EMULADOR && getAnalytics(app))
  .catch(() => {})

// Dois utilizadores fixos, cada um com os seus dados em users/<id>/...
// As palavras-passe vêm de .env.local (VITE_SENHA_CHANCHA e VITE_SENHA_TESTE), que não vai para o git.
//  - chancha: o utilizador real (versão publicada).
//  - teste: para desenvolver e experimentar sem tocar nos dados dela.
const UTILIZADORES = {
  chancha: { id: 'chancha', email: 'chancha@job-search.app', password: import.meta.env.VITE_SENHA_CHANCHA || '' },
  teste: { id: 'teste', email: 'teste@job-search.app', password: import.meta.env.VITE_SENHA_TESTE || '' },
}

export const USER_ID = UTILIZADORES[PERFIL].id
export const USER_EMAIL = UTILIZADORES[PERFIL].email

export async function adminAtual() {
  await auth.authStateReady()
  return auth.currentUser?.email === ADMIN_EMAIL
}

/** Entra (ou cria a conta, na primeira vez) como admin. Devolve null se correu bem, ou uma mensagem de erro. */
export async function entrarAdmin(password, criar = false) {
  try {
    if (criar) await createUserWithEmailAndPassword(auth, ADMIN_EMAIL, password)
    else await signInWithEmailAndPassword(auth, ADMIN_EMAIL, password)
    return null
  } catch (e) {
    const c = e?.code || ''
    if (c === 'auth/user-not-found') return 'nao-existe'
    if (c === 'auth/invalid-credential' || c === 'auth/wrong-password') return 'Palavra-passe errada.'
    if (c === 'auth/email-already-in-use') return 'A conta já existe. Usa a palavra-passe que definiste.'
    if (c === 'auth/weak-password') return 'Escolhe uma palavra-passe com pelo menos 6 caracteres.'
    if (c === 'auth/operation-not-allowed') return 'Ativa «Email/palavra-passe» em Authentication no Firebase.'
    if (c === 'auth/too-many-requests') return 'Demasiadas tentativas. Espera um pouco.'
    return 'Não consegui entrar. Verifica a ligação.'
  }
}

export const sairAdmin = () => auth.signOut()

/** O admin saiu, noutro separador ou porque a conta mudou: volta ao ecrã de entrada. */
export const aoMudarAdmin = (f) => onAuthStateChanged(auth, (u) => f(u?.email === ADMIN_EMAIL))

const SEM_REDE = new Set(['auth/network-request-failed', 'auth/timeout', 'auth/internal-error', 'auth/too-many-requests'])

/**
 * Entra com o utilizador do perfil e cria-o na primeira vez. Devolve 'ok', 'sem-rede' (vale a pena tentar outra vez)
 * ou 'sem-auth' (a conta recusou a entrada).
 */
export async function entrar() {
  if (ADMIN_PRECISA_LOGIN) return (await adminAtual()) ? 'ok' : 'sem-auth'
  const { email, password } = UTILIZADORES[PERFIL]
  // Sessão já aberta neste dispositivo: serve, mesmo sem rede.
  try {
    await auth.authStateReady()
    if (auth.currentUser?.email === email) return 'ok'
  } catch { /* segue para a entrada normal */ }
  if (!password) return 'sem-auth'
  const tentar = (f) => f(auth, email, password).then(() => null, (e) => e?.code || 'auth/internal-error')
  let erro = await tentar(signInWithEmailAndPassword)
  if (erro === 'auth/user-not-found' || erro === 'auth/invalid-credential') {
    erro = await tentar(createUserWithEmailAndPassword)
    // Outro separador criou a conta neste instante: agora já dá para entrar.
    if (erro === 'auth/email-already-in-use') erro = await tentar(signInWithEmailAndPassword)
  }
  return !erro ? 'ok' : SEM_REDE.has(erro) ? 'sem-rede' : 'sem-auth'
}
