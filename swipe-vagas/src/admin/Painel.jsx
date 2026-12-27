import { useMemo, useState } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import FolhaVaga from '../components/FolhaVaga'
import { SemResposta } from '../components/ProximosPassos'
import { ChanceTag, Contador, Seccao } from '../components/Pecas'
import { useStore } from '../store'
import { useNav } from '../nav'
import { dataCurta, diasPassados, horaCurta, prazoLegivel } from '../lib/format'
import { emCurso, etapaDe, foiEnviada, maxOrdem } from '../lib/pipeline'
import { linhasDe, proximosPassos } from '../lib/passos'
import { recomendar } from '../lib/model'
import { temTextos } from '../lib/textos'
import { BarraLote, Caixa, linhaAnim, Dicas, Vazio, useAtalhos, useDesfazer, useGuardado } from './pecas'

const ACAO = {
  like: 'gostou de', pass: 'passou', star: 'marcou prioridade em', prioridade: 'mexeu na prioridade de', mudou: 'mudou a decisão sobre', desfez: 'desfez a decisão sobre',
  candidatou: 'enviou candidatura a', preparou: 'pôs em preparação', resposta: 'teve resposta de', teste: 'tem teste em', entrevista: 'tem entrevista em',
  oferta: 'recebeu oferta de', aceite: 'aceitou a oferta de', recusa: 'foi recusada em', seguimento: 'enviou seguimento a', fase: 'mudou de fase em',
}

const diaRotulo = (ts) => {
  const d = new Date(ts).toDateString()
  if (d === new Date().toDateString()) return 'Hoje'
  if (d === new Date(Date.now() - 864e5).toDateString()) return 'Ontem'
  return dataCurta(ts)
}

export default function Painel() {
  const { s, stats, vagasPorId, atualizarCandidatura, reporCandidatura, retirarEvento, estado } = useStore()
  const { irPara } = useNav()
  const { avisar, barra } = useDesfazer()
  const [det, setDet] = useState(null)
  const [sel, setSel] = useState(() => new Set())
  const [foco, setFoco] = useState(0)
  const [mais, setMais] = useState(false)
  const [quem, setQuem] = useGuardado('painel-quem', 'todos')

  const likes = useMemo(() => Object.values(s.decisoes).filter((d) => d.estado === 'like' && vagasPorId[d.id]).map((d) => ({ ...vagasPorId[d.id], star: d.star, gostouEm: d.ts })), [s.decisoes, vagasPorId])
  const rec = useMemo(() => recomendar(likes), [likes])
  const porFazer = rec.filter((r) => r.ativa && !foiEnviada(s.candidaturas[r.v.id]))
  const visiveis = mais ? porFazer : porFazer.slice(0, 12)
  const cands = Object.values(s.candidaturas).filter(foiEnviada)
  const recentes = useMemo(
    () => [...s.eventos].filter((e) => vagasPorId[e.id] && (quem === 'todos' || (quem === 'ela') === (e.por !== 'admin'))).sort((a, b) => b.ts - a.ts).slice(0, 30),
    [s.eventos, vagasPorId, quem],
  )
  const grupos = useMemo(() => {
    const m = []
    recentes.forEach((e) => { const r = diaRotulo(e.ts); const g = m[m.length - 1]; if (g?.r === r) g.l.push(e); else m.push({ r, l: [e] }) })
    return m
  }, [recentes])
  const passos = useMemo(() => proximosPassos(linhasDe({ decisoes: s.decisoes, candidaturas: s.candidaturas }, vagasPorId)), [s.decisoes, s.candidaturas, vagasPorId])
  const seguimentos = passos.filter((p) => p.tipo === 'seguimento' && p.dias > 0)
  const caladas = passos.filter((p) => p.tipo === 'silencio')
  const feitoSeguimento = (id) => {
    const antes = s.candidaturas[id]
    const ev = atualizarCandidatura(id, { seguimentoEnviado: true })
    avisar(`Seguimento a ${vagasPorId[id]?.empresa} marcado como enviado.`, () => { reporCandidatura(id, antes); retirarEvento(ev) })
  }
  const copiarSeguimento = async (id) => {
    const t = s.textos[id]?.ficheiros?.emailSeguimento
    try { await navigator.clipboard.writeText(t); avisar('Email de seguimento copiado.') } catch { avisar('Não consegui copiar.') }
  }
  const comTextos = porFazer.filter((r) => temTextos(s.textos[r.v.id])).length

  // Marca como enviadas e oferece desfazer (repõe a candidatura tal como estava).
  const enviar = (ids) => {
    if (!ids.length) return
    const antes = ids.map((id) => [id, s.candidaturas[id] || null])
    const evs = ids.map((id) => atualizarCandidatura(id, { estado: 'enviada' }))
    setSel(new Set())
    avisar(
      ids.length === 1 ? `${vagasPorId[ids[0]]?.empresa}: marcada como enviada.` : `${ids.length} candidaturas marcadas como enviadas.`,
      () => { antes.forEach(([id, c]) => reporCandidatura(id, c)); evs.forEach(retirarEvento) },
    )
  }
  const copiarEmail = async (id) => {
    const t = s.textos[id]?.ficheiros?.emailCandidatura
    if (!t) return avisar('Esta vaga ainda não tem email de candidatura.')
    try { await navigator.clipboard.writeText(t); avisar(`Email para ${vagasPorId[id]?.empresa} copiado.`) } catch { avisar('Não consegui copiar.') }
  }
  const alterna = (id, on) => setSel((o) => { const n = new Set(o); if (on) n.add(id); else n.delete(id); return n })
  const todas = visiveis.length > 0 && visiveis.every((r) => sel.has(r.v.id))
  const f = Math.max(0, Math.min(foco, visiveis.length - 1))
  const idFoco = visiveis[f]?.v.id

  useAtalhos({
    j: () => setFoco(Math.min(f + 1, visiveis.length - 1)),
    ArrowDown: () => setFoco(Math.min(f + 1, visiveis.length - 1)),
    k: () => setFoco(Math.max(f - 1, 0)),
    ArrowUp: () => setFoco(Math.max(f - 1, 0)),
    x: () => idFoco && alterna(idFoco, !sel.has(idFoco)),
    e: () => enviar(sel.size ? [...sel] : idFoco ? [idFoco] : []),
    t: () => idFoco && irPara('textos', idFoco),
    c: () => idFoco && copiarEmail(idFoco),
    Enter: () => idFoco && setDet(idFoco),
    Escape: () => setSel(new Set()),
  })

  return (
    <MotionConfig reducedMotion="user">
    <div className="pagina ad-painel">
      <header className="topo-vista"><div><h1>Painel</h1><p className="sub">O ponto da situação da Chancha, em direto.{estado === 'offline' && ' Sem ligação: pode estar desatualizado.'}</p></div></header>

      <div className="kpis ad-kpis">
        <div><b><Contador valor={likes.length} /></b><small>vagas de que gostou</small></div>
        <div className={porFazer.length ? 'destaque' : ''}><b><Contador valor={porFazer.length} /></b><small>para candidatar</small></div>
        <div><b><Contador valor={cands.length} /></b><small>candidaturas feitas</small></div>
        <div><b><Contador valor={cands.filter(emCurso).length} /></b><small>em curso</small></div>
        <div><b><Contador valor={cands.filter((c) => maxOrdem(c) >= 5).length} /></b><small>entrevistas</small></div>
        <div><b><Contador valor={stats.decisoesHoje} /></b><small>decisões dela hoje</small></div>
      </div>

      {seguimentos.length > 0 && (
        <Seccao titulo="Seguimentos em atraso" sub="Candidaturas enviadas há mais de uma semana, sem seguimento">
          <ul className="lista-trabalho ad-lista">
            {seguimentos.map(({ v, dias: atraso }) => (
              <li key={v.id}>
                <button className="lt-info" onClick={() => setDet(v.id)}><b>{v.empresa}</b><span>{v.role}</span><small><span className="ad-urgente">Há {atraso} {atraso === 1 ? 'dia' : 'dias'}</span> · {s.textos[v.id]?.ficheiros?.emailSeguimento ? 'email pronto' : 'sem email de seguimento'}</small></button>
                <div className="lt-acoes">
                  {s.textos[v.id]?.ficheiros?.emailSeguimento ? <button className="btn pequeno" onClick={() => copiarSeguimento(v.id)}>Copiar email</button> : <button className="btn pequeno" onClick={() => irPara('textos', v.id)}>Preparar</button>}
                  <button className="btn pequeno primario" onClick={() => feitoSeguimento(v.id)}>Feito</button>
                </div>
              </li>
            ))}
          </ul>
        </Seccao>
      )}

      {caladas.length > 0 && (
        <Seccao titulo="Sem resposta" sub="Candidaturas caladas há mais de seis semanas, ou duas semanas depois do seguimento">
          <SemResposta passos={caladas} onAbrir={setDet} />
        </Seccao>
      )}

      <Seccao
        titulo="Para candidatar"
        sub={porFazer.length ? `${comTextos} de ${porFazer.length} com textos prontos. Ordem: urgência, probabilidade e interesse.` : 'Pela ordem sugerida: urgência, probabilidade e interesse'}
        acao={<button className="btn pequeno" onClick={() => irPara('candidaturas')}>Ver quadro</button>}
      >
        {!porFazer.length ? (
          <Vazio titulo="Nada por candidatar" texto="Quando ela gostar de mais vagas, aparecem aqui já ordenadas." acao={<button className="btn pequeno" onClick={() => irPara('candidaturas')}>Ver candidaturas</button>} />
        ) : (
          <>
            <div className="ad-cabeca-lista">
              <label><Caixa marcada={todas} parcial={!todas && sel.size > 0} onChange={(on) => setSel(on ? new Set(visiveis.map((r) => r.v.id)) : new Set())} rotulo="Selecionar todas" /> <span>{sel.size ? `${sel.size} selecionadas` : 'Selecionar todas'}</span></label>
              <Dicas itens={[['J K', 'mover'], ['X', 'selecionar'], ['E', 'enviada'], ['T', 'textos'], ['C', 'copiar email']]} />
            </div>
            <ul className="lista-trabalho ad-lista">
              <AnimatePresence initial={false} mode="popLayout">
              {visiveis.map(({ v, dias }, i) => {
                const c = s.candidaturas[v.id]
                const pronto = temTextos(s.textos[v.id])
                const parada = diasPassados(v.gostouEm)
                return (
                  <motion.li key={v.id} {...linhaAnim(i, 48)} className={`${sel.has(v.id) ? 'sel' : ''} ${i === f ? 'foco' : ''}`} onMouseDown={() => setFoco(i)}>
                    <Caixa marcada={sel.has(v.id)} onChange={(on) => alterna(v.id, on)} rotulo={`Selecionar ${v.empresa}`} />
                    <button className="lt-info" onClick={() => setDet(v.id)}>
                      <b>{v.empresa}</b><span>{v.role}</span>
                      <small>{etapaDe(c).nome} · <em className={pronto ? 'ok' : 'falta'}>{pronto ? 'textos prontos' : 'sem textos'}</em> · {dias != null && dias >= 0 ? <span className={dias <= 7 ? 'ad-urgente' : ''}>{prazoLegivel(v.deadline)}</span> : <span className={parada >= 14 ? 'ad-urgente' : ''}>{parada > 0 ? `gostou há ${parada} ${parada === 1 ? 'dia' : 'dias'}` : 'gostou hoje'}</span>}</small>
                    </button>
                    <ChanceTag chance={v.chance} prob={v.pEfetiva ?? v.prob} />
                    <div className="lt-acoes">
                      {s.textos[v.id]?.ficheiros?.emailCandidatura && <button className="btn pequeno" onClick={() => copiarEmail(v.id)}>Copiar email</button>}
                      <button className="btn pequeno" onClick={() => irPara('textos', v.id)}>{pronto ? 'Textos' : 'Preparar'}</button>
                      <button className="btn pequeno primario" onClick={() => enviar([v.id])}>Enviada</button>
                    </div>
                  </motion.li>
                )
              })}
              </AnimatePresence>
            </ul>
            {!mais && porFazer.length > 12 && <button className="btn centro-btn" onClick={() => setMais(true)}>Mostrar as restantes ({porFazer.length - 12})</button>}
          </>
        )}
      </Seccao>

      <Seccao
        titulo="Atividade recente"
        acao={<div className="segmentos">{[['todos', 'Tudo'], ['ela', 'Chancha'], ['admin', 'Francisco']].map(([k, n]) => <button key={k} aria-pressed={quem === k} className={quem === k ? 'on' : ''} onClick={() => setQuem(k)}>{n}</button>)}</div>}
      >
        {!grupos.length ? <Vazio titulo="Sem atividade" texto="As decisões dela e as tuas aparecem aqui, por dia." /> : (
          <div className="ad-dias">
            {grupos.map((g) => (
              <div key={g.r}>
                <h4>{g.r}</h4>
                <ul className="atividade">
                  {g.l.map((e) => (
                    <li key={`${e.ts}_${e.id}_${e.tipo}`}>
                      <span className="ev-data">{horaCurta(e.ts)}</span>
                      <span><i className={`ad-por ${e.por === 'admin' ? 'eu' : ''}`}>{e.por === 'admin' ? 'Francisco' : 'Chancha'}</i> {ACAO[e.tipo] || e.tipo} <button className="ligacao-txt" onClick={() => setDet(e.id)}>{vagasPorId[e.id].empresa}</button></span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Seccao>

      <BarraLote n={sel.size} nome={sel.size === 1 ? 'selecionada' : 'selecionadas'} onLimpar={() => setSel(new Set())}>
        <button className="btn pequeno primario" onClick={() => enviar([...sel])}>Marcar como enviadas</button>
      </BarraLote>
      {barra}
      <FolhaVaga id={det} onFechar={() => setDet(null)} />
    </div>
    </MotionConfig>
  )
}
