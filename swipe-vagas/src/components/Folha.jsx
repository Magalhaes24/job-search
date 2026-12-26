import { useEffect, useRef } from 'react'
import { AnimatePresence, motion, useDragControls, useMotionValue, useTransform } from 'framer-motion'
import Icon from './Icons'
import { abrirCamada, camadaDeCima } from '../lib/camadas'

/** Folha deslizante (modal), no estilo dos sheets do iOS. */
export default function Folha({ aberta, onFechar, titulo, children, largura = 640 }) {
  const fechar = useRef(null)
  const arrasto = useDragControls()
  const y = useMotionValue(0)
  const vidro = useTransform(y, [0, 520], [1, 0.12])
  const caixa = useRef(null)
  const sair = useRef(onFechar)
  sair.current = onFechar
  useEffect(() => {
    if (!aberta) return
    const antes = document.activeElement
    const fecharEsta = () => sair.current()
    const largar = abrirCamada(fecharEsta)
    const t = setTimeout(() => { if (!caixa.current?.contains(document.activeElement)) fechar.current?.focus({ preventScroll: true }) }, 80)
    const f = (e) => {
      if (!camadaDeCima(fecharEsta)) return
      if (e.key === 'Escape') { e.stopPropagation(); return sair.current() }
      if (e.key !== 'Tab') return
      const fs = caixa.current ? [...caixa.current.querySelectorAll('button, [href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent !== null) : []
      if (!fs.length) return
      const i = fs.indexOf(document.activeElement)
      if (e.shiftKey && i <= 0) { e.preventDefault(); fs[fs.length - 1].focus() }
      else if (!e.shiftKey && (i === fs.length - 1 || i === -1)) { e.preventDefault(); fs[0].focus() }
    }
    window.addEventListener('keydown', f)
    return () => {
      clearTimeout(t)
      window.removeEventListener('keydown', f)
      largar()
      antes?.focus?.({ preventScroll: true })
    }
  }, [aberta])

  return (
    <AnimatePresence>
      {aberta && (
        <motion.div className="folha-fundo" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onFechar}>
          <motion.div className="folha-vidro" style={{ opacity: vidro }} aria-hidden="true" />
          <motion.div
            ref={caixa} className="folha" style={{ maxWidth: largura, y }} role="dialog" aria-modal="true" aria-label={titulo}
            initial={{ y: 900 }} animate={{ y: 0 }} exit={{ y: 900 }}
            transition={{ type: 'spring', stiffness: 380, damping: 40 }}
            drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.5 }}
            onDragEnd={(_, i) => (i.offset.y > 140 || i.velocity.y > 600) && onFechar()}
            dragListener={false} dragControls={arrasto} dragMomentum={false}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="folha-pega" onPointerDown={(e) => arrasto.start(e)}><i /></div>
            <button ref={fechar} className="folha-x" onClick={onFechar} aria-label="Fechar"><Icon nome="x" tam={18} /></button>
            <div className="folha-corpo">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
