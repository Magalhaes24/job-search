import { collection, doc, getDocs, limit, orderBy, query, setDoc } from 'firebase/firestore'
import { ADMIN, db, USER_ID } from './firebase'
import { resumirFalha } from './lib/falhas'

// Falhas do site no dispositivo de quem o usa. Ficam em users/<id>/falhas e o admin vê-as em «Dados».
export function registarFalha(erro) {
  const f = resumirFalha(erro)
  if (!f) return
  const ts = Date.now()
  const versao = document.querySelector('script[src*="index-"]')?.src.split('/').pop() || 'desenvolvimento'
  setDoc(doc(db, 'users', USER_ID, 'falhas', String(ts)), { ...f, ts, versao, ecra: window.location.hash.slice(0, 60), modo: ADMIN ? 'admin' : 'site', browser: navigator.userAgent.slice(0, 200) }).catch(() => {})
}

export function vigiarFalhas() {
  window.addEventListener('error', (e) => e.error && registarFalha(e.error))
  window.addEventListener('unhandledrejection', (e) => registarFalha(e.reason))
}

export const lerFalhas = () => getDocs(query(collection(db, 'users', USER_ID, 'falhas'), orderBy('ts', 'desc'), limit(20))).then((r) => r.docs.map((d) => d.data()))
