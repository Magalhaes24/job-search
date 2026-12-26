import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import Icon from '../components/Icons'
import { haCamadas } from '../lib/camadas'

/** Estado que se lembra entre visitas (filtros, ordem). Nunca falha se o armazenamento estiver bloqueado. */
export function useGuardado(chave, inicial) {
  const k = `swipe-vagas:admin:${chave}`
  const [v, setV] = useState(() => {
    try { const x = localStorage.getItem(k); return x == null ? inicial : JSON.parse(x) } catch { return inicial }
  })
  useEffect(() => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* ok */ } }, [k, v])
  return [v, setV]
}

const escrevendo = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || e.target?.isContentEditable

/** Atalhos de teclado. `mapa` é {tecla: fn}; ignora quando se escreve ou há modificadores. */
export function useAtalhos(mapa, ativo = true) {
  const ref = useRef(mapa)
  ref.current = mapa
  useEffect(() => {
    if (!ativo) return
    const f = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || escrevendo(e)) return
      if (haCamadas()) return // folha ou diálogo aberto
      if ((e.key === 'Enter' || e.key === ' ') && e.target?.closest?.('button, a, summary')) return // o botão com foco responde por si
      const fn = ref.current[e.key]
      if (fn) { e.preventDefault(); fn(e) }
    }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [ativo])
}

/** Aviso com «Desfazer» (Ctrl+Z também). Devolve {avisar, barra}: põe `barra` no JSX da vista. */
export function useDesfazer() {
  const [a, setA] = useState(null)
  const t = useRef(null)
  const fechar = useCallback(() => { clearTimeout(t.current); setA(null) }, [])
  const avisar = useCallback((texto, desfazer) => {
    clearTimeout(t.current)
    setA({ texto, desfazer, id: Math.random() })
    t.current = setTimeout(() => setA(null), 8000)
  }, [])
  const desfaz = useCallback(() => { a?.desfazer?.(); fechar() }, [a, fechar])
  useEffect(() => {
    if (!a) return
    const f = (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !escrevendo(e)) { e.preventDefault(); desfaz() } }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [a, desfaz])
  useEffect(() => () => clearTimeout(t.current), [])
  const barra = createPortal(
    <AnimatePresence>
      {a && (
        <motion.div key={a.id} className="ad-desfazer" role="status" initial={{ y: 24, opacity: 0, scale: 0.97 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 16, opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 34 }}>
          <span>{a.texto}</span>
          {a.desfazer && <button onClick={desfaz}><Icon nome="undo" tam={15} /> Desfazer</button>}
          <button className="ad-x" onClick={fechar} aria-label="Fechar"><Icon nome="x" tam={14} /></button>
          <i className="ad-tempo" />
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
  return { avisar, barra }
}

/** Barra flutuante de ações em lote. */
export function BarraLote({ n, nome = 'selecionadas', onLimpar, children }) {
  return createPortal(
    <AnimatePresence>
      {n > 0 && (
        <motion.div className="ad-lote" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 20, opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 34 }}>
          <b>{n} {nome}</b>
          <div>{children}</div>
          <button className="ad-lote-x" onClick={onLimpar} aria-label="Limpar seleção"><Icon nome="x" tam={15} /></button>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

export function Vazio({ titulo, texto, acao }) {
  return (
    <div className="ad-vazio">
      <i><Icon nome="search" tam={22} /></i>
      <b>{titulo}</b>
      {texto && <p>{texto}</p>}
      {acao}
    </div>
  )
}

export function Caixa({ marcada, onChange, rotulo, parcial = false }) {
  return (
    <button type="button" role="checkbox" aria-checked={parcial ? 'mixed' : marcada} aria-label={rotulo} className={`ad-caixa ${marcada || parcial ? 'on' : ''}`} onClick={(e) => { e.stopPropagation(); onChange(!marcada) }}>
      {(marcada || parcial) && <Icon nome={parcial && !marcada ? 'x' : 'check'} tam={12} fino={3.2} cor="var(--bg)" />}
    </button>
  )
}

const MOLA = { type: 'spring', stiffness: 420, damping: 36 }

/** Props de animação para linhas de listas (entrada, saída, reordenação). Usar em motion.li dentro de AnimatePresence. */
export const linhaAnim = (i = 0, saida = -24) => ({
  layout: 'position',
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { ...MOLA, delay: Math.min(i, 8) * 0.025 } },
  exit: { opacity: 0, x: saida, transition: { duration: 0.18 } },
  transition: MOLA,
})

/** Visto desenhado (stroke-dashoffset via pathLength). */
export function Visto({ tam = 16 }) {
  return (
    <svg width={tam} height={tam} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <motion.path d="M5 12.5l4.5 4.5L19 7" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.28, ease: 'easeOut' }} />
    </svg>
  )
}

export const Spinner = () => <i className="ad-spin" aria-hidden="true" />

/** Botão cujo conteúdo muda com crossfade: repouso, a trabalhar (spinner) e feito (visto). */
export function BotaoEstado({ estado, repouso, trabalho = 'A guardar', feito = 'Guardado', className = 'btn primario', ...p }) {
  return (
    <button {...p} className={`${className} ad-bg ${estado === 'ok' ? 'ok' : ''}`}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={estado || 'r'} className="ad-bg-in" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.14 }}>
          {estado === 'a-guardar' ? <><Spinner /> {trabalho}</> : estado === 'ok' ? <><Visto /> {feito}</> : repouso}
        </motion.span>
      </AnimatePresence>
    </button>
  )
}

export const Tecla = ({ children }) => <kbd className="ad-tecla">{children}</kbd>

/** Linha de dicas de teclado, só em ecrãs com rato. */
export function Dicas({ itens }) {
  return (
    <p className="ad-dicas">
      {itens.map(([t, d]) => <span key={t}><Tecla>{t}</Tecla> {d}</span>)}
    </p>
  )
}
