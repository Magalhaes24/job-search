import { useEffect, useMemo, useRef, useState } from 'react'
import { Explicacao } from '../components/Pecas'
import Icon from '../components/Icons'
import { doc, getDoc } from 'firebase/firestore'
import { db, USER_ID } from '../firebase'
import { useStore } from '../store'
import { escreverCarta, imprimirCarta } from '../lib/carta'
import { useNav } from '../nav'
import { foiEnviada } from '../lib/pipeline'
import { estaAberta } from '../lib/format'
import { vagaContem } from '../lib/procura'
import { TEXTOS, chaveDoFicheiro, idDoCaminho, temTextos } from '../lib/textos'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { Visto, Vazio, useDesfazer, useGuardado } from './pecas'

const palavras = (t) => (t.trim() ? t.trim().split(/\s+/).length : 0)
const feitos = (t) => TEXTOS.filter((x) => t?.ficheiros?.[x.k]).length

function Editor({ id, v, avisar }) {
  const { s, guardarTextos } = useStore()
  const guardados = s.textos[id]?.ficheiros || {}
  const [k, setK] = useState('carta')
  const [txt, setTxt] = useState(guardados[k] || '')
  const [estado, setEstado] = useState('guardado') // guardado | pendente | a-guardar
  const pend = useRef(null)
  const fn = useRef(null)
  fn.current = guardarTextos

  // Escreve já o que estiver pendente (ao mudar de separador ou de vaga nunca se perde texto).
  const despejar = () => {
    const p = pend.current
    if (!p) return
    pend.current = null
    fn.current(p.id, { [p.k]: p.txt })
    setEstado('a-guardar')
    setTimeout(() => setEstado((e) => (pend.current ? e : 'guardado')), 500)
  }

  useEffect(() => { setTxt(s.textos[id]?.ficheiros?.[k] || ''); setEstado('guardado') }, [id, k]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { const p = pend.current; if (p) fn.current(p.id, { [p.k]: p.txt }) }, [id, k])
  useEffect(() => {
    if (txt === (guardados[k] || '')) { if (!pend.current) return }
    pend.current = { id, k, txt }
    setEstado('pendente')
    const t = setTimeout(despejar, 900)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [txt])

  // O texto pode chegar do servidor depois de o editor abrir: mostra-o, a não ser que já se esteja a escrever.
  useEffect(() => { if (!pend.current) setTxt(guardados[k] || '') }, [guardados[k]]) // eslint-disable-line react-hooks/exhaustive-deps

  const def = TEXTOS.find((t) => t.k === k)
  const marcadores = (txt.match(/\[[^\]\n]{2,60}\]|\{\{[^}]*\}\}|\bXXX+\b|\bTODO\b/g) || []).length
  const acima = def.limite && txt.length > def.limite
  const [copiado, setCopiado] = useState(false)
  const [dossie, setDossie] = useState(null)
  useEffect(() => { let vivo = true; getDoc(doc(db, 'users', USER_ID, 'config', 'dossie')).then((r) => vivo && r.exists() && setDossie(r.data())).catch(() => {}); return () => { vivo = false } }, [])
  const gerarCompleta = () => {
    if (!dossie?.pessoal?.nomeProprio) return avisar('A carta completa precisa do dossiê, e ainda não há nenhum guardado. Importa-o em «Dossiê».')
    const antes = txt
    setTxt(escreverCarta(v, dossie))
    avisar('Carta completa escrita a partir do dossiê. Lê e ajusta antes de enviar.', antes ? () => setTxt(antes) : undefined)
  }
  const pdf = () => { if (!imprimirCarta(txt, `Carta ${v.empresa}`)) avisar('O browser bloqueou a janela. Permite pop-ups e tenta de novo.') }
  useEffect(() => { if (!copiado) return; const t = setTimeout(() => setCopiado(false), 1200); return () => clearTimeout(t) }, [copiado])
  const copiar = async () => {
    try { await navigator.clipboard.writeText(txt); setCopiado(true) } catch { avisar('Não consegui copiar. Seleciona o texto e copia à mão.') }
  }
  const descarregar = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain;charset=utf-8' }))
    a.download = `${String(id).padStart(3, '0')}_${def.prefixo}_${k}.${def.ext}`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const limpar = () => {
    const antes = txt
    setTxt('')
    avisar(`${def.nome} esvaziado.`, () => setTxt(antes))
  }
  const onKey = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); despejar() }
    if (e.altKey && e.key.toLowerCase() === 'c') { e.preventDefault(); if (txt) copiar() }
  }
  const msg = { guardado: 'Guardado', pendente: 'Por guardar…', 'a-guardar': 'A guardar…' }[estado]

  return (
    <div className="editor-textos ad-editor">
      <div className="ad-abas" role="tablist">
        {TEXTOS.map((t) => (
          <button key={t.k} role="tab" aria-selected={k === t.k} className={k === t.k ? 'on' : ''} onClick={() => { despejar(); setK(t.k) }}>
            {t.nome}{guardados[t.k] && <i className="ad-ponto" />}
          </button>
        ))}
      </div>
      <textarea className="nota-campo texto-longo" rows={16} value={txt} onChange={(e) => setTxt(e.target.value)} onKeyDown={onKey} onBlur={despejar}
        placeholder={`Escreve ou cola aqui: ${def.nome.toLowerCase()} para ${v.empresa}. Guarda sozinho.`} />
      <div className="ad-estado">
        <span className={`ad-guardado ${estado}`}><i />{msg}</span>
        <span className="ad-contagem">{txt.length} caracteres · {palavras(txt)} palavras{def.limite ? ` · máx. ${def.limite}` : ''}</span>
        {def.limite && <span className={`ad-limite ${acima ? 'acima' : ''}`}><i style={{ width: `${Math.min(100, (txt.length / def.limite) * 100)}%` }} /></span>}
        {marcadores > 0 && <span className="ad-marcadores">{marcadores} {marcadores === 1 ? 'marcador' : 'marcadores'} por preencher</span>}
        {acima && <span className="ad-acima">{txt.length - def.limite} acima do limite</span>}
      </div>
      <div className="def-acoes">
        <button className={`btn primario ad-bg ${copiado ? 'ok' : ''}`} onClick={copiar} disabled={!txt}>
          <AnimatePresence mode="wait" initial={false}><motion.span key={copiado ? 'c' : 'r'} className="ad-bg-in" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.14 }}>{copiado ? <><Visto /> Copiado</> : 'Copiar'}</motion.span></AnimatePresence>
        </button>
        {k === 'carta' && <button className="btn" onClick={gerarCompleta}>Carta completa (dossiê)</button>}
        {k === 'carta' && <button className="btn" onClick={pdf} disabled={!txt}>PDF / imprimir</button>}
        <button className="btn" onClick={descarregar} disabled={!txt}>Descarregar</button>
        <button className="btn leve" onClick={limpar} disabled={!txt}>Esvaziar</button>
      </div>
    </div>
  )
}

export default function Textos() {
  const { s, vagas, vagasPorId, guardarTextos, toast } = useStore()
  const { foco, irPara } = useNav()
  const { avisar, barra } = useDesfazer()
  const [id, setId] = useState(foco?.id ?? null)
  const [q, setQ] = useState('')
  const [filtro, setFiltro] = useGuardado('textos-filtro', 'candidatar')
  const [ajuda, setAjuda] = useState(false)
  const pasta = useRef(null)
  const soltos = useRef(null)
  useEffect(() => { if (foco?.id) setId(foco.id) }, [foco])

  const gostos = useMemo(() => new Set(Object.values(s.decisoes).filter((d) => d.estado === 'like').map((d) => d.id)), [s.decisoes])
  const porEnviar = useMemo(() => vagas.filter((x) => gostos.has(x.id) && !foiEnviada(s.candidaturas[x.id]) && estaAberta(x)).map((x) => x.id), [vagas, gostos, s.candidaturas])
  const semTextos = porEnviar.filter((x) => !temTextos(s.textos[x]))

  const candidatas = useMemo(() => {
    if (q.trim().length >= 2) return vagas.filter((x) => vagaContem(x, q)).slice(0, 60)
    const base = filtro === 'candidatar' ? vagas.filter((x) => porEnviar.includes(x.id))
      : filtro === 'sem' ? vagas.filter((x) => semTextos.includes(x.id))
        : vagas.filter((x) => gostos.has(x.id) || s.candidaturas[x.id] || temTextos(s.textos[x.id]))
    return base.slice(0, 80)
  }, [q, filtro, vagas, gostos, porEnviar, semTextos, s.candidaturas, s.textos])

  useEffect(() => {
    const f = (e) => {
      if (!e.altKey || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return
      const i = candidatas.findIndex((x) => x.id === id)
      const prox = candidatas[Math.max(0, Math.min(candidatas.length - 1, (i < 0 ? -1 : i) + (e.key === 'ArrowDown' ? 1 : -1)))]
      if (prox) { e.preventDefault(); setId(prox.id) }
    }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [candidatas, id])

  const copiarCmd = async (ids) => {
    const cmd = `python gerar.py gerar --id ${ids.join(' ')}`
    try { await navigator.clipboard.writeText(cmd); avisar(`Comando copiado (${ids.length} ${ids.length === 1 ? 'vaga' : 'vagas'}). Corre-o na pasta gerar-candidaturas.`) } catch { toast(cmd) }
  }

  // Importa ficheiros do gerador. Pasta inteira (saidas/) -> vários; ficheiros soltos -> a vaga escolhida.
  const importar = async (e, daPasta) => {
    const ficheiros = [...(e.target.files || [])]
    e.target.value = ''
    const porVaga = {}
    for (const f of ficheiros) {
      const chave = chaveDoFicheiro(f.name)
      const alvo = daPasta ? idDoCaminho(f.webkitRelativePath || f.name) : id
      if (!chave || !alvo || !vagasPorId[alvo]) continue
      ;(porVaga[alvo] ||= {})[chave] = (await f.text()).replace(/^﻿/, '')
    }
    const ids = Object.keys(porVaga)
    if (!ids.length) { avisar('Não encontrei ficheiros do gerador (01_carta.txt, 02_email_candidatura.txt…).'); return }
    const antes = ids.map((i) => [i, Object.fromEntries(Object.keys(porVaga[i]).map((c) => [c, s.textos[i]?.ficheiros?.[c] || '']))])
    const substitui = ids.reduce((n, i) => n + Object.keys(porVaga[i]).filter((c) => s.textos[i]?.ficheiros?.[c]).length, 0)
    ids.forEach((i) => guardarTextos(Number(i), porVaga[i]))
    avisar(`Importados textos de ${ids.length} ${ids.length === 1 ? 'vaga' : 'vagas'}${substitui ? `, a substituir ${substitui} já existentes` : ''}.`, () => antes.forEach(([i, o]) => guardarTextos(Number(i), o)))
  }

  const v = id ? vagasPorId[id] : null
  const FILTROS = [['candidatar', `Por candidatar (${porEnviar.length})`], ['sem', `Sem textos (${semTextos.length})`], ['todas', 'Com atividade']]

  return (
    <MotionConfig reducedMotion="user">
    <div className="pagina ad-textos">
      <header className="topo-vista"><div><h1>Textos</h1><p className="sub">Cartas, emails e fichas de entrevista, por vaga. A Chancha vê os que guardares aqui.</p></div></header>

      <div className="ad-gerar">
        <div className="ad-gerar-topo">
          <div><b>Gerador</b><span>Corre no teu computador (Python)</span></div>
          <button className="ad-info" onClick={() => setAjuda(!ajuda)} aria-expanded={ajuda} aria-label="Como funciona"><Icon nome="info" tam={17} /></button>
        </div>
        <div className="def-acoes">
          <button className="btn pequeno primario" disabled={!porEnviar.length} onClick={() => copiarCmd(porEnviar)}>Comando: {porEnviar.length} por candidatar</button>
          <button className="btn pequeno" disabled={!semTextos.length} onClick={() => copiarCmd(semTextos)}>Só {semTextos.length} sem textos</button>
          <input ref={pasta} type="file" hidden multiple webkitdirectory="" onChange={(e) => importar(e, true)} />
          <button className="btn pequeno" onClick={() => pasta.current?.click()}>Importar pasta «saidas»</button>
        </div>
        {ajuda && <Explicacao titulo="Fluxo">1. Copia o comando e corre-o na pasta <code>gerar-candidaturas</code>. 2. Volta aqui e escolhe «Importar pasta saidas»: cada vaga recebe os seus ficheiros. 3. Revê e ajusta aqui mesmo. O importar pode ser desfeito logo a seguir.</Explicacao>}
      </div>

      <div className="ad-mestre">
        <aside className="ad-lista-v">
          <div className="ad-pesquisa"><Icon nome="search" tam={16} /><input aria-label="Pesquisar vaga" placeholder="Pesquisar vaga" value={q} onChange={(e) => setQ(e.target.value)} />{q && <button onClick={() => setQ('')} aria-label="Limpar"><Icon nome="x" tam={14} /></button>}</div>
          {q.trim().length < 2 && <div className="segmentos ad-seg-wrap">{FILTROS.map(([k, n]) => <button key={k} aria-pressed={filtro === k} className={filtro === k ? 'on' : ''} onClick={() => setFiltro(k)}><span>{n}</span></button>)}</div>}
          <ul className="ad-vl">
            {candidatas.map((x) => {
              const n = feitos(s.textos[x.id])
              return (
                <li key={x.id}>
                  <button className={id === x.id ? 'sel' : ''} onClick={() => setId(x.id)}>
                    <span><b>{x.empresa}</b><small>{x.role}</small></span>
                    <span className={`ad-progresso ${n ? 'tem' : ''}`}>{n ? `${n}/${TEXTOS.length}` : 'vazio'}</span>
                  </button>
                </li>
              )
            })}
            {!!candidatas.length && <li className="ad-dica-lista">Alt + ↑ ↓ muda de vaga · Alt + C copia</li>}
            {!candidatas.length && <li><Vazio titulo={q ? 'Sem resultados' : 'Tudo em dia'} texto={q ? 'Pesquisa por empresa, função ou número.' : 'Nenhuma vaga neste filtro. Muda o filtro ou pesquisa.'} /></li>}
          </ul>
        </aside>

        <section className="ad-painel-v">
          {v ? (
            <>
              <header className="ad-v-topo">
                <div><h2>{v.empresa}</h2><p className="sub">{v.role} · #{v.id}</p></div>
                <div className="def-acoes">
                  <button className="btn pequeno primario" onClick={() => irPara('assistente', v.id)}><Icon nome="spark" tam={14} /> Gerar com IA</button>
                  <button className="btn pequeno" onClick={() => copiarCmd([v.id])}>Comando desta vaga</button>
                  <input ref={soltos} type="file" hidden multiple accept=".txt,.md" onChange={(e) => importar(e, false)} />
                  <button className="btn pequeno" onClick={() => soltos.current?.click()}>Importar ficheiros</button>
                  {v.link && <a className="btn leve pequeno" href={v.link} target="_blank" rel="noopener noreferrer">Abrir a vaga</a>}
                </div>
              </header>
              <Editor key={v.id} id={v.id} v={v} avisar={avisar} />
            </>
          ) : <Vazio titulo="Escolhe uma vaga" texto="Seleciona uma vaga na lista para escrever ou rever os textos." />}
        </section>
      </div>
      {barra}
    </div>
    </MotionConfig>
  )
}
