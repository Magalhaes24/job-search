import { useEffect, useMemo, useState } from 'react'
import FolhaVaga from '../components/FolhaVaga'
import Filtros from '../components/Filtros'
import Icon from '../components/Icons'
import { CatTag, ChanceTag, Monograma, Pesquisa, Segmentos, Vazio } from '../components/Pecas'
import { useStore } from '../store'
import { largarFoco } from '../nav'
import { aplicarFiltros, FILTROS_INICIAIS, filtrosAtivos, paisesDe } from '../lib/filtros'
import { estaAberta, fmtEuro, fmtPct, prazoPassou } from '../lib/format'

const BASE = { ...FILTROS_INICIAIS, incluirInativas: true }
const PAGINA = 40
// O que estava a ser procurado mantém-se ao ir a outro ecrã e voltar.
let lembrado = { f: BASE, decisao: 'todas' }

export default function Explorar({ foco }) {
  const { s, vagas, vagasPorId, vagasProntas, decidir, toast } = useStore()
  const [f, setF0] = useState(lembrado.f)
  const [decisao, setDecisao0] = useState(lembrado.decisao)
  const [fa, setFA] = useState(false)
  const [det, setDet] = useState(null)
  const [max, setMax] = useState(PAGINA)
  const setF = (x) => { setF0(x); setMax(PAGINA) }
  const setDecisao = (x) => { setDecisao0(x); setMax(PAGINA) }
  useEffect(() => { lembrado = { f, decisao } }, [f, decisao])

  // Um endereço com o número da vaga abre-a assim que ela chegar.
  const pedida = foco?.id && vagasPorId[foco.id] ? foco.id : null
  useEffect(() => { if (pedida) { largarFoco('explorar'); setDet(pedida) } }, [pedida])
  const emFalta = foco?.id && vagasProntas && !pedida ? foco.id : null
  useEffect(() => { if (emFalta) { largarFoco('explorar'); toast(`A vaga #${emFalta} já não está na lista.`) } }, [emFalta, toast])

  const filtradas = useMemo(() => aplicarFiltros(vagas, f), [vagas, f])
  const estadoDe = (v) => { const e = s.decisoes[v.id]?.estado; return e === 'like' || e === 'pass' ? e : 'novas' }
  const conta = (k) => (k === 'todas' ? filtradas.length : filtradas.filter((v) => estadoDe(v) === k).length)
  const lista = decisao === 'todas' ? filtradas : filtradas.filter((v) => estadoDe(v) === decisao)
  const nFiltros = filtrosAtivos(f, BASE)
  const limpar = () => { setF(BASE); setDecisao('todas') }

  return (
    <div className="pagina">
      <header className="topo-vista">
        <div><h1>Todas as vagas</h1><p className="sub">{lista.length === vagas.length ? `${vagas.length} vagas` : `${lista.length} de ${vagas.length} vagas`}. Procura, compara e decide sem passar pelo baralho.</p></div>
        <button className="icone-btn" onClick={() => setFA(true)} aria-label={nFiltros ? `Filtros, ${nFiltros} em uso` : 'Filtros'}><Icon nome="filter" />{nFiltros > 0 && <i className="ponto-n">{nFiltros}</i>}</button>
      </header>
      <Pesquisa larga valor={f.texto} onChange={(texto) => setF({ ...f, texto })} rotulo="Pesquisar empresa, função, cidade ou área" />
      <div className="barra-ferr">
        <Segmentos rotulo="Que vagas mostrar" valor={decisao} onChange={setDecisao} opcoes={[['todas', 'Todas', conta('todas')], ['novas', 'Por decidir', conta('novas')], ['like', 'Gostei', conta('like')], ['pass', 'Passei', conta('pass')]]} />
      </div>

      {!lista.length && (
        <Vazio icone="search" titulo={f.texto.trim() ? `Nada com «${f.texto.trim()}»` : 'Nenhuma vaga com estes filtros'} texto="Experimenta outra palavra ou tira alguns filtros.">
          <button className="btn primario" onClick={limpar}>Ver todas as vagas</button>
        </Vazio>
      )}

      <ul className="tabela">
        {lista.slice(0, max).map((v) => {
          const d = s.decisoes[v.id]?.estado
          return (
            <li key={v.id}>
              <button className="tab-lin" onClick={() => setDet(v.id)}>
                <Monograma empresa={v.empresa} tam={38} /><span className="tab-nome"><b>{v.empresa}</b><span>{v.role}</span><small>{[v.cidade, v.pais].filter(Boolean).join(', ')}</small></span>
                <span className="tab-n"><b>{fmtPct(v.pEfetiva ?? v.prob)}</b><small>{v.salMed ? fmtEuro(v.salMed) : '—'}</small></span>
              </button>
              <div className="tab-dec">
                <span className="tab-tags">
                  {!estaAberta(v) && <span className="tag cinza">{prazoPassou(v) ? 'Prazo passado' : 'Fechada'}</span>}
                  <CatTag area={v.area} />
                  <ChanceTag chance={v.chance} prob={v.pEfetiva ?? v.prob} />
                </span>
                <span className="tab-bts">
                  <button className={`mini-b like ${d === 'like' ? 'on' : ''}`} aria-pressed={d === 'like'} onClick={() => decidir(v.id, d === 'like' ? 'none' : 'like', { avisar: true })} aria-label={`Gosto: ${v.empresa}`}><Icon nome="check" tam={15} fino={2.4} /></button>
                  <button className={`mini-b pass ${d === 'pass' ? 'on' : ''}`} aria-pressed={d === 'pass'} onClick={() => decidir(v.id, d === 'pass' ? 'none' : 'pass', { avisar: true })} aria-label={`Passo: ${v.empresa}`}><Icon nome="x" tam={15} fino={2.4} /></button>
                </span>
              </div>
            </li>
          )
        })}
      </ul>
      {max < lista.length && <button className="btn centro-btn" onClick={() => setMax(max + PAGINA)}>Mostrar mais ({lista.length - max})</button>}

      <Filtros aberta={fa} onFechar={() => setFA(false)} f={f} setF={setF} paises={paisesDe(vagas)} total={lista.length} onLimpar={limpar} />
      <FolhaVaga id={det} onFechar={() => setDet(null)} />
    </div>
  )
}
