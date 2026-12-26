import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import Detalhe from '../components/Detalhe'
import Folha from '../components/Folha'
import { ChanceTag } from '../components/Pecas'
import Icon from '../components/Icons'
import { useStore } from '../store'
import { CAMPOS_VAGA, DIFICULDADES, LINGUAS, completarVaga, mesclarVaga, nomeVeredicto } from '../lib/vaga'
import { estaAberta, fmtPct, prazoPassou } from '../lib/format'
import { vagaContem } from '../lib/procura'
import { useConfirmar } from '../components/Confirmar'
import { useNav } from '../nav'
import { BarraLote, BotaoEstado, Caixa, linhaAnim, Dicas, Vazio, useAtalhos, useDesfazer, useGuardado } from './pecas'

const ORDENS = [['rank', 'Ordem do modelo'], ['prob', 'Probabilidade'], ['empresa', 'Empresa A a Z'], ['recentes', 'Mais recentes']]
const VAZIA = { empresa: '', role: '', pais: '', dificuldade: 'Alta', fit: 3, match: 50, lingua: 'EN', ativa: 1 }
const ULTIMA_DO_EXCEL = 224
/** Acrescentada depois do Excel original, à mão, por importação ou pelos scripts. */
const acrescentada = (v) => v.id > ULTIMA_DO_EXCEL

function Formulario({ inicial, onGuardar, onCancelar, onSujo }) {
  const nova = !inicial.id
  const [v, setV] = useState(inicial)
  const [aGuardar, setAGuardar] = useState(false)
  const [tentou, setTentou] = useState(0)
  const limpo = useRef(JSON.stringify(inicial))
  // Diz à folha se há texto por guardar, para não o deitar fora sem perguntar.
  useEffect(() => { onSujo(JSON.stringify(v) !== limpo.current) }, [v, onSujo])
  const set = (k, x) => setV((o) => ({ ...o, [k]: x }))
  const valido = v.empresa?.trim() && v.role?.trim() && v.pais?.trim()
  const falta = ['empresa', 'role', 'pais'].filter((k) => !v[k]?.trim())
  const final = () => {
    if (!inicial.id) return v
    const alt = Object.fromEntries(Object.keys(v).filter((k) => String(v[k] ?? '') !== String(inicial[k] ?? '')).map((k) => [k, v[k]]))
    return mesclarVaga(inicial, alt)
  }
  const mudou = !inicial.id || JSON.stringify(v) !== JSON.stringify(inicial)
  const previa = completarVaga(final())
  const guardar = async (outra = false) => {
    if (aGuardar) return
    if (!valido) {
      setTentou((n) => n + 1)
      setTimeout(() => document.querySelector('.form-vaga label.falta input')?.focus(), 0)
      return
    }
    setAGuardar('a-guardar')
    const ok = await onGuardar(final(), outra)
    if (ok === false) { setAGuardar(false); return }
    limpo.current = JSON.stringify(v)
    onSujo(false)
    setAGuardar('ok')
    await new Promise((r) => setTimeout(r, outra ? 600 : 700))
    setAGuardar(false)
    if (!outra) { onCancelar(); return }
    const outraVaga = { ...VAZIA, empresa: v.empresa, pais: v.pais, cidade: v.cidade, tipoEmpresa: v.tipoEmpresa, area: v.area, dificuldade: v.dificuldade, lingua: v.lingua }
    limpo.current = JSON.stringify(outraVaga)
    setV(outraVaga)
  }
  return (
    <form className="form-vaga" noValidate onSubmit={(e) => { e.preventDefault(); guardar() }} onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); guardar(nova && e.shiftKey) } }}>
      <h3>{inicial.id ? `Editar vaga #${inicial.id}` : 'Nova vaga'}</h3>
      <div className="form-grelha">
        {CAMPOS_VAGA.map((c) => (
          <label key={c.k} className={`${c.tipo === 'texto' ? 'larga' : ''} ${tentou && c.obrig && !v[c.k]?.trim() ? `falta ${tentou % 2 ? 'a' : 'b'}` : ''}`}>{c.nome}{c.obrig && ' *'}
            {c.tipo === 'texto'
              ? <textarea rows={3} value={v[c.k] ?? ''} onChange={(e) => set(c.k, e.target.value)} />
              : <input type={c.tipo === 'url' ? 'url' : 'text'} value={v[c.k] ?? ''} onChange={(e) => set(c.k, e.target.value)} required={c.obrig} autoFocus={c.k === 'empresa' && !inicial.id} />}
          </label>
        ))}
        <label>Dificuldade de ser aceite
          <select value={v.dificuldade} onChange={(e) => set('dificuldade', e.target.value)}>{DIFICULDADES.map((d) => <option key={d.nome}>{d.nome}</option>)}</select>
        </label>
        <label>Língua-chave
          <select value={v.lingua || 'EN'} onChange={(e) => set('lingua', e.target.value)}>{LINGUAS.map((l) => <option key={l}>{l}</option>)}</select>
        </label>
        <label>Interesse (1 a 5): <b>{v.fit}</b>
          <input type="range" min="1" max="5" step="0.5" value={v.fit} onChange={(e) => set('fit', Number(e.target.value))} />
        </label>
        <label>Match com o CV (0 a 100): <b>{Math.round(v.match)}</b>
          <input type="range" min="0" max="100" value={v.match} onChange={(e) => set('match', Number(e.target.value))} />
        </label>
        <label>Salário bruto mín. (€/mês)<input type="number" value={v.salMin ?? ''} onChange={(e) => set('salMin', e.target.value)} /></label>
        <label>Salário bruto máx. (€/mês)<input type="number" value={v.salMax ?? ''} onChange={(e) => set('salMax', e.target.value)} /></label>
        <label className="interruptor"><input type="checkbox" checked={Number(v.ativa) === 1} onChange={(e) => set('ativa', e.target.checked ? 1 : 0)} /> Vaga aberta (aparece no baralho)</label>
      </div>
      <p className="ad-estimativa">Estimativa: probabilidade <b>{fmtPct(previa.pEfetiva)}</b>, chance {previa.chance.toLowerCase()}, avaliação «{nomeVeredicto(previa.veredicto)}». Mesma fórmula do modelo.</p>
      <div className="ad-rodape-form">
        <span className="nota-peq">{!valido ? `Falta: ${falta.map((k) => CAMPOS_VAGA.find((c) => c.k === k).nome.toLowerCase()).join(', ')}.` : mudou ? (nova ? 'Ctrl+Enter guarda; com Shift guarda e cria outra.' : 'Ctrl+Enter para guardar.') : 'Sem alterações.'}</span>
        <button type="button" className="btn leve" onClick={onCancelar}>Cancelar</button>
        {nova && <button type="button" className="btn" disabled={!!aGuardar} onClick={() => guardar(true)} title="Guarda e deixa o formulário aberto com a empresa e o país">Guardar e criar outra</button>}
        <BotaoEstado type="submit" estado={aGuardar} repouso="Guardar vaga" disabled={!!aGuardar || !mudou} />
      </div>
    </form>
  )
}

export default function VagasAdmin() {
  const { s, vagasTodas, guardarVaga, removerVaga } = useStore()
  const { avisar, barra } = useDesfazer()
  const [q, setQ] = useState('')
  const [filtro, setFiltro] = useGuardado('vagas-filtro', 'todas')
  const [ordem, setOrdem] = useGuardado('vagas-ordem', 'rank')
  const [edit, setEdit] = useState(null)
  const [ver, setVer] = useState(null)
  const [max, setMax] = useState(40)
  const [sel, setSel] = useState(() => new Set())
  const [foco, setFoco] = useState(0)
  const pesq = useRef(null)
  const sujo = useRef(false)
  const marcarSujo = useCallback((x) => { sujo.current = x }, [])
  const confirmar = useConfirmar()
  const { foco: pedida } = useNav()
  useEffect(() => { if (pedida?.aba === 'explorar') setVer(pedida.id) }, [pedida])
  const fecharForm = async () => {
    if (sujo.current && !(await confirmar({ titulo: 'Sair sem guardar?', texto: 'O que escreveste nesta vaga perde-se.', acao: 'Sair sem guardar', perigo: true }))) return
    sujo.current = false
    setEdit(null)
  }

  const casa = (v, f) => {
    const d = s.decisoes[v.id]?.estado
    if (f === 'escondidas') return !!v.removida
    if (v.removida) return false
    if (f === 'gostei') return d === 'like'
    if (f === 'sem') return d !== 'like' && d !== 'pass'
    if (f === 'minhas') return acrescentada(v)
    if (f === 'inativas') return !estaAberta(v)
    return true
  }
  const FILTROS = [['todas', 'Todas'], ['gostei', 'Gostou'], ['sem', 'Sem decisão'], ['minhas', 'Acrescentadas'], ['inativas', 'Fechadas'], ['escondidas', 'Escondidas']]
  const contagens = useMemo(() => Object.fromEntries(FILTROS.map(([k]) => [k, vagasTodas.filter((v) => casa(v, k)).length])), [vagasTodas, s.decisoes]) // eslint-disable-line react-hooks/exhaustive-deps

  const lista = useMemo(() => {
    const arr = vagasTodas
      .filter((v) => casa(v, filtro))
      .filter((v) => vagaContem(v, q))
    const cmp = {
      rank: (a, b) => a.rank - b.rank,
      prob: (a, b) => (b.pEfetiva ?? b.prob ?? 0) - (a.pEfetiva ?? a.prob ?? 0),
      empresa: (a, b) => String(a.empresa).localeCompare(String(b.empresa), 'pt'),
      recentes: (a, b) => b.id - a.id,
    }[ordem]
    return arr.sort((a, b) => (ordem === 'rank' ? acrescentada(b) - acrescentada(a) : 0) || cmp(a, b))
  }, [vagasTodas, filtro, q, ordem, s.decisoes]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setMax(40); setFoco(0) }, [filtro, q, ordem])
  const visiveis = lista.slice(0, max)
  const f = Math.max(0, Math.min(foco, visiveis.length - 1))
  const vFoco = visiveis[f]
  const alterna = (id, on) => setSel((o) => { const n = new Set(o); if (on) n.add(id); else n.delete(id); return n })
  const todas = visiveis.length > 0 && visiveis.every((v) => sel.has(v.id))

  // Esconder nunca apaga: a vaga sai das listas da Chancha e fica em «Escondidas», com as decisões e a candidatura intactas.
  const esconder = (vs) => {
    if (!vs.length) return
    vs.forEach((v) => removerVaga(v.id))
    setSel(new Set())
    avisar(vs.length === 1 ? `${vs[0].empresa}: escondida.` : `${vs.length} vagas escondidas.`, () => vs.forEach((v) => removerVaga(v.id, { restaurar: true })))
  }
  const restaurar = (vs) => {
    vs.forEach((v) => removerVaga(v.id, { restaurar: true }))
    setSel(new Set())
    avisar(vs.length === 1 ? `${vs[0].empresa}: restaurada.` : `${vs.length} vagas restauradas.`, () => vs.forEach((v) => removerVaga(v.id)))
  }
  const guardar = async (v, outra = false) => {
    const antes = edit?.id ? vagasTodas.find((x) => x.id === edit.id) : null
    const id = await guardarVaga(v)
    if (!id) return false
    avisar(antes ? `${v.empresa}: alterações guardadas.` : `${v.empresa}: vaga criada.`, antes ? () => guardarVaga(antes) : () => removerVaga(id))
  }

  const selVagas = vagasTodas.filter((v) => sel.has(v.id))
  const emEscondidas = filtro === 'escondidas'
  const vagaVer = ver ? vagasTodas.find((v) => v.id === ver) : null // inclui as escondidas

  useAtalhos({
    j: () => setFoco(Math.min(f + 1, visiveis.length - 1)), ArrowDown: () => setFoco(Math.min(f + 1, visiveis.length - 1)),
    k: () => setFoco(Math.max(f - 1, 0)), ArrowUp: () => setFoco(Math.max(f - 1, 0)),
    x: () => vFoco && alterna(vFoco.id, !sel.has(vFoco.id)),
    e: () => vFoco && setEdit(vFoco),
    Enter: () => vFoco && setVer(vFoco.id),
    h: () => vFoco && (vFoco.removida ? restaurar(sel.size ? selVagas : [vFoco]) : esconder(sel.size ? selVagas : [vFoco])),
    n: () => setEdit(VAZIA),
    '/': () => pesq.current?.focus(),
    Escape: () => setSel(new Set()),
  }, !edit)

  return (
    <MotionConfig reducedMotion="user">
    <div className="pagina ad-vagas">
      <header className="topo-vista">
        <div><h1>Vagas</h1><p className="sub">{lista.length} de {vagasTodas.length}. A Chancha vê as alterações logo.</p></div>
        <button className="btn primario" onClick={() => setEdit(VAZIA)}>Nova vaga</button>
      </header>

      <div className="ad-pesquisa">
        <Icon nome="search" tam={16} />
        <input ref={pesq} aria-label="Pesquisar vagas" placeholder="Pesquisar número, empresa, função, cidade ou área" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && (setQ(''), e.target.blur())} />
        {q ? <button onClick={() => setQ('')} aria-label="Limpar pesquisa"><Icon nome="x" tam={14} /></button> : <kbd className="ad-tecla">/</kbd>}
      </div>
      <div className="ad-filtros">
        <div className="segmentos">{FILTROS.map(([k, n]) => <button key={k} aria-pressed={filtro === k} className={filtro === k ? 'on' : ''} onClick={() => setFiltro(k)}><span>{n}{contagens[k] != null && <em>{contagens[k]}</em>}</span></button>)}</div>
        <label className="ad-ordem">Ordenar <select value={ordem} onChange={(e) => setOrdem(e.target.value)}>{ORDENS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
      </div>

      {lista.length > 0 && (
        <div className="ad-cabeca-lista">
          <label><Caixa marcada={todas} parcial={!todas && sel.size > 0} onChange={(on) => setSel(on ? new Set(visiveis.map((v) => v.id)) : new Set())} rotulo="Selecionar todas" /> <span>{sel.size ? `${sel.size} selecionadas` : 'Selecionar'}</span></label>
          <Dicas itens={[['J K', 'mover'], ['X', 'selecionar'], ['E', 'editar'], ['H', 'esconder'], ['N', 'nova']]} />
        </div>
      )}

      <ul className="tabela ad-tabela">
        <AnimatePresence initial mode="popLayout">
        {visiveis.map((v, i) => {
          const d = s.decisoes[v.id]?.estado
          return (
            <motion.li key={v.id} {...linhaAnim(i)} className={`${sel.has(v.id) ? 'sel' : ''} ${i === f ? 'foco' : ''} ${v.removida ? 'apagada' : ''}`} onMouseDown={() => setFoco(i)}>
              <Caixa marcada={sel.has(v.id)} onChange={(on) => alterna(v.id, on)} rotulo={`Selecionar ${v.empresa}`} />
              <button className="tab-lin" onClick={() => setVer(v.id)}>
                <span className="tab-nome"><b>{v.empresa}</b><span>{v.role}</span><small>#{v.id} · {[v.cidade, v.pais].filter(Boolean).join(', ')}</small></span>
                <span className="tab-n"><b>{fmtPct(v.pEfetiva ?? v.prob)}</b>{d === 'like' ? <small className="ad-gostou">Gostou</small> : d === 'pass' ? <small>Passou</small> : <small>Sem decisão</small>}</span>
              </button>
              <div className="tab-dec">
                {!estaAberta(v) && <span className="tag cinza">{prazoPassou(v) ? 'Prazo passado' : 'Fechada'}</span>}
                <ChanceTag chance={v.chance} prob={v.pEfetiva ?? v.prob} />
                <button className="btn pequeno" onClick={() => setEdit(v)}>Editar</button>
                {v.removida
                  ? <button className="btn pequeno" onClick={() => restaurar([v])}>Restaurar</button>
                  : <button className="btn leve pequeno" onClick={() => esconder([v])}>Esconder</button>}
              </div>
            </motion.li>
          )
        })}
        </AnimatePresence>
      </ul>
      {!lista.length && (
        <Vazio
          titulo={q ? `Nada para «${q}»` : emEscondidas ? 'Nenhuma vaga escondida' : 'Nenhuma vaga neste filtro'}
          texto={q ? 'Experimenta outra palavra ou muda o filtro.' : emEscondidas ? 'As vagas que escondes ficam aqui e podes restaurá-las.' : 'Muda o filtro ou cria uma vaga nova.'}
          acao={<div className="def-acoes"><button className="btn pequeno" onClick={() => { setQ(''); setFiltro('todas') }}>Ver todas</button><button className="btn pequeno primario" onClick={() => setEdit(VAZIA)}>Nova vaga</button></div>}
        />
      )}
      {max < lista.length && <button className="btn centro-btn" onClick={() => setMax(max + 40)}>Mostrar mais ({lista.length - max})</button>}

      <BarraLote n={sel.size} nome={sel.size === 1 ? 'selecionada' : 'selecionadas'} onLimpar={() => setSel(new Set())}>
        {emEscondidas
          ? <button className="btn pequeno primario" onClick={() => restaurar(selVagas)}>Restaurar</button>
          : <button className="btn pequeno primario" onClick={() => esconder(selVagas)}>Esconder</button>}
      </BarraLote>
      {barra}
      <Folha aberta={!!edit} onFechar={fecharForm} titulo="Vaga" largura={760}>
        {edit && <Formulario inicial={edit} onGuardar={guardar} onCancelar={fecharForm} onSujo={marcarSujo} />}
      </Folha>
      <Folha aberta={!!vagaVer} onFechar={() => setVer(null)} titulo="Detalhe da vaga">{vagaVer && <Detalhe v={vagaVer} />}</Folha>
    </div>
    </MotionConfig>
  )
}
