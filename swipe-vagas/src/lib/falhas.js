const MAXIMO = 5 // por visita
const RUIDO = /ResizeObserver loop|^Script error|extension:\/\/|network-request-failed|Failed to fetch|Load failed|NetworkError|AbortError|client is offline/i
const vistas = new Set()

/** O que vale a pena guardar de um erro, ou null se for ruído (rede, extensões do browser) ou repetido. */
export function resumirFalha(erro, ja = vistas) {
  const mensagem = String(erro?.message || erro || '').slice(0, 300)
  const pilha = String(erro?.stack || '').split('\n').slice(0, 6).join('\n').slice(0, 900)
  if (!mensagem || RUIDO.test(mensagem) || RUIDO.test(pilha) || ja.has(mensagem) || ja.size >= MAXIMO) return null
  ja.add(mensagem)
  return { mensagem, pilha }
}
