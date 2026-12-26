import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import Icon from './Icons'
import { abrirCamada, camadaDeCima } from '../lib/camadas'

const CHAVE = 'swipe-vagas:intro:v1'
const jaViu = () => { try { return localStorage.getItem(CHAVE) === '1' } catch { return false } }

// Num telemóvel não há teclas: a explicação só fala delas a quem tem rato e teclado.
const comTeclado = () => { try { return window.matchMedia('(hover: hover) and (pointer: fine)').matches } catch { return true } }
const passosDe = (tecla) => [
  { k: 'like', icone: 'check', titulo: 'Gosto', texto: `Arrasta para a direita${tecla ? ', ou carrega em →' : ' ou toca no visto'}. A vaga passa para a tua lista.` },
  { k: 'pass', icone: 'x', titulo: 'Passo', texto: `Arrasta para a esquerda${tecla ? ', ou carrega em ←' : ' ou toca na cruz'}. Sai do baralho, e podes voltar atrás${tecla ? ' com Z' : ' com a seta'}.` },
  { k: 'star', icone: 'star', titulo: 'Prioridade', texto: `Arrasta para cima${tecla ? ', ou carrega em ↑' : ' ou toca na estrela'}. Fica no topo da tua lista.` },
]

/** Explica os três gestos na primeira vez e nunca mais. */
export default function Intro() {
  const [aberta, setAberta] = useState(() => !jaViu())
  const botao = useRef(null)
  const [tecla] = useState(comTeclado)
  const fechar = () => { try { localStorage.setItem(CHAVE, '1') } catch { /* ok */ } setAberta(false) }

  useEffect(() => {
    if (!aberta) return
    const t = setTimeout(() => botao.current?.focus({ preventScroll: true }), 120)
    const largar = abrirCamada(fechar)
    const f = (e) => {
      if (!camadaDeCima(fechar)) return
      if (e.key === 'Escape') fechar()
      else if (e.key === 'Tab') { e.preventDefault(); botao.current?.focus() } // só há um botão: o foco não sai daqui
    }
    window.addEventListener('keydown', f)
    return () => { clearTimeout(t); window.removeEventListener('keydown', f); largar() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberta])

  return (
    <AnimatePresence>
      {aberta && (
        <motion.div className="confirma-fundo" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div className="intro-caixa" role="dialog" aria-modal="true" aria-labelledby="intro-t"
            initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}>
            <p className="etq">Antes de começar</p>
            <h2 id="intro-t">Uma vaga de cada vez</h2>
            <ul className="intro-lista">
              {passosDe(tecla).map((p, i) => (
                <motion.li key={p.k} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.12 + i * 0.08, type: 'spring', stiffness: 400, damping: 34 }}>
                  <span className={`intro-gesto ${p.k}`} aria-hidden="true"><i /><Icon nome={p.icone} tam={18} fino={2.4} /></span>
                  <span><b>{p.titulo}</b><small>{p.texto}</small></span>
                </motion.li>
              ))}
            </ul>
            <p className="nota-peq">{tecla ? 'Clica no cartão (ou carrega em espaço) para ver tudo sobre a vaga.' : 'Toca no cartão para ver tudo sobre a vaga.'}</p>
            <button ref={botao} className="btn primario intro-ok" onClick={fechar}>Começar</button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
