import { useMemo, useState } from 'react'
import { Pesquisa, Segmentos, Vazio } from '../components/Pecas'
import FolhaVaga from '../components/FolhaVaga'
import Icon from '../components/Icons'
import { useStore } from '../store'
import { dataCurta, diaChave, horaCurta } from '../lib/format'
import { vagaContem } from '../lib/procura'

const PAGINA = 50

export default function Historico({ irPara }) {
  const { s, vagasPorId, decidir, stats } = useStore()
  const [filtro, setFiltro] = useState('todas')
  const [texto, setTexto] = useState('')
  const [det, setDet] = useState(null)

  const [max, setMax] = useState(PAGINA)
  const mudar = (fn) => (x) => { fn(x); setMax(PAGINA) } // outra procura começa do princípio

  const todas = useMemo(
    () => Object.values(s.decisoes)
      .filter((d) => (d.estado === 'like' || d.estado === 'pass') && vagasPorId[d.id])
      .map((d) => ({ ...d, v: vagasPorId[d.id] }))
      .sort((a, b) => b.ts - a.ts),
    [s.decisoes, vagasPorId],
  )
  const cumpre = { todas: () => true, like: (d) => d.estado === 'like', pass: (d) => d.estado === 'pass', prio: (d) => d.star }
  const conta = (k) => todas.filter(cumpre[k]).length
  const itens = todas.filter((d) => cumpre[filtro](d) && vagaContem(d.v, texto))
  const grupos = []
  itens.slice(0, max).forEach((it) => {
    const k = diaChave(it.ts)
    const ult = grupos[grupos.length - 1]
    if (ult?.k === k) ult.itens.push(it)
    else grupos.push({ k, ts: it.ts, itens: [it] })
  })

  return (
    <div className="pagina">
      <header className="topo-vista">
        <div><h1>Histórico</h1><p className="sub">{todas.length} {todas.length === 1 ? 'decisão' : 'decisões'}{stats.mudancas ? `, ${stats.mudancas} ${stats.mudancas === 1 ? 'mudada' : 'mudadas'} depois` : ''}. Podes mudar qualquer uma.</p></div>
      </header>
      <div className="barra-ferr">
        <Segmentos rotulo="Que decisões mostrar" valor={filtro} onChange={mudar(setFiltro)} opcoes={[['todas', 'Todas', conta('todas')], ['like', 'Gostei', conta('like')], ['pass', 'Passei', conta('pass')], ['prio', 'Prioridade', conta('prio')]]} />
        <Pesquisa valor={texto} onChange={mudar(setTexto)} rotulo="Pesquisar empresa, função ou cidade" />
      </div>

      {!itens.length && (
        !todas.length ? (
          <Vazio icone="clock" titulo="Ainda não decidiste nenhuma vaga" texto="Cada gosto e cada passo do baralho fica registado aqui, e podes mudar de ideias.">
            <button className="btn primario" onClick={() => irPara('descobrir')}>Ir ao baralho</button>
          </Vazio>
        ) : (
          <Vazio icone="search" titulo={texto ? `Nada com «${texto.trim()}»` : 'Nada neste separador'} texto={texto ? 'Experimenta outra palavra, ou procura em todas as decisões.' : 'A estrela marca-se no baralho ou no detalhe de uma vaga.'}>
            <button className="btn" onClick={() => { mudar(setTexto)(''); setFiltro('todas') }}>Ver todas as decisões</button>
          </Vazio>
        )
      )}

      {grupos.map((g) => (
        <section key={g.k} className="grupo">
          <h4>{new Date(g.ts).toDateString() === new Date().toDateString() ? 'Hoje' : dataCurta(g.ts)}</h4>
          <ul className="hist">
            {g.itens.map(({ v, estado, star, ts }) => (
              <li key={v.id}>
                <button className="hist-info" onClick={() => setDet(v.id)}>
                  <span className={`pilula ${estado}`}>{estado === 'like' ? (star ? 'Prioridade' : 'Gosto') : 'Passo'}</span>
                  <span className="hist-txt"><b>{v.empresa}</b><small>{v.role} · {horaCurta(ts)}</small></span>
                </button>
                <div className="hist-acoes">
                  {estado === 'pass' ? (
                    <button className="btn pequeno" onClick={() => decidir(v.id, 'like', { avisar: true })}><Icon nome="check" tam={14} /> Afinal, gosto</button>
                  ) : (
                    <button className="btn pequeno" onClick={() => decidir(v.id, 'pass', { avisar: true })}><Icon nome="x" tam={14} /> Afinal, passo</button>
                  )}
                  <button className="btn pequeno leve" onClick={() => decidir(v.id, 'none', { avisar: true })}>Voltar ao baralho</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {itens.length > max && <button className="btn centro-btn" onClick={() => setMax(max + PAGINA)}>Mostrar mais ({itens.length - max})</button>}

      <FolhaVaga id={det} onFechar={() => setDet(null)} />
    </div>
  )
}
