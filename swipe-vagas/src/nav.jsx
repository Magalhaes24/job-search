import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { aoVoltar } from './lib/camadas'

/** Navegação entre separadores a partir de qualquer ecrã: irPara('textos', idDaVaga). */
export const NavCtx = createContext({ irPara: () => {}, foco: null })
export const useNav = () => useContext(NavCtx)

/** Lê «#/gostei» ou «#/explorar/270». Devolve null se o endereço não apontar para um separador conhecido. */
export function lerEndereco(hash, abas) {
  const m = /^#\/([a-z-]+)(?:\/(\d+))?$/.exec(hash || '')
  if (!m || !abas.includes(m[1])) return null
  return { aba: m[1], id: m[2] ? Number(m[2]) : null }
}

export const endereco = (aba, id) => `#/${aba}${id ? `/${id}` : ''}`

/** Depois de abrir a vaga pedida no endereço, tira-lhe o número: fechar a folha não a pode voltar a abrir. */
export const largarFoco = (aba) => window.history.replaceState(window.history.state, '', endereco(aba))

/** Endereço que abre uma vaga diretamente, para enviar a alguém ou guardar. */
export const enderecoDaVaga = (id) => `${window.location.origin}${window.location.pathname}${window.location.search}${endereco('explorar', id)}`

/**
 * O separador aberto vive no endereço (#/gostei): o «Voltar» do telemóvel regressa ao ecrã anterior,
 * recarregar mantém o sítio e um endereço com o número da vaga abre-a.
 */
export function useRota(abas, inicial, chave) {
  const [rota, setRota] = useState(() => {
    const e = lerEndereco(window.location.hash, abas)
    if (e) return e
    try { const a = localStorage.getItem(chave); if (abas.includes(a)) return { aba: a, id: null } } catch { /* ok */ }
    return { aba: inicial, id: null }
  })
  const atual = useRef(rota.aba)
  atual.current = rota.aba

  useEffect(() => {
    // Ao entrar, o endereço fica certo e sem folhas penduradas de uma visita anterior.
    window.history.replaceState({ camadas: 0 }, '', endereco(rota.aba, rota.id))
    const f = () => {
      const fechou = aoVoltar()
      const e = lerEndereco(window.location.hash, abas)
      if (fechou && (!e || (e.aba === atual.current && !e.id))) return // só fechou a folha; o ecrã é o mesmo
      if (e) setRota((r) => (r.aba === e.aba && r.id === e.id ? r : e))
      else window.history.replaceState({ camadas: 0 }, '', endereco(atual.current)) // endereço que não existe: fica no ecrã onde estava
    }
    window.addEventListener('popstate', f)
    return () => window.removeEventListener('popstate', f)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { try { localStorage.setItem(chave, rota.aba) } catch { /* ok */ } }, [chave, rota.aba])

  const irPara = useCallback((aba, id = null) => {
    const camadas = window.history.state?.camadas ?? 0
    // Com uma folha aberta, a entrada da folha dá lugar ao novo ecrã: «Voltar» regressa ao de antes.
    if (camadas > 0) window.history.replaceState({ camadas: 0 }, '', endereco(aba, id))
    else if (window.location.hash !== endereco(aba, id)) window.history.pushState({ camadas: 0 }, '', endereco(aba, id))
    setRota({ aba, id })
    window.scrollTo?.(0, 0)
  }, [])

  return { aba: rota.aba, id: rota.id, irPara }
}
