import { useMemo, useState } from 'react'
import { BarrasH, Curva, Dispersao, Rosca } from '../components/Graficos'
import { Explicacao, Segmentos, Seccao, Vazio } from '../components/Pecas'
import { useStore } from '../store'
import { familiaDe, PESOS, pAlgumaOferta, TAXAS_BASE } from '../lib/model'
import { foiEnviada } from '../lib/pipeline'
import { familiaCorPorNome } from '../lib/marca'
import { t } from '../lib/papel'
import { estaAberta, fmtEuro, fmtNum, fmtPct } from '../lib/format'

const contar = (arr, f) => {
  const m = {}
  arr.forEach((x) => { const k = f(x); m[k] = (m[k] || 0) + 1 })
  return Object.entries(m).map(([nome, valor]) => ({ nome, valor })).sort((a, b) => b.valor - a.valor)
}
const media = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)

export default function Analise() {
  const { vagas, s } = useStore()
  const [escopo, setEscopo] = useState(() => { try { return localStorage.getItem('swipe-vagas:escopo') || 'gostei' } catch { return 'gostei' } })
  const mudarEscopo = (e) => { setEscopo(e); try { localStorage.setItem('swipe-vagas:escopo', e) } catch { /* ok */ } }

  // O universo da análise: por omissão, só as vagas que a Chancha votou.
  const universo = useMemo(() => {
    if (escopo === 'todas') return vagas.filter((v) => estaAberta(v))
    if (escopo === 'enviadas') return vagas.filter((v) => foiEnviada(s.candidaturas[v.id]))
    return vagas.filter((v) => s.decisoes[v.id]?.estado === 'like')
  }, [vagas, s.decisoes, s.candidaturas, escopo])
  const ativas = universo
  const NOME_ESCOPO = { gostei: t('as vagas de que gostaste', 'as vagas de que ela gostou'), enviadas: 'as candidaturas já enviadas', todas: 'todas as vagas abertas' }[escopo]

  // Decisões: gostos e passes por país e por área, sobre todas as vagas decididas.
  const decididas = useMemo(
    () => vagas.filter((v) => ['like', 'pass'].includes(s.decisoes[v.id]?.estado)),
    [vagas, s.decisoes],
  )
  const taxaPor = (f) => {
    const m = {}
    decididas.forEach((v) => {
      const k = f(v)
      const e = (m[k] ||= { nome: k, gostos: 0, n: 0 })
      e.n++
      if (s.decisoes[v.id].estado === 'like') e.gostos++
    })
    return Object.values(m).filter((x) => x.n >= 2).map((x) => ({ nome: `${x.nome} (${x.gostos}/${x.n})`, valor: x.gostos / x.n, cor: familiaCorPorNome(x.nome) })).sort((a, b) => b.valor - a.valor).slice(0, 8)
  }
  const [nEscolhido, setN] = useState(10)
  const [rho, setRho] = useState(0.5)

  const veredictos = [
    { k: 'Prioridade', nome: 'Prioridade', cor: 'var(--verde)' },
    { k: 'Candidatar (reach)', nome: 'Vale a tentativa', cor: 'var(--azul)' },
    { k: 'Reserva', nome: 'Reserva', cor: 'var(--cinza)' },
  ].map(({ k, ...x }) => ({ ...x, valor: ativas.filter((v) => v.veredicto === k).length }))

  const porPais = contar(ativas, (v) => v.pais || 'Não indicado').slice(0, 8)
  const porTipo = contar(ativas, (v) => v.tipoEmpresa || 'Não indicado').slice(0, 8)
  const top = [...ativas].sort((a, b) => b.indice - a.indice).slice(0, 12)
  const ordenadas = useMemo(() => [...ativas].sort((a, b) => b.indice - a.indice), [ativas])
  const ps = ordenadas.map((v) => v.pEfetiva ?? v.prob)
  // O gráfico vai até às vagas que existem no grupo, com um máximo de 40.
  const maxN = Math.min(40, ps.length)
  const n = Math.min(nEscolhido, maxN)
  const curva = (r) => Array.from({ length: maxN + 1 }, (_, i) => [i, pAlgumaOferta(ps.slice(0, i), r)])
  const pN = pAlgumaOferta(ps.slice(0, n), rho)

  const porLingua = useMemo(() => {
    const m = {}
    ativas.forEach((v) => { (m[v.lingua] ||= []).push(v) })
    return Object.entries(m).map(([l, a]) => ({ l, n: a.length, m: media(a.map((v) => v.match)), p: media(a.map((v) => v.pEfetiva ?? v.prob)) })).sort((a, b) => b.n - a.n)
  }, [ativas])
  const L = (l) => porLingua.find((x) => x.l === l)
  const nomeL = { PT: 'Português', EN: 'Inglês', FR: 'Francês', DE: 'Alemão', ES: 'Espanhol', IT: 'Italiano', NL: 'Neerlandês' }

  // Compara as línguas que existem mesmo neste grupo, da que encaixa melhor para a pior.
  const linguas = ['PT', 'EN', 'FR', 'DE'].map(L).filter(Boolean).sort((a, b) => b.m - a.m)
  const fraseLinguas = linguas.map((x) => `${fmtNum(x.m)} em ${nomeL[x.l].toLowerCase()}`).join(', ').replace(/, ([^,]*)$/, ' e $1')

  const pt = ativas.filter((v) => v.pais === 'Portugal')
  const sal = (a) => media(a.map((v) => v.salMed).filter(Boolean))

  return (
    <div className="pagina analise">
      <header className="topo-vista"><div><h1>Análise</h1><p className="sub">{t('O que as tuas decisões dizem e onde as tuas hipóteses são melhores.', 'O que as decisões dela dizem e onde as hipóteses são melhores.')}</p></div></header>
      <Segmentos rotulo="Que vagas analisar" valor={escopo} onChange={mudarEscopo} opcoes={[['gostei', 'Gostei'], ['enviadas', 'Enviadas'], ['todas', 'Todas as abertas']]} />
      <p className="nota-peq">A mostrar {NOME_ESCOPO} ({ativas.length}).</p>

      {decididas.length > 0 && (
        <Seccao titulo={t('As tuas decisões', 'As decisões dela')} sub={`${decididas.length} vagas decididas`}>
          <div className="duas-col">
            <div><h4>Taxa de gosto por país</h4><BarrasH dados={taxaPor((v) => v.pais || 'Não indicado')} formato={(x) => fmtPct(x, 0)} max={1} /></div>
            <div><h4>Taxa de gosto por área</h4><BarrasH dados={taxaPor((v) => familiaDe(v.area))} formato={(x) => fmtPct(x, 0)} max={1} /></div>
          </div>
          <Explicacao>
            {t('Entre parênteses: vagas de que gostaste sobre as que viste nesse grupo.', 'Entre parênteses: vagas de que ela gostou sobre as que viu nesse grupo.')} Só aparecem grupos com pelo menos duas vagas decididas. Mostra onde estão, de facto, as preferências {t('tuas', 'dela')}.
          </Explicacao>
        </Seccao>
      )}

      {!ativas.length ? (
        <Vazio icone="chart" titulo="Ainda não há vagas neste grupo" texto={escopo === 'todas' ? 'Não há vagas ativas.' : escopo === 'enviadas' ? t('Quando marcares a primeira candidatura como enviada, os números aparecem aqui.', 'Quando a primeira candidatura for marcada como enviada, os números aparecem aqui.') : t('Faz swipe para a direita em algumas vagas do baralho e a análise aparece aqui.', 'Quando ela gostar de algumas vagas no baralho, a análise aparece aqui.')} />
      ) : (<>

      <div className="kpis">
        <div><b>{escopo === 'todas' ? vagas.length : ativas.length}</b><small>{escopo === 'todas' ? 'vagas no total' : 'vagas neste grupo'}</small></div>
        {escopo === 'todas' && <div><b>{ativas.length}</b><small>abertas ou por confirmar</small></div>}
        <div><b>{pt.length}</b><small>em Portugal</small></div>
        <div><b>{veredictos[0].valor}</b><small>com a melhor avaliação do modelo</small></div>
        <div><b>{fmtPct(media(ps))}</b><small>probabilidade média</small></div>
        <div><b>{fmtEuro(sal(ativas))}</b><small>salário bruto médio estimado/mês</small></div>
      </div>
      <Explicacao titulo="Como ler os números">
        {escopo === 'todas' ? 'Contam as vagas abertas ou ainda por confirmar. Ficam de fora as fechadas, as que já passaram do prazo e as que ainda não abriram. ' : 'Só contam as vagas do grupo escolhido em cima, incluindo as que entretanto fecharam. '}A probabilidade é uma estimativa feita a partir da dificuldade da vaga e do match {t('com o teu CV', 'com o CV dela')}.
      </Explicacao>

      <Seccao titulo="Avaliação do modelo" sub="Quantas vagas caem em cada categoria">
        <Rosca dados={veredictos} centro={<><b>{ativas.length}</b><small>{ativas.length === 1 ? 'vaga' : 'vagas'}</small></>} />
        <Explicacao>
          Cada vaga recebe uma pontuação: 60% o interesse em PE e finanças e 40% a facilidade de entrar. Com 3,5 ou mais é «Prioridade», entre 3 e 3,4 é «Vale a tentativa», uma aposta mais difícil, e abaixo de 3 é «Reserva».
        </Explicacao>
      </Seccao>

      <Seccao titulo="Onde estão as vagas" sub="Por país e por tipo de empresa">
        <div className="duas-col">
          <div><h4>País</h4><BarrasH dados={porPais} destaque="Portugal" /></div>
          <div><h4>Tipo de empresa</h4><BarrasH dados={porTipo} /></div>
        </div>
        <Explicacao>
          {porPais.length > 1 ? `${porPais[0].nome} e ${porPais[1].nome} têm ${porPais[0].valor + porPais[1].valor} das ${ativas.length} vagas deste grupo.` : `Todas as vagas deste grupo são do mesmo país: ${porPais[0]?.nome}.`} A mistura de tipos de empresa (banca de investimento, Big 4, banca comercial, corporate) serve para não dependeres de um só tipo de processo de seleção.
        </Explicacao>
      </Seccao>

      <Seccao titulo="As vagas com melhor equilíbrio" sub="Índice = probabilidade × interesse (fit/5)">
        <BarrasH dados={top.map((v) => ({ nome: `${v.empresa} · ${v.cidade}`, valor: v.indice }))} formato={(x) => fmtPct(x)} />
        <Explicacao>
          Uma vaga fácil mas pouco interessante não ganha à frente de uma vaga difícil que te diz muito. O índice multiplica as duas coisas. O baralho usa esta ordem dentro de cada zona, depois de pôr primeiro Cascais e Lisboa.
        </Explicacao>
      </Seccao>

      <Seccao titulo="Match contra probabilidade" sub="Cada ponto é uma vaga">
        <Dispersao pontos={ativas} />
        <Explicacao>
          Mais à direita significa melhor encaixe com o CV. Mais acima significa mais fácil de entrar. A escala vertical é logarítmica, porque as probabilidades vão de menos de 1% a mais de 30%. Os círculos verdes são as vagas de chance boa (8% ou mais), os losangos amarelos de chance média e os quadrados cinzentos de chance baixa. Há também uma versão em tabela.
        </Explicacao>
      </Seccao>

      {maxN >= 3 && <Seccao titulo="Quantas candidaturas fazer" sub="Probabilidade de receberes pelo menos uma oferta">
        <div className="controlo">
          <label>Candidaturas: <b>{n}</b>
            <input type="range" min="1" max={maxN} value={n} onChange={(e) => setN(+e.target.value)} />
          </label>
          <label>Semelhança entre candidaturas: <b>{Math.round(rho * 100)}%</b>
            <input type="range" min="0" max="0.9" step="0.05" value={rho} onChange={(e) => setRho(+e.target.value)} />
          </label>
        </div>
        <div className="grande-num"><b>{fmtPct(pN)}</b><small>{n === 1 ? 'só com a melhor vaga do índice' : `com as ${n} melhores vagas do índice`}</small></div>
        <Curva xmax={maxN} marca={{ n, p: pN }} series={[
          { nome: 'Independentes', pontos: curva(0), cor: 'var(--cinza)', tracejado: true },
          { nome: 'Escolhida', pontos: curva(rho), cor: 'var(--tinta)', grosso: 2.5 },
          { nome: 'Muito parecidas', pontos: curva(0.8), cor: 'var(--azul)', tracejado: true },
        ]} />
        <Explicacao>
          Cada candidatura tem pouca hipótese, mas somam-se. Se as candidaturas fossem independentes, a curva seria a mais alta (tracejada a cinzento). Como o CV é o mesmo em todas, assumimos uma correlação de 50% por omissão: a mesma fraqueza, como não ter estágio em finanças, pesa em todas ao mesmo tempo. Mexe nos controlos para ver o efeito.
        </Explicacao>
      </Seccao>}

      <Seccao titulo="A língua pesa" sub="Por língua-chave da vaga">
        <div className="rolagem"><table className="tbl">
          <thead><tr><th>Língua</th><th>Vagas</th><th>Match médio</th><th>Probabilidade média</th></tr></thead>
          <tbody>
            {porLingua.map((r) => (<tr key={r.l}><td>{nomeL[r.l] || r.l}</td><td>{r.n}</td><td>{fmtNum(r.m)}</td><td>{fmtPct(r.p)}</td></tr>))}
          </tbody>
        </table></div>
        <Explicacao>
          {linguas.length > 1 ? `Match médio das vagas deste grupo: ${fraseLinguas}. ` : ''}A língua pesa 30% do match. O nível atual de francês e de alemão é baixo, por isso as vagas que pedem essas línguas ficam com probabilidades bem menores.
        </Explicacao>
      </Seccao>

      <Seccao titulo="O modelo e os pressupostos" sub="O que está por trás de cada número">
        <h4>Peso de cada fator no match</h4>
        <ul className="pesos">
          {PESOS.map((p) => (
            <li key={p.chave}><span><b>{p.nome}</b> {Math.round(p.peso * 100)}%</span><div className="barra"><i style={{ width: `${p.peso * 100 * 2.5}%` }} /></div><small>{p.texto}</small></li>
          ))}
        </ul>
        <h4>Taxa base por dificuldade da vaga</h4>
        <div className="rolagem"><table className="tbl">
          <thead><tr><th>Dificuldade</th><th>Taxa base</th></tr></thead>
          <tbody>{TAXAS_BASE.map(([n, t]) => <tr key={n}><td>{n}</td><td>{fmtPct(t, 0)}</td></tr>)}</tbody>
        </table></div>
        <Explicacao titulo="Fórmula">
          Probabilidade = taxa base × (0,4 + 1,2 × match/100), com teto de 50% e um corte forte quando a vaga não aceita recém-licenciadas. As taxas base são um pressuposto do modelo, porque não existem estatísticas públicas fiáveis de aceitação para estes estágios. Usa os números para comparar vagas entre si e não como previsão exata.
        </Explicacao>
      </Seccao>
      </>)}
    </div>
  )
}
