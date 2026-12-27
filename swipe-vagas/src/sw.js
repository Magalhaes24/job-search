// Guarda a app no dispositivo, para abrir sem rede. O vite.config.js troca as duas constantes ao compilar e escreve
// o resultado em dist/sw.js. Os dados não passam por aqui: disso trata a cache do Firestore.
const VERSAO = '__VERSAO__'
const FICHEIROS = __FICHEIROS__
const CACHE = `vagas-${VERSAO}`
const ESPERA = 4000 // com rede fraca, ao fim deste tempo abre a versão guardada

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const nova = await caches.open(CACHE)
    // Ou entram todos ou nenhum: uma versão pela metade abria sem rede e falhava no primeiro ecrã.
    await Promise.all(FICHEIROS.map(async (f) => {
      const ja = f.startsWith('./assets/') && (await caches.match(f)) // o nome muda com o conteúdo, por isso serve
      const r = ja || (await fetch(f, { cache: 'reload' }))
      if (!r.ok) throw new Error(`${f}: ${r.status}`)
      await nova.put(f, r)
    }))
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    // Fica também a versão anterior: um separador que ainda a use pode pedir um ecrã que não abriu.
    const nossas = (await caches.keys()).filter((k) => k.startsWith('vagas-') && k !== CACHE)
    await Promise.all(nossas.slice(0, -1).map((k) => caches.delete(k)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (e) => {
  const { request: pedido } = e
  const url = new URL(pedido.url)
  if (pedido.method !== 'GET' || url.origin !== self.location.origin) return
  if (pedido.mode === 'navigate') { e.respondWith(abrir(pedido)); return }
  const guardado = url.href.startsWith(new URL('./assets/', self.registration.scope).href) || FICHEIROS.some((f) => new URL(f, self.registration.scope).href === url.href)
  if (guardado) e.respondWith(caches.match(pedido).then((r) => r || fetch(pedido)))
})

/** Primeiro a rede, para a versão nova entrar logo. Sem rede, ou com ela muito lenta, abre a guardada. */
async function abrir(pedido) {
  const guardada = async () => (await caches.open(CACHE)).match('./index.html')
  const rede = fetch(pedido)
  try {
    const r = await Promise.race([rede, new Promise((_, falha) => setTimeout(() => falha(new Error('lenta')), ESPERA))])
    return r.ok ? r : (await guardada()) || r
  } catch {
    return (await guardada()) || rede
  }
}
