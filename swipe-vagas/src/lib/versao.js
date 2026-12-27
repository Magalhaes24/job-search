// App instalada: abre sem rede e sabe quando há uma versão nova publicada.

const MEIA_HORA = 30 * 60000
let avisar = () => {}
let haNova = false

/** Regista a função a chamar quando houver versão nova. Se já houver, chama-a logo. */
export const aoHaverVersaoNova = (f) => { avisar = f; if (haNova) f(); return () => { avisar = () => {} } }

const PRINCIPAL = /assets\/(index-[\w-]+\.js)/

/**
 * Compara o site aberto com o que está publicado. Os avisos do browser não chegam: às vezes demora a ativar a versão nova,
 * e também avisava quem já a tinha aberto. O `?v=` faz o pedido passar ao lado do que está guardado no dispositivo.
 */
async function verVersao() {
  const minha = PRINCIPAL.exec(document.querySelector('script[src*="assets/index-"]')?.src)?.[1]
  if (haNova || !minha) return
  const publicada = await fetch(`./index.html?v=${Date.now()}`, { cache: 'no-store' }).then((r) => (r.ok ? r.text() : ''), () => '')
  const outra = PRINCIPAL.exec(publicada)?.[1]
  if (!outra || outra === minha) return
  haNova = true
  avisar()
}

export function instalarApp() {
  if (!import.meta.env.PROD) return
  let ultima = Date.now()
  let registo = null
  // Um site instalado pode ficar dias aberto: ao voltar a ele, procura versão nova.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || Date.now() - ultima < MEIA_HORA) return
    ultima = Date.now()
    verVersao()
    registo?.update().catch(() => {})
  })
  if (!('serviceWorker' in navigator)) return
  navigator.serviceWorker.addEventListener('controllerchange', verVersao)
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
    registo = reg
    reg.addEventListener('updatefound', verVersao)
  }).catch(() => { /* sem service worker, o site funciona na mesma, mas só com rede */ })
  // Pede ao browser para não apagar os dados guardados quando faltar espaço. Só na app instalada, onde não faz perguntas.
  if (window.matchMedia?.('(display-mode: standalone)').matches) navigator.storage?.persist?.().catch(() => {})
}
