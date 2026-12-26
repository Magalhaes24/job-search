import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { abrirCamada, camadaDeCima } from '../lib/camadas'

const Ctx = createContext(() => Promise.resolve(true))

/**
 * Substitui window.confirm por um diálogo do próprio site.
 * Uso: const confirmar = useConfirmar(); if (await confirmar({ titulo, texto, acao, perigo })) ...
 */
export const useConfirmar = () => useContext(Ctx)

export function ConfirmarProvider({ children }) {
  const [p, setP] = useState(null)
  const resolver = useRef(null)
  const cancelar = useRef(null)

  const confirmar = useCallback((opcoes) => new Promise((res) => {
    resolver.current?.(false) // um segundo pedido cancela o primeiro, para nenhum ficar à espera
    resolver.current = res
    setP(typeof opcoes === 'string' ? { titulo: opcoes } : opcoes)
  }), [])

  const fechar = useCallback((ok) => {
    resolver.current?.(ok)
    resolver.current = null
    setP(null)
  }, [])

  useEffect(() => {
    if (!p) return
    const antes = document.activeElement
    const cancela = () => fechar(false)
    const largar = abrirCamada(cancela)
    const t = setTimeout(() => cancelar.current?.focus({ preventScroll: true }), 60)
    const f = (e) => {
      if (!camadaDeCima(cancela)) return
      if (e.key === 'Escape') { e.stopPropagation(); cancela() }
      if (e.key === 'Tab') {
        const fs = [...document.querySelectorAll('.confirma-caixa button')]
        if (!fs.length) return
        const i = fs.indexOf(document.activeElement)
        e.preventDefault()
        fs[(i + (e.shiftKey ? -1 : 1) + fs.length) % fs.length].focus()
      }
    }
    window.addEventListener('keydown', f)
    return () => {
      clearTimeout(t)
      window.removeEventListener('keydown', f)
      largar()
      antes?.focus?.({ preventScroll: true })
    }
  }, [p, fechar])

  return (
    <Ctx.Provider value={confirmar}>
      {children}
      <AnimatePresence>
        {p && (
          <motion.div className="confirma-fundo" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => fechar(false)}>
            <motion.div
              className="confirma-caixa" role="alertdialog" aria-modal="true" aria-labelledby="confirma-t" aria-describedby={p.texto ? 'confirma-d' : undefined}
              initial={{ opacity: 0, scale: 0.94, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 460, damping: 36 }} onClick={(e) => e.stopPropagation()}
            >
              <h3 id="confirma-t">{p.titulo}</h3>
              {p.texto && <p id="confirma-d">{p.texto}</p>}
              <div className="confirma-acoes">
                <button ref={cancelar} className="btn" onClick={() => fechar(false)}>{p.cancelar || 'Cancelar'}</button>
                <button className={`btn ${p.perigo ? 'perigo' : 'primario'}`} onClick={() => fechar(true)}>{p.acao || 'Confirmar'}</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Ctx.Provider>
  )
}
