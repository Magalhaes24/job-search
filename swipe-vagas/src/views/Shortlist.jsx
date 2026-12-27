import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import Detalhe from '../components/Detalhe'
import Icon from '../components/Icons'
import { BotaoPrioridade } from '../components/FolhaVaga'
import { useMudarCandidaturas } from '../components/ProximosPassos'
import { ChanceTag, Monograma, Pesquisa, Segmentos, Vazio } from '../components/Pecas'
import { useStore } from '../store'
import { pAlgumaOferta, recomendar } from '../lib/model'
import { diasPassados, fmtPct, prazoLegivel, prazoPassou } from '../lib/format'
import { ETAPA, FINAIS_NEG, foiEnviada } from '../lib/pipeline'
import { vagaContem } from '../lib/procura'

/** «Abriste a página e não disseste se enviaste»: uma pergunta de cada vez, a mais recente primeiro. */
function PorConfirmar({ v, abriuEm }) {
  const { atualizarCandidatura } = useStore()
  const mudar = useMudarCandidaturas()
  const d = diasPassados(abriuEm)
  return (
    <div className="por-confirmar" role="group" aria-label="Candidatura por confirmar">
      <p><b>Enviaste a candidatura à {v.empresa}?</b> <span>Abriste a página {d <= 0 ? 'hoje' : d === 1 ? 'ontem' : `há ${d} dias`}.</span></p>
      <div>
        <button className="btn pequeno primario" onClick={() => atualizarCandidatura(v.id, { estado: 'enviada' })}>Sim, enviei</button>
        <button className="btn pequeno" onClick={() => mudar([v.id], { abriuEm: 0 })}>Ainda não</button>
      </div>
    </div>
  )
}

/** Situação de uma vaga por enviar: o prazo, se o houver; senão, há quanto tempo está à espera. */
function espera(v, dias) {
  if (dias != null) return dias <= 21 ? <em className="breve">{prazoLegivel(v.deadline)}</em> : prazoLegivel(v.deadline)
  const d = diasPassados(v.gostouEm)
  return d < 3 ? 'Sem prazo indicado' : <>Sem prazo, {d >= 14 ? <em className="breve">à espera há {d} dias</em> : `à espera há ${d} dias`}</>
}

export default function Shortlist({ embutido = false, irPara }) {
  const { s, vagasPorId, decidir } = useStore()
  const [aberta, setAberta0] = useState(null)
  const setAberta = (id) => {
    setAberta0(id)
    const suave = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (id) setTimeout(() => document.getElementById(`v-${id}`)?.scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'start' }), 60)
  }
  const [vista, setVista] = useState('por')
  const [texto, setTexto] = useState('')

  const likes = useMemo(
    () => Object.values(s.decisoes).filter((d) => d.estado === 'like' && vagasPorId[d.id]).map((d) => ({ ...vagasPorId[d.id], star: d.star, gostouEm: d.ts })),
    [s.decisoes, vagasPorId],
  )
  const rec = useMemo(() => recomendar(likes), [likes])
  const estadoDe = (r) => (foiEnviada(s.candidaturas[r.v.id]) ? 'env' : r.ativa ? 'por' : 'fechadas')
  const grupos = { por: [], env: [], fechadas: [], todas: rec }
  rec.forEach((r) => grupos[estadoDe(r)].push(r))
  const enviada = (id) => foiEnviada(s.candidaturas[id])
  const prob = (rs) => pAlgumaOferta(rs.map((r) => r.v.pEfetiva ?? r.v.prob))
  // As que já responderam «não» deixam de contar para a hipótese de receber uma oferta.
  const emJogo = grupos.env.filter((r) => !FINAIS_NEG.includes(s.candidaturas[r.v.id].estado))
  const pJa = prob(emJogo)
  const pTodas = prob([...emJogo, ...grupos.por])
  const porConfirmar = grupos.por.filter((r) => s.candidaturas[r.v.id]?.abriuEm > 0).sort((a, b) => s.candidaturas[b.v.id].abriuEm - s.candidaturas[a.v.id].abriuEm)[0]
  // Não sugere a mesma vaga sobre a qual está a perguntar.
  const topo = grupos.por.find((r) => r !== porConfirmar)
  const lista = grupos[vista].filter((r) => vagaContem(r.v, texto))
  const verTopo = () => { setVista('por'); setTexto(''); setAberta(topo.v.id) }

  if (!likes.length) {
    return (
      <div className={embutido ? '' : 'pagina'}>
        {!embutido && <header className="topo-vista"><div><h1>Gostei</h1></div></header>}
        <Vazio icone="heart" titulo="Ainda não gostaste de nenhuma vaga" texto="Arrasta para a direita as vagas que queres considerar. Ficam aqui, com tudo o que precisas para te candidatares.">
          {irPara && <button className="btn primario" onClick={() => irPara('descobrir')}>Ir ao baralho</button>}
        </Vazio>
      </div>
    )
  }

  return (
    <div className={embutido ? 'shortlist embutido' : 'pagina shortlist'}>
      {!embutido && (
        <header className="topo-vista">
          <div><h1>Gostei</h1><p className="sub">{likes.length} {likes.length === 1 ? 'vaga' : 'vagas'} na tua lista, por ordem do que vale a pena enviar primeiro.</p></div>
        </header>
      )}

      {porConfirmar && <PorConfirmar key={porConfirmar.v.id} v={porConfirmar.v} abriuEm={s.candidaturas[porConfirmar.v.id].abriuEm} />}

      {topo && (
        <motion.div className="sugestao" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          <p className="etq">Sugestão</p>
          <h3>Candidata-te primeiro à {topo.v.empresa}</h3>
          <p className="sug-role">{topo.v.role} · {topo.v.cidade}</p>
          <p className="sug-razao">
            {topo.razoes.length
              ? `Porque ${topo.razoes.slice(0, 2).join(' e ')}.`
              : 'Combina melhor probabilidade e interesse entre as que ainda não enviaste.'}
          </p>
          <div className="sug-acoes">
            <button className="btn primario" onClick={verTopo}>Ver e candidatar-me</button>
            <ChanceTag chance={topo.v.chance} prob={topo.v.pEfetiva ?? topo.v.prob} />
          </div>
        </motion.div>
      )}

      {grupos.por.length > 0 && (
        <p className="hipotese">
          Se enviares {grupos.por.length === 1 ? 'a que falta' : `as ${grupos.por.length} que faltam`}, a hipótese de pelo menos uma oferta {emJogo.length ? <>passa de {fmtPct(pJa)} para <b>{fmtPct(pTodas)}</b></> : <>é de <b>{fmtPct(pTodas)}</b></>}.
        </p>
      )}

      <div className="barra-ferr">
        <Segmentos className="dois-a-dois" rotulo="Que vagas mostrar" valor={vista} onChange={setVista} opcoes={[['por', 'Por candidatar', grupos.por.length], ['env', 'Enviadas', grupos.env.length], ['fechadas', 'Fechadas', grupos.fechadas.length], ['todas', 'Todas', rec.length]]} />
        {likes.length > 6 && <Pesquisa valor={texto} onChange={setTexto} rotulo="Pesquisar na tua lista" />}
      </div>

      {!lista.length && (
        <Vazio
          icone={texto ? 'search' : 'heart'}
          titulo={texto ? `Nada com «${texto.trim()}»` : { por: 'Não tens candidaturas por enviar', env: 'Ainda não enviaste nenhuma', fechadas: 'Nenhuma vaga fechada' }[vista]}
          texto={texto ? 'Experimenta outra palavra ou outro separador.' : { por: 'Quando gostares de uma vaga aberta, aparece aqui.', env: 'Abre uma vaga, candidata-te no site da empresa e carrega em «Já enviei».', fechadas: 'As vagas de que gostaste continuam todas abertas.' }[vista]}
        >
          {texto && <button className="btn" onClick={() => setTexto('')}>Limpar pesquisa</button>}
        </Vazio>
      )}

      <ul className="lista-vagas">
        {lista.map(({ v, ativa, dias }) => (
          <li key={v.id} id={`v-${v.id}`} className={aberta === v.id ? 'aberta' : ''}>
            <button className="lv-cab" onClick={() => setAberta(aberta === v.id ? null : v.id)} aria-expanded={aberta === v.id}>
              <Monograma empresa={v.empresa} tam={40} />
              <span className="lv-txt">
                <b>{v.empresa}{v.star && <Icon nome="star" tam={14} preencher cor="var(--ambar)" />}</b>
                <span>{v.role}</span>
                <small>{v.cidade} · {enviada(v.id) ? ETAPA[s.candidaturas[v.id].estado]?.nome : !ativa ? (prazoPassou(v) ? prazoLegivel(v.deadline) : 'Fechada') : espera(v, dias)}</small>
              </span>
              <span className="lv-p">{fmtPct(v.pEfetiva ?? v.prob)}</span>
              <Icon nome="chevron" tam={18} />
            </button>
            <AnimatePresence initial={false}>
              {aberta === v.id && (
                <motion.div className="lv-corpo" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }}>
                  <Detalhe v={v} />
                  <div className="lv-acoes">
                    <BotaoPrioridade v={v} />
                    <button className="btn leve" onClick={() => decidir(v.id, 'pass', { avisar: true })}>Afinal, passo</button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </li>
        ))}
      </ul>
    </div>
  )
}
