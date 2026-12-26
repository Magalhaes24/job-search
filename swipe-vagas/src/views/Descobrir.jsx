import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Deck from '../components/Deck'
import FolhaVaga from '../components/FolhaVaga'
import Filtros from '../components/Filtros'
import Icon from '../components/Icons'
import { Anel, Contador } from '../components/Pecas'
import Shortlist from './Shortlist'
import Intro from '../components/Intro'
import { useStore } from '../store'
import { META_DIARIA } from '../lib/gamify'
import { aprender, ordenarPorGosto } from '../lib/preferencias'
import { aplicarFiltros, FILTROS_INICIAIS, filtrosAtivos, filtrosValidos, paisesDe } from '../lib/filtros'
import { haCamadas } from '../lib/camadas'

const LS_F = 'swipe-vagas:filtros'
const lerFiltros = () => {
  try { return filtrosValidos(JSON.parse(localStorage.getItem(LS_F) || '{}')) } catch { return FILTROS_INICIAIS }
}

export default function Descobrir({ irPara }) {
  const { s, vagas, stats, decidir, desfazerUltima, toast } = useStore()
  const [f, setF] = useState(lerFiltros)
  const [filtrosAbertos, setFA] = useState(false)
  const [detalhe, setDetalhe] = useState(null) // id da vaga aberta
  const ref = useRef(null)
  const bts = useRef({})

  useEffect(() => { try { localStorage.setItem(LS_F, JSON.stringify(f)) } catch { /* ok */ } }, [f])

  const base = useMemo(() => aplicarFiltros(vagas, f), [vagas, f])
  const fila = useMemo(() => {
    const porDecidir = base.filter((v) => { const d = s.decisoes[v.id]; return !d || d.estado === 'none' })
    // Na ordem «Ranking do modelo» a fila aprende com os swipes (atributos que ela gosta ou evita)
    if (f.ordem !== 'rank') return porDecidir
    return ordenarPorGosto(porDecidir, s.decisoes, aprender(vagas, s.decisoes)).map((x) => ({ ...x.v, motivoOrdem: x.motivo }))
  }, [base, s.decisoes, f.ordem, vagas])
  const decididasNoFiltro = base.length - fila.length
  // Vagas por decidir que os filtros estão a esconder.
  const nFiltros = filtrosAtivos(f)
  const escondidas = useMemo(() => {
    if (fila.length || !nFiltros) return 0
    return aplicarFiltros(vagas, FILTROS_INICIAIS).filter((v) => !['like', 'pass'].includes(s.decisoes[v.id]?.estado)).length
  }, [fila.length, nFiltros, vagas, s.decisoes])

  const onDecidir = useCallback((v, d) => {
    if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      bts.current[d]?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.16)', offset: 0.4 }, { transform: 'scale(1)' }], { duration: 340, easing: 'cubic-bezier(.3,1.4,.5,1)' })
    }
    if (d === 'star') decidir(v.id, 'like', { star: true })
    else decidir(v.id, d)
  }, [decidir])

  useEffect(() => {
    const k = (e) => {
      if (haCamadas() || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return // Alt+← é «Voltar» no browser
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return
      if (e.key === 'ArrowRight') ref.current?.like()
      else if (e.key === 'ArrowLeft') ref.current?.pass()
      else if (e.key === 'ArrowUp') { e.preventDefault(); ref.current?.star() }
      else if (e.key === 'Backspace' || e.key.toLowerCase() === 'z') desfazerUltima()
      else if ((e.key === ' ' || e.key === 'Enter') && fila[0]) {
        if (e.target.closest?.('button, a, summary')) return // o botão com foco responde por si
        e.preventDefault()
        setDetalhe(fila[0].id)
      }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [fila, desfazerUltima])

  const fimAvisado = useRef(true) // só avisa quando acaba à frente dela, não ao entrar num baralho já vazio
  useEffect(() => {
    if (fila.length === 0 && base.length > 0 && !escondidas && !fimAvisado.current) {
      fimAvisado.current = true
      toast('Baralho terminado. Boa sessão.')
    }
    if (fila.length > 0) fimAvisado.current = false
  }, [fila.length, base.length, escondidas, toast])

  return (
    <div className="descobrir">
      <Intro />
      <header className="topo-vista">
        <div>
          <h1>Descobrir</h1>
          <p className="sub" aria-live="polite">{fila.length > 0 ? <>{fila.length} por decidir{decididasNoFiltro > 0 && <span className="so-largo"> · {decididasNoFiltro} já decididas</span>}</> : 'Sem vagas por decidir com estes filtros'}</p>
        </div>
        <div className="topo-acoes">
          <Anel valor={Math.min(stats.decisoesHoje, META_DIARIA)} max={META_DIARIA} tam={46} grosso={5} cor="var(--tinta)" legenda="Meta de hoje">
            <span className="mini"><Contador valor={stats.decisoesHoje} /></span>
          </Anel>
          <button className="icone-btn" onClick={() => setFA(true)} aria-label={nFiltros ? `Filtros, ${nFiltros} em uso` : 'Filtros'}>
            <Icon nome="filter" />{nFiltros > 0 && <i className="ponto-n">{nFiltros}</i>}
          </button>
        </div>
      </header>

      {fila.length > 0 ? (
        <>
          <Deck ref={ref} fila={fila} onDecidir={onDecidir} onDetalhes={(v) => setDetalhe(v.id)} />
          <div className="botoes-deck">
            <button className="rb pequeno" onClick={desfazerUltima} aria-label="Desfazer" title="Desfazer (Z)"><Icon nome="undo" tam={20} /></button>
            <button ref={(e) => { bts.current.pass = e }} className="rb grande pass" onClick={() => ref.current?.pass()} aria-label="Passo" title="Passo (←)"><Icon nome="x" tam={30} fino={2.4} /></button>
            <button ref={(e) => { bts.current.star = e }} className="rb pequeno prio" onClick={() => ref.current?.star()} aria-label="Prioridade" title="Prioridade (↑)"><Icon nome="star" tam={20} /></button>
            <button ref={(e) => { bts.current.like = e }} className="rb grande like" onClick={() => ref.current?.like()} aria-label="Gosto" title="Gosto (→)"><Icon nome="check" tam={30} fino={2.4} /></button>
            <button className="rb pequeno" onClick={() => setDetalhe(fila[0].id)} aria-label="Ver tudo" title="Ver tudo (espaço)"><Icon nome="info" tam={20} /></button>
          </div>
          <p className="dica-teclas">← passo · → gosto · ↑ prioridade · Z desfaz · espaço abre os detalhes</p>
        </>
      ) : (
        <div className="fim">
          <div className="fim-heroi">
            <span className="fim-selo">
              {base.length === 0 ? <Icon nome="filter" tam={30} fino={2.2} /> : (
                <svg width="64" height="64" viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle className="selo-anel" cx="32" cy="32" r="30" transform="rotate(-90 32 32)" />
                  <path className="selo-check" d="M20 33l8 8 16-17" strokeWidth="3.2" />
                </svg>
              )}
            </span>
            <h2>{base.length === 0 ? 'Nenhuma vaga com estes filtros' : escondidas ? 'Acabaram as vagas com estes filtros' : 'Baralho terminado'}</h2>
            {base.length === 0 ? (
              <>
                <p className="sub">Os filtros estão a esconder tudo. Limpa-os para voltar a ver as vagas.</p>
                <div className="fim-acoes"><button className="btn primario" onClick={() => setF(FILTROS_INICIAIS)}>Limpar filtros</button></div>
              </>
            ) : (
              <>
                <p className="sub">{escondidas ? `Os filtros estão a esconder ${escondidas === 1 ? 'uma vaga' : `${escondidas} vagas`} que ainda não viste.` : 'Já viste todas as vagas abertas. Agora é candidatares-te às que mais te interessam.'}</p>
                <div className="fim-numeros">
                  <div><b>{stats.likes}</b><small>{stats.likes === 1 ? 'gosto' : 'gostos'}</small></div>
                  <div><b>{stats.passes}</b><small>{stats.passes === 1 ? 'passo' : 'passos'}</small></div>
                  <div><b>{stats.candidaturas}</b><small>{stats.candidaturas === 1 ? 'candidatura' : 'candidaturas'}</small></div>
                </div>
                <div className="fim-acoes">
                  {escondidas > 0
                    ? <button className="btn primario" onClick={() => setF(FILTROS_INICIAIS)}>Limpar filtros</button>
                    : <button className="btn primario" onClick={() => irPara('candidaturas')}>Ver candidaturas</button>}
                  <button className="btn" onClick={() => irPara('historico')}>Rever decisões</button>
                </div>
              </>
            )}
          </div>
          {base.length > 0 && <Shortlist embutido irPara={irPara} />}
        </div>
      )}

      <Filtros aberta={filtrosAbertos} onFechar={() => setFA(false)} f={f} setF={setF} paises={paisesDe(vagas)} total={fila.length} onLimpar={() => setF(FILTROS_INICIAIS)} />
      <FolhaVaga id={detalhe} onFechar={() => setDetalhe(null)} noBaralho />
    </div>
  )
}
