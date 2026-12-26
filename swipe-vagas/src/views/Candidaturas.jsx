import { useMemo, useState } from 'react'
import FolhaVaga from '../components/FolhaVaga'
import Icon from '../components/Icons'
import { ChanceTag, Contador, Explicacao, Monograma, Pesquisa, Seccao, Vazio } from '../components/Pecas'
import { estiloEmpresa, familiaCor } from '../lib/marca'
import { useStore } from '../store'
import { useNav } from '../nav'
import { ADMIN } from '../firebase'
import { diasAte, estaAberta, fmtPct } from '../lib/format'
import { t } from '../lib/papel'
import { vagaContem } from '../lib/procura'
import { dataDiaMes, proximosPassos } from '../lib/passos'
import { ETAPA, diasDesde, emCurso, etapaDe, foiEnviada, funil, maxOrdem } from '../lib/pipeline'

const COLUNAS = ['por-enviar', 'em-preparacao', 'enviada', 'em-analise', 'teste', 'entrevista', 'final', 'oferta', 'aceite']
const ENCERRADAS = ['recusada', 'sem-resposta', 'retirada']

function Cartao({ v, c, estado, onAbrir }) {
  const dias = diasDesde(c?.dataEnvio)
  const d = diasAte(v.deadline)
  return (
    <button className="kb-cartao" onClick={onAbrir} style={{ ...estiloEmpresa(v.empresa), '--fam': familiaCor(v.area) }}>
      <span className="kb-topo"><Monograma empresa={v.empresa} tam={26} /><b>{v.empresa}</b></span>
      <span>{v.role}</span>
      <small>{v.cidade}{foiEnviada(c) && dias != null ? ` · há ${dias} ${dias === 1 ? 'dia' : 'dias'}` : ''}</small>
      <div className="kb-rodape">
        <ChanceTag chance={v.chance} prob={v.pEfetiva ?? v.prob} />
        {['por-enviar', 'em-preparacao'].includes(estado) && (!estaAberta(v)
          ? <em className="tag cinza">Fechada</em>
          : d != null && d <= 14 && <em className="aviso-peq">{d === 0 ? 'Termina hoje' : d === 1 ? 'Termina amanhã' : `Termina em ${d} dias`}</em>)}
        {c?.dataEntrevista && ['entrevista', 'final'].includes(estado) && <em className="aviso-peq ok">Entrevista {dataDiaMes(c.dataEntrevista)}</em>}
      </div>
    </button>
  )
}

function Acompanhar({ vagas, jaTem, onEscolher }) {
  const [q, setQ] = useState('')
  const lista = useMemo(() => {
    if (q.trim().length < 2) return []
    return vagas.filter((v) => !jaTem.has(v.id) && vagaContem(v, q)).slice(0, 6)
  }, [q, vagas, jaTem])
  return (
    <div className="acompanhar">
      <Pesquisa larga valor={q} onChange={setQ} rotulo="Acompanhar outra vaga: empresa ou função" />
      {lista.length > 0 && (
        <ul className="sugestoes">
          {lista.map((v) => (
            <li key={v.id}><button onClick={() => { onEscolher(v); setQ('') }}><b>{v.empresa}</b><span>{v.role} · {v.cidade}</span><Icon nome="chevron" tam={16} /></button></li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function Candidaturas() {
  const { s, vagas, vagasPorId, atualizarCandidatura } = useStore()
  const { irPara } = useNav()
  const [det, setDet] = useState(null)
  const [verEnc, setVerEnc] = useState(false)

  const linhas = useMemo(() => {
    const ids = new Set()
    const out = []
    const add = (id) => {
      const v = vagasPorId[id]
      if (!v || ids.has(v.id)) return
      ids.add(v.id)
      const c = s.candidaturas[v.id]
      out.push({ v, c, estado: c?.estado && ETAPA[c.estado] ? c.estado : 'por-enviar' })
    }
    Object.values(s.decisoes).filter((d) => d.estado === 'like').forEach((d) => add(d.id))
    Object.keys(s.candidaturas).forEach((id) => add(Number(id)))
    return out
  }, [s.decisoes, s.candidaturas, vagasPorId])

  // Dentro de cada fase: primeiro as que ainda estão abertas, depois as mexidas há menos tempo.
  const fechada = (l) => ['por-enviar', 'em-preparacao'].includes(l.estado) && !estaAberta(l.v)
  const porEstado = (k) => linhas.filter((l) => l.estado === k).sort((a, b) => fechada(a) - fechada(b) || (b.c?.ts ?? 0) - (a.c?.ts ?? 0))
  const cands = linhas.map((l) => l.c).filter(foiEnviada)
  const f = funil(cands)
  const emJogo = cands.filter(emCurso).length
  const entrevistas = cands.filter((c) => maxOrdem(c) >= 5).length
  const porCandidatar = linhas.filter((l) => ['por-enviar', 'em-preparacao'].includes(l.estado) && estaAberta(l.v)).length
  const taxaResposta = f[0].n ? f[1].n / f[0].n : null
  const passos = useMemo(() => proximosPassos(linhas), [linhas])

  const decs = Object.values(s.decisoes).filter((d) => vagasPorId[d.id])
  const nLike = decs.filter((d) => d.estado === 'like').length
  const nPass = decs.filter((d) => d.estado === 'pass').length
  const porDecidir = vagas.filter((v) => estaAberta(v) && !['like', 'pass'].includes(s.decisoes[v.id]?.estado)).length

  const encerradas = ENCERRADAS.flatMap(porEstado)

  return (
    <div className="pagina candidaturas">
      <header className="topo-vista">
        <div>
          <h1>{ADMIN ? 'Candidaturas da Chancha' : 'Candidaturas'}</h1>
          <p className="sub">{ADMIN ? 'Todas as vagas de que ela gostou e o ponto em que cada processo está.' : 'O ponto em que está cada vaga de que gostaste, da candidatura à oferta.'}</p>
        </div>
      </header>

      <div className="kpis">
        <div><b><Contador valor={nLike} /></b><small>{t('vagas de que gostaste', 'vagas de que gostou')}{nPass ? `, em ${nLike + nPass} decididas` : ''}</small></div>
        <div><b><Contador valor={porCandidatar} /></b><small>por candidatar, ainda abertas</small></div>
        <div><b><Contador valor={f[0].n} /></b><small>candidaturas feitas</small></div>
        <div><b><Contador valor={emJogo} /></b><small>em curso</small></div>
        <div><b><Contador valor={entrevistas} /></b><small>chegaram a entrevista</small></div>
        <div><b>{taxaResposta != null ? fmtPct(taxaResposta, 0) : '—'}</b><small>já tiveram resposta</small></div>
      </div>

      {passos.length > 0 && (
        <Seccao titulo="Próximos passos" sub="O que merece atenção primeiro">
          <ul className="passos">
            {passos.slice(0, 8).map((p) => (
              <li key={p.k}>
                <button onClick={() => setDet(p.v.id)}>
                  <i className={`ponto-p ${p.tom}`} />
                  <span><b>{p.v.empresa}</b><small>{p.v.role}</small></span>
                  <em>{p.texto}</em>
                  <Icon nome="chevron" tam={16} />
                </button>
              </li>
            ))}
          </ul>
        </Seccao>
      )}

      <Seccao titulo="Quadro" sub="Cada coluna é uma fase. Abre uma vaga para a mudar de fase.">
        {ADMIN && (
          <Acompanhar vagas={vagas} jaTem={new Set(linhas.map((l) => l.v.id))} onEscolher={(v) => { atualizarCandidatura(v.id, { estado: 'em-preparacao' }); setDet(v.id) }} />
        )}
        {!linhas.length ? (
          <Vazio icone="envio" titulo="Ainda não há vagas em acompanhamento" texto={ADMIN ? 'Quando a Chancha gostar de vagas no baralho, aparecem aqui. Também podes acompanhar uma vaga à mão, pela pesquisa acima.' : 'Arrasta para a direita as vagas que queres considerar. Cada uma aparece aqui, na fase «Por candidatar».'}>
            {!ADMIN && <button className="btn primario" onClick={() => irPara('descobrir')}>Ir ao baralho</button>}
          </Vazio>
        ) : (
          <>
          <nav className="kb-fases" aria-label="Saltar para uma fase">
            {COLUNAS.map((k) => {
              const n = porEstado(k).length
              return (
                <button key={k} className={n ? '' : 'zero'} style={{ '--c': ETAPA[k].cor }} onClick={() => document.getElementById(`kb-${k}`)?.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' })}>
                  <i />{ETAPA[k].curto}<b>{n}</b>
                </button>
              )
            })}
          </nav>
          <div className="kb" role="list">
            {COLUNAS.map((k) => {
              const col = porEstado(k)
              const e = ETAPA[k]
              return (
                <section key={k} id={`kb-${k}`} className={`kb-col ${col.length ? '' : 'vazia'}`} role="listitem" aria-label={e.nome} style={{ '--c': e.cor }}>
                  <header title={e.ajuda}><i /><h3>{e.nome}</h3><em>{col.length}</em></header>
                  <div className="kb-lista">
                    {col.map(({ v, c, estado }) => <Cartao key={v.id} v={v} c={c} estado={estado} onAbrir={() => setDet(v.id)} />)}
                    {!col.length && <p className="kb-vazio">—</p>}
                  </div>
                </section>
              )
            })}
          </div>
          </>
        )}
      </Seccao>

      {encerradas.length > 0 && (
        <Seccao titulo={`Encerradas · ${encerradas.length}`} sub="Recusadas, sem resposta ou retiradas">
          <button className="btn leve pequeno" onClick={() => setVerEnc(!verEnc)} aria-expanded={verEnc}>{verEnc ? 'Esconder' : 'Mostrar'}</button>
          {verEnc && (
            <ul className="tabela enc">
              {encerradas.map(({ v, c, estado }) => (
                <li key={v.id}>
                  <button className="tab-lin" onClick={() => setDet(v.id)}>
                    <span className="tab-nome"><b>{v.empresa}</b><span>{v.role}</span><small>{etapaDe(c).nome}{c?.dataEnvio ? ` · enviada a ${dataDiaMes(c.dataEnvio)}` : ''}</small></span>
                    <span className="tab-n"><span className="tag" style={{ '--c': ETAPA[estado].cor }}><b />{ETAPA[estado].curto}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Seccao>
      )}

      {f[0].n > 0 && (
        <Seccao titulo="Funil" sub="Quantas candidaturas chegaram a cada passo">
          <ol className="funil">
            {f.map((x, i) => (
              <li key={x.k}>
                <span className="fu-nome">{x.nome}</span>
                <b>{x.n}</b>
                <div className="fu-pista" role="presentation"><i style={{ width: `${(x.n / Math.max(f[0].n, 1)) * 100}%` }} /></div>
                <small>{i === 0 ? 'ponto de partida' : f[i - 1].n ? `${Math.round((x.n / f[i - 1].n) * 100)}% do passo anterior` : '—'}</small>
              </li>
            ))}
          </ol>
          <Explicacao titulo="Como ler o funil">
            Conta as candidaturas que alguma vez chegaram a cada passo, mesmo que depois tenham sido recusadas. «Com resposta» inclui convites, pedidos de informação e recusas.
          </Explicacao>
        </Seccao>
      )}

      <Seccao titulo="As decisões" sub={t('O que decidiste até agora no baralho', 'O que ela decidiu até agora no baralho')}>
        <div className="kpis">
          <div><b>{nLike}</b><small>{t('gostaste', 'gostou')}</small></div>
          <div><b>{nPass}</b><small>{t('passaste', 'passou')}</small></div>
          <div><b>{porDecidir}</b><small>abertas por decidir</small></div>
          <div><b>{nLike + nPass ? fmtPct(nLike / (nLike + nPass), 0) : '—'}</b><small>taxa de gosto</small></div>
        </div>
        <p className="nota-peq">Os gráficos por país, área e probabilidade, só com as vagas votadas, estão em <button className="ligacao-txt" onClick={() => irPara('analise')}>Análise</button>.</p>
      </Seccao>

      <FolhaVaga id={det} onFechar={() => setDet(null)} />
    </div>
  )
}
