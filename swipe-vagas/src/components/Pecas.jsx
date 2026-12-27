import { useEffect, useId, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import Icon from './Icons'
import { chanceCor, fmtPct } from '../lib/format'
import { estiloEmpresa, familiaCor, iniciais } from '../lib/marca'
import { familiaDe } from '../lib/model'

/** Anel de progresso, no estilo dos widgets da Apple. */
export function Anel({ valor, max = 100, tam = 88, grosso = 9, cor = 'var(--tinta)', children, legenda }) {
  const r = (tam - grosso) / 2
  const c = 2 * Math.PI * r
  const f = Math.max(0, Math.min(1, valor / max))
  return (
    <div className="anel" style={{ width: tam, height: tam }} role="img" aria-label={legenda ? `${legenda}: ${Math.round(f * 100)}%` : undefined}>
      <svg width={tam} height={tam} viewBox={`0 0 ${tam} ${tam}`}>
        <circle cx={tam / 2} cy={tam / 2} r={r} fill="none" stroke="var(--linha)" strokeWidth={grosso} />
        <circle cx={tam / 2} cy={tam / 2} r={r} fill="none" stroke={cor} strokeWidth={grosso} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - f)} transform={`rotate(-90 ${tam / 2} ${tam / 2})`}
          style={{ transition: 'stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1)' }} />
      </svg>
      <div className="anel-centro">{children}</div>
    </div>
  )
}

export function Pontos({ valor, max = 5 }) {
  return (
    <span className="pontos" title={`${valor} em ${max}`}>
      {Array.from({ length: max }, (_, i) => (
        <i key={i} className={i < Math.round(valor) ? 'on' : ''} />
      ))}
    </span>
  )
}

/** `semPct`: para quando a percentagem já está escrita ao lado. */
export function ChanceTag({ chance, prob, semPct = false }) {
  if (!chance || chance === '—') return <span className="tag cinza">Sem estimativa</span>
  return (
    <span className="tag" style={{ '--c': chanceCor(chance) }}>
      <b />
      Chance {chance.toLowerCase()}{!semPct && ` · ${fmtPct(prob)}`}
    </span>
  )
}

/** Número que sobe até ao valor. */
export function Contador({ valor, casas = 0, sufixo = '' }) {
  const [v, setV] = useState(valor)
  const ant = useRef(valor)
  useEffect(() => {
    const de = ant.current
    const para = valor
    ant.current = valor
    if (de === para) return
    const t0 = performance.now()
    let raf
    const passo = (t) => {
      const k = Math.min(1, (t - t0) / 600)
      const e = 1 - Math.pow(1 - k, 3)
      setV(de + (para - de) * e)
      if (k < 1) raf = requestAnimationFrame(passo)
    }
    raf = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(raf)
  }, [valor])
  return <>{v.toLocaleString('pt-PT', { maximumFractionDigits: casas, minimumFractionDigits: casas })}{sufixo}</>
}

export function Explicacao({ titulo = 'O que isto mostra', children, aberta = false }) {
  return (
    <details className="explica" open={aberta}>
      <summary>
        <Icon nome="info" tam={16} />
        <strong>{titulo}</strong>
        <span className="explica-mais" aria-hidden="true">Ler</span>
      </summary>
      <p>{children}</p>
    </details>
  )
}

/** Blocos cinzentos com brilho suave, para ecrãs que ainda estão a carregar. */
export function Esqueleto({ linhas = 3 }) {
  return (
    <div className="esqueleto" role="status" aria-label="A carregar">
      <i className="esq-titulo" />
      <div className="esq-grelha"><i /><i /><i /></div>
      {Array.from({ length: linhas }, (_, k) => <i key={k} className="esq-linha" />)}
    </div>
  )
}

export function Seccao({ titulo, sub, children, acao }) {
  return (
    <section className="seccao">
      <header>
        <div>
          <h2>{titulo}</h2>
          {sub && <p className="sub">{sub}</p>}
        </div>
        {acao}
      </header>
      {children}
    </section>
  )
}

export function Vazio({ titulo, texto, children, icone = 'cards' }) {
  return (
    <div className="vazio">
      <span className="vazio-ic" aria-hidden="true"><Icon nome={icone} tam={26} fino={1.6} /></span>
      <h3>{titulo}</h3>
      <p>{texto}</p>
      {children}
    </div>
  )
}

/** Escolha entre poucas opções, em pílula. As setas mudam a opção e o foco acompanha. */
export function Segmentos({ opcoes, valor, onChange, rotulo, className = '' }) {
  const id = useId()
  const caixa = useRef(null)
  const comFoco = opcoes.some(([k]) => k === valor) ? valor : opcoes[0]?.[0]
  const tecla = (e) => {
    const passo = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!passo) return
    e.preventDefault()
    e.stopPropagation() // no baralho, as setas também decidem vagas
    const i = opcoes.findIndex(([k]) => k === comFoco)
    const j = (i + passo + opcoes.length) % opcoes.length
    onChange(opcoes[j][0])
    caixa.current?.querySelectorAll('[role="radio"]')[j]?.focus()
  }
  return (
    <div ref={caixa} className={`segmentos com-pilula ${className}`} role="radiogroup" aria-label={rotulo} onKeyDown={tecla}>
      {opcoes.map(([k, nome, n]) => (
        <button key={k} type="button" role="radio" tabIndex={comFoco === k ? 0 : -1} aria-checked={valor === k} className={valor === k ? 'on' : ''} onClick={() => onChange(k)}>
          {valor === k && <motion.i layoutId={`seg-${id}`} className="seg-pilula" transition={{ type: 'spring', stiffness: 520, damping: 40 }} />}
          <span>{nome}{n != null && <em>{n}</em>}</span>
        </button>
      ))}
    </div>
  )
}

/** Caixa de pesquisa com botão para limpar. */
export function Pesquisa({ valor, onChange, rotulo, larga = false }) {
  const campo = useRef(null)
  return (
    <div className={`pesquisa-caixa ${larga ? 'larga' : ''}`} role="search">
      <Icon nome="search" tam={17} />
      <input ref={campo} type="search" className="pesquisa" placeholder={rotulo} aria-label={rotulo} value={valor} autoComplete="off" enterKeyHint="search"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Escape' && valor) { e.stopPropagation(); onChange('') } if (e.key === 'Enter') e.target.blur() }} />
      {valor && <button type="button" onClick={() => { onChange(''); campo.current?.focus() }} aria-label="Limpar pesquisa"><Icon nome="x" tam={15} /></button>}
    </div>
  )
}

/** Monograma da empresa: quadrado suave com a cor dela. */
export function Monograma({ empresa, tam = 38 }) {
  return (
    <span className="monograma" style={{ ...estiloEmpresa(empresa), width: tam, height: tam, fontSize: tam * 0.4 }} aria-hidden="true">
      {iniciais(empresa).duas}
    </span>
  )
}

/** Etiqueta com a cor da família da área (PE, banca de investimento, mercados...). */
export function CatTag({ area }) {
  if (!area) return null
  return (
    <span className="tag cat" style={{ '--c': familiaCor(area) }} title={`${area} (${familiaDe(area)})`}>
      <b /><span>{area}</span>
    </span>
  )
}

export function Toasts({ toasts, fechar }) {
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (t.acao ? (
        <div key={t.id} className={`toast com-acao ${t.tom}`}>
          <span>{t.texto}</span>
          <button className="toast-acao" onClick={() => { fechar(t.id); t.acao.fazer() }}>{t.acao.nome}</button>
          <button className="toast-x" onClick={() => fechar(t.id)} aria-label="Fechar aviso"><Icon nome="x" tam={15} /></button>
        </div>
      ) : (
        <button key={t.id} className={`toast ${t.tom}`} onClick={() => fechar(t.id)} aria-label={`${t.texto} Tocar para fechar.`}>
          {t.tom === 'conquista' && <Icon nome="trofeu" tam={18} />}
          <span>{t.texto}</span>
        </button>
      )))}
    </div>
  )
}

/** Partículas discretas para marcos importantes. */
export function Rajada({ ativa }) {
  if (!ativa) return null
  return (
    <div className="rajada" aria-hidden="true">
      {Array.from({ length: 16 }, (_, i) => (
        <i key={i} style={{ '--a': `${(360 / 16) * i}deg`, '--d': `${60 + (i % 4) * 22}px` }} />
      ))}
    </div>
  )
}
