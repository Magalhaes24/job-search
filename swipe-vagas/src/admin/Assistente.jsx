import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { AnimatePresence, motion } from 'framer-motion'
import Icon from '../components/Icons'
import { Explicacao, Seccao } from '../components/Pecas'
import { vagaContem } from '../lib/procura'
import { useStore } from '../store'
import { useNav } from '../nav'
import { db, USER_ID } from '../firebase'
import { definirUrlOllama, estadoOllama, urlOllama } from '../lib/ollama'
import { PAPEIS, TIPOS, escolherModelo, gerarDocumento, gerarPlano, linguaDaVaga, modelosDe, modelosEscolhidos } from '../lib/agentes'
import { foiEnviada, emCurso } from '../lib/pipeline'
import { diasAte, hojeISO } from '../lib/format'
import { diasDesde } from '../lib/pipeline'
import { recomendar } from '../lib/model'
import { temTextos } from '../lib/textos'

// Tipo de documento -> chave usada no separador Textos.
const CHAVE_TEXTO = { carta: 'carta', emailCandidatura: 'emailCandidatura', seguimento: 'emailSeguimento', agradecimento: 'emailAgradecimento', confirmarEntrevista: 'emailConfirmar', pedidoConversa: 'pedidoConversa', linkedin: 'linkedin', pedidoFeedback: 'pedidoFeedback', preparacao: 'preparacao' }
const ORDEM_AGENTES = ['analista', 'estratega', 'redator', 'revisorFactos', 'revisorEstilo', 'editor', 'humanizador']
const SUGESTOES_MODELOS = ['gemma4:31b-cloud', 'gemma4:cloud', 'gpt-oss:120b-cloud', 'gpt-oss:20b-cloud', 'nemotron-3-super:cloud', 'nemotron-3-nano:30b-cloud']
const ACAO_TEXTO = { candidatar: 'Candidatar', seguimento: 'Enviar seguimento', 'preparar-entrevista': 'Preparar entrevista', 'rever-texto': 'Rever texto', 'confirmar-vaga': 'Confirmar a vaga', 'marcar-sem-resposta': 'Marcar sem resposta' }
const ACAO_DOCS = { candidatar: ['carta', 'emailCandidatura'], seguimento: ['seguimento'], 'preparar-entrevista': ['preparacao'] }

const fmtSeg = (s) => (s == null ? '' : s < 10 ? `${s.toFixed(1)} s`.replace('.', ',') : `${Math.round(s)} s`)

function Ponto({ estado }) {
  return <i className={`as-ponto ${estado}`} aria-hidden="true" />
}

function Linha({ l }) {
  const [aberta, setAberta] = useState(false)
  const nome = l.papel === 'verificador' ? 'Verificador de regras' : PAPEIS[l.papel]?.nome
  const texto = l.estado === 'a-escrever' ? l.parcial : typeof l.saida === 'string' ? l.saida : l.saida ? JSON.stringify(l.saida, null, 2) : l.avisos?.length ? l.avisos.join('\n') : ''
  const pode = !!texto
  return (
    <li className={`as-linha ${l.estado}`}>
      <button className="as-linha-cab" onClick={() => pode && setAberta(!aberta)} aria-expanded={pode ? aberta : undefined} disabled={!pode}>
        <Ponto estado={l.estado} />
        <span className="as-linha-nome"><b>{nome}{l.rotulo ? ` · ${l.rotulo}` : ''}</b><small>{l.erro ? l.erro : l.papel === 'verificador' ? (l.avisos?.length ? `${l.avisos.length} avisos, a devolver ao editor` : 'Sem avisos') : l.estado === 'a-correr' ? 'a começar…' : l.estado === 'a-escrever' ? 'a escrever…' : `${l.modelo}${l.falhas?.length ? ` · reserva (${l.falhas.length} ${l.falhas.length === 1 ? 'modelo falhou' : 'modelos falharam'})` : ''}`}</small></span>
        <span className="as-seg">{fmtSeg(l.segundos)}</span>
        {pode && <Icon nome="chevron" tam={16} />}
      </button>
      {aberta && pode && <pre className="as-saida">{texto}</pre>}
    </li>
  )
}

export default function Assistente() {
  const { s, vagas, vagasPorId, guardarTextos, toast } = useStore()
  const { foco, irPara } = useNav()
  const [ollama, setOllama] = useState({ a: true })
  const [perfil, setPerfil] = useState(undefined)
  const [vagaId, setVagaId] = useState(foco?.id ?? null)
  const [q, setQ] = useState('')
  const [tipos, setTipos] = useState(['carta', 'emailCandidatura'])
  const [lingua, setLingua] = useState('auto')
  const [extras, setExtras] = useState({ motivo: '', contacto: '', tema: '' })
  const [docs, setDocs] = useState({})
  const [aCorrer, setACorrer] = useState(false)
  const [plano, setPlano] = useState(null)
  const [planoLinhas, setPlanoLinhas] = useState([])
  const [aPlano, setAPlano] = useState(false)
  const [erro, setErro] = useState('')
  const [urlTmp, setUrlTmp] = useState(urlOllama())
  const [, forcar] = useState(0)
  const ctl = useRef(null)
  const parciais = useRef({})

  const testar = useCallback(async () => { setOllama({ a: true }); setOllama(await estadoOllama()) }, [])
  useEffect(() => { testar() }, [testar])
  useEffect(() => { if (foco?.id) setVagaId(foco.id) }, [foco])

  useEffect(() => {
    let vivo = true
    getDoc(doc(db, 'users', USER_ID, 'config', 'perfil')).then((d) => vivo && setPerfil(d.exists() ? d.data() : null)).catch(() => vivo && setPerfil(null))
    return () => { vivo = false }
  }, [])

  const vaga = vagaId ? vagasPorId[vagaId] : null
  const cand = vaga ? s.candidaturas[vaga.id] : null

  // Vagas sugeridas: as de que ela gostou e ainda não enviou, por ordem de recomendação; depois a pesquisa livre.
  const sugeridas = useMemo(() => {
    if (q.trim().length >= 2) return vagas.filter((v) => vagaContem(v, q)).slice(0, 8)
    const likes = Object.values(s.decisoes).filter((d) => d.estado === 'like').map((d) => vagasPorId[d.id]).filter(Boolean)
    return recomendar(likes).filter((r) => r.ativa && !foiEnviada(s.candidaturas[r.v.id])).slice(0, 8).map((r) => r.v)
  }, [q, vagas, s.decisoes, s.candidaturas, vagasPorId])

  const alternarTipo = (k) => setTipos((t) => (t.includes(k) ? t.filter((x) => x !== k) : [...t, k]))

  /* ---------- eventos dos agentes ---------- */
  const aoEvento = useCallback((tipo) => (e) => {
    if (e.estado === 'a-escrever') {
      // Evita redesenhar a cada palavra: guarda e atualiza no máximo a cada 200 ms.
      parciais.current[`${tipo}:${e.agente}`] = e.parcial
      if (!parciais.current._t) {
        parciais.current._t = setTimeout(() => { parciais.current._t = null; forcar((n) => n + 1) }, 200)
      }
      setDocs((d) => {
        const linhas = [...(d[tipo]?.linhas || [])]
        const i = linhas.map((l) => l.papel).lastIndexOf(e.agente)
        if (i >= 0) linhas[i] = { ...linhas[i], estado: 'a-escrever', parcial: parciais.current[`${tipo}:${e.agente}`] }
        return { ...d, [tipo]: { ...d[tipo], linhas } }
      })
      return
    }
    setDocs((d) => {
      const linhas = [...(d[tipo]?.linhas || [])]
      if (e.estado === 'a-correr' || e.agente === 'verificador') {
        linhas.push({ papel: e.agente, rotulo: e.rotulo, estado: e.estado, avisos: e.avisos })
        if (e.agente === 'verificador') linhas[linhas.length - 1] = { papel: 'verificador', estado: e.estado === 'avisos' ? 'aviso' : 'feito', avisos: e.avisos, rotulo: e.volta ? `volta ${e.volta + 1}` : undefined }
      } else {
        const i = linhas.map((l) => l.papel).lastIndexOf(e.agente)
        if (i >= 0) linhas[i] = { ...linhas[i], estado: e.estado, modelo: e.modelo, saida: e.saida, segundos: e.segundos, erro: e.erro, falhas: e.falhas, parcial: undefined }
      }
      return { ...d, [tipo]: { ...d[tipo], linhas } }
    })
  }, [])

  /* ---------- gerar candidatura ---------- */
  const gerar = async () => {
    if (!vaga || !tipos.length || aCorrer) return
    setErro('')
    setACorrer(true)
    ctl.current = new AbortController()
    const ordem = Object.keys(TIPOS).filter((k) => tipos.includes(k))
    setDocs(Object.fromEntries(ordem.map((k) => [k, { linhas: [], resultado: null }])))
    const ex = { motivo: extras.motivo.trim() || undefined, contacto: extras.contacto.trim() || cand?.contacto || undefined, tema: extras.tema.trim() || undefined, dataEnvio: cand?.dataEnvio, dataEntrevista: cand?.dataEntrevista }
    let briefing
    try {
      for (const tipo of ordem) {
        try {
          const r = await gerarDocumento({ vaga, tipo, perfil, lingua: lingua === 'auto' ? linguaDaVaga(vaga) : lingua, extras: ex, briefing, signal: ctl.current.signal, onEvento: aoEvento(tipo) })
          if (r.briefing) briefing = r.briefing
          setDocs((d) => ({ ...d, [tipo]: { ...d[tipo], resultado: r, texto: r.texto } }))
        } catch (e) {
          if (e?.name === 'AbortError') throw e
          setDocs((d) => ({ ...d, [tipo]: { ...d[tipo], falha: e.message } }))
        }
      }
    } catch (e) {
      if (e?.name !== 'AbortError') setErro(e.message)
    } finally { setACorrer(false) }
  }
  const parar = () => { ctl.current?.abort(); setACorrer(false); setAPlano(false) }

  const guardar = (tipo) => {
    guardarTextos(vaga.id, { [CHAVE_TEXTO[tipo]]: docs[tipo].texto })
    setDocs((d) => ({ ...d, [tipo]: { ...d[tipo], guardado: true } }))
    toast(`${TIPOS[tipo].nome} guardada em Textos.`)
  }
  const copiar = async (t) => { try { await navigator.clipboard.writeText(t); toast('Copiado.') } catch { toast('Não consegui copiar. Seleciona o texto e copia à mão.') } }

  /* ---------- plano do dia ---------- */
  const construirDados = () => {
    const itens = []
    const vistos = new Set()
    const add = (v, extra) => { if (!v || vistos.has(v.id)) return; vistos.add(v.id); itens.push({ vagaId: v.id, empresa: v.empresa, funcao: v.role, cidade: v.cidade, ...extra }) }
    const likes = Object.values(s.decisoes).filter((d) => d.estado === 'like').map((d) => vagasPorId[d.id]).filter(Boolean)
    Object.values(s.candidaturas).forEach((c) => {
      const v = vagasPorId[c.id]
      if (!v) return
      const env = foiEnviada(c)
      const dEnv = env ? diasDesde(c.dataEnvio) : null
      add(v, {
        estado: c.estado, enviadaHaDias: dEnv,
        seguimentoEmAtrasoDias: env && !c.seguimentoEnviado && c.seguimento && diasDesde(c.seguimento) > 0 ? diasDesde(c.seguimento) : null,
        seguimentoPrevistoEmDias: env && !c.seguimentoEnviado && c.seguimento && diasDesde(c.seguimento) <= 0 ? -diasDesde(c.seguimento) : null,
        entrevistaEmDias: c.dataEntrevista ? -diasDesde(c.dataEntrevista) : null,
        temTextos: temTextos(s.textos[v.id]),
      })
    })
    recomendar(likes).filter((r) => r.ativa).forEach((r) => {
      const v = r.v
      if (foiEnviada(s.candidaturas[v.id])) return
      const d = diasAte(v.deadline)
      add(v, { estado: s.candidaturas[v.id]?.estado || 'por-enviar', prazoEmDias: d != null && d >= 0 ? d : null, probabilidadePct: Math.round((v.pEfetiva ?? v.prob ?? 0) * 1000) / 10, interesse: v.fit, temTextos: temTextos(s.textos[v.id]), qualidadeInfo: v.qualidade })
    })
    const cands = Object.values(s.candidaturas)
    return {
      hoje: hojeISO(),
      itens: itens.slice(0, 45),
      totais: { gostou: likes.length, porCandidatar: likes.filter((v) => !foiEnviada(s.candidaturas[v.id])).length, enviadas: cands.filter(foiEnviada).length, emCurso: cands.filter(emCurso).length },
    }
  }
  const fazerPlano = async () => {
    setErro(''); setAPlano(true); setPlano(null); setPlanoLinhas([])
    ctl.current = new AbortController()
    const dados = construirDados()
    if (!dados.itens.length) { setErro('Ainda não há vagas em acompanhamento para planear.'); setAPlano(false); return }
    try {
      const p = await gerarPlano({
        dados, signal: ctl.current.signal,
        onEvento: (e) => { if (e.estado === 'a-escrever') return; setPlanoLinhas((ls) => { const x = [...ls]; if (e.estado === 'a-correr') x.push({ papel: e.agente, estado: 'a-correr' }); else { const i = x.map((l) => l.papel).lastIndexOf(e.agente); if (i >= 0) x[i] = { ...x[i], estado: e.estado, modelo: e.modelo, saida: e.saida, segundos: e.segundos, erro: e.erro } } return x }) },
      })
      setPlano(p)
    } catch (e) { if (e?.name !== 'AbortError') setErro(e.message) } finally { setAPlano(false) }
  }
  const executar = (p) => {
    const v = vagasPorId[p.vagaId]
    if (!v) return
    if (ACAO_DOCS[p.acao]) {
      setVagaId(v.id); setTipos(ACAO_DOCS[p.acao]); setDocs({})
      document.getElementById('as-gerar')?.scrollIntoView({ behavior: 'smooth' })
    } else if (p.acao === 'rever-texto') irPara('textos', v.id)
    else irPara('candidaturas')
  }

  const importarPerfil = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try {
      const p = JSON.parse(await f.text())
      delete p._ajuda
      await setDoc(doc(db, 'users', USER_ID, 'config', 'perfil'), p)
      setPerfil(p); toast('Perfil guardado.')
    } catch { toast('Esse ficheiro não é um perfil válido (JSON).') }
  }

  const ligacaoOk = ollama.ok
  const escolhidos = modelosEscolhidos()

  return (
    <div className="pagina as-pagina">
      <header className="topo-vista">
        <div><h1>Assistente</h1><p className="sub">Uma equipa de modelos do Ollama prepara os textos e o plano do dia. Tu decides o que segue.</p></div>
        <span className={`as-estado ${ollama.a ? 'a-ligar' : ligacaoOk ? 'ok' : 'mau'}`}>{ollama.a ? 'A ligar…' : ligacaoOk ? `Ollama ${ollama.versao}` : 'Ollama sem resposta'}</span>
      </header>

      {!ollama.a && !ligacaoOk && (
        <div className="aviso as-aviso">
          <b>Não consigo falar com o Ollama em {urlOllama()}.</b> Abre a aplicação Ollama neste computador e confirma que fizeste <code>ollama signin</code>. Se estás no site publicado, o Ollama tem de aceitar o endereço dele: define a variável <code>OLLAMA_ORIGINS</code> com o endereço do site e reinicia o Ollama. A forma mais simples é correr o site localmente com <code>npm run dev</code>.
          <div className="def-acoes"><button className="btn pequeno" onClick={testar}>Tentar de novo</button></div>
        </div>
      )}
      {perfil === null && (
        <div className="aviso as-aviso">
          <b>Falta o perfil da candidata.</b> O Assistente só usa factos do perfil. Importa o ficheiro <code>gerar-candidaturas/dados/perfil.json</code>; fica guardado na área privada da conta, nunca no código do site.
          <div className="def-acoes"><label className="btn pequeno">Importar perfil<input type="file" accept=".json" hidden onChange={importarPerfil} /></label></div>
        </div>
      )}

      <Seccao titulo="A equipa" sub="Cada agente é um modelo diferente. Quem escreve não é quem revê.">
        <ol className="as-equipa">
          {ORDEM_AGENTES.map((p, i) => (
            <li key={p}><span className="as-n">{i + 1}</span><span><b>{PAPEIS[p].nome}</b><small>{PAPEIS[p].descricao}</small><em>{modelosDe(p)[0]}</em></span></li>
          ))}
          <li className="as-regra"><span className="as-n">★</span><span><b>Verificador de regras</b><small>Código, sem IA: travessões, AO90, brasileirismos, palavras de texto gerado. Devolve ao editor se falhar.</small></span></li>
        </ol>
        <details className="colapsavel">
          <summary>Modelos e ligação</summary>
          <div className="as-config">
            {ORDEM_AGENTES.concat(['gestor', 'auditor']).map((p) => (
              <label key={p}>{PAPEIS[p].nome}
                <input list="as-modelos" value={escolhidos[p] || ''} placeholder={PAPEIS[p].padrao[0]} onChange={(e) => { escolherModelo(p, e.target.value.trim()); forcar((n) => n + 1) }} />
              </label>
            ))}
            <datalist id="as-modelos">{SUGESTOES_MODELOS.map((m) => <option key={m} value={m} />)}</datalist>
            <label className="larga">Endereço do Ollama
              <span className="as-url"><input value={urlTmp} onChange={(e) => setUrlTmp(e.target.value)} /><button className="btn pequeno" onClick={() => { definirUrlOllama(urlTmp); testar() }}>Guardar</button></span>
            </label>
          </div>
          <p className="nota-peq">Estes modelos correm na nuvem do Ollama e estão incluídos no plano gratuito, testados com a tua conta. Se um falhar, o seguinte da lista toma o lugar.</p>
        </details>
      </Seccao>

      <Seccao titulo="Plano do dia" sub="O gestor ordena o trabalho e o auditor confere-o contra os teus dados reais.">
        <div className="def-acoes">
          <button className="btn primario" onClick={fazerPlano} disabled={aPlano || !ligacaoOk}>{aPlano ? 'A planear…' : 'Gerar plano de hoje'}</button>
          {aPlano && <button className="btn leve" onClick={parar}>Parar</button>}
        </div>
        {planoLinhas.length > 0 && <ul className="as-linhas">{planoLinhas.map((l, i) => <Linha key={i} l={l} />)}</ul>}
        {plano && (
          <div className="as-plano">
            <p className="as-resumo">{plano.resumo}</p>
            <ol className="as-prioridades">
              {plano.prioridades.map((p, i) => {
                const v = vagasPorId[p.vagaId]
                return (
                  <motion.li key={`${p.vagaId}-${i}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                    <span className="as-n">{i + 1}</span>
                    <span className="as-prio-txt"><b>{v?.empresa}</b><small>{v?.role}</small><span>{p.porque}</span></span>
                    <span className="as-prio-acao"><em>{p.minutos ? `${p.minutos} min` : ''}</em><button className="btn pequeno" onClick={() => executar(p)}>{ACAO_TEXTO[p.acao]}</button></span>
                  </motion.li>
                )
              })}
            </ol>
            {plano.alertas?.length > 0 && <ul className="as-alertas">{plano.alertas.map((a, i) => <li key={i}>{a}</li>)}</ul>}
            {plano.correcoes?.length > 0 && <p className="nota-peq">O auditor corrigiu {plano.correcoes.length} {plano.correcoes.length === 1 ? 'ponto' : 'pontos'} do rascunho do gestor.</p>}
          </div>
        )}
      </Seccao>

      <Seccao titulo="Gerar candidatura" sub="Escolhe a vaga e os documentos. A equipa corre em sequência e tu escolhes o que entra em Textos.">
        <div id="as-gerar" className="as-form">
          {vaga ? (
            <div className="as-vaga">
              <span><b>{vaga.empresa}</b><small>{vaga.role} · {[vaga.cidade, vaga.pais].filter(Boolean).join(', ')}</small></span>
              <button className="btn leve pequeno" onClick={() => setVagaId(null)}>Mudar</button>
            </div>
          ) : (
            <>
              <input className="pesquisa larga" placeholder="Pesquisar vaga (por omissão, as que ela gostou e ainda não enviou)" value={q} onChange={(e) => setQ(e.target.value)} />
              <ul className="as-sugeridas">
                {sugeridas.map((v) => <li key={v.id}><button onClick={() => { setVagaId(v.id); setQ(''); setDocs({}) }}><b>{v.empresa}</b><span>{v.role}</span><Icon nome="chevron" tam={16} /></button></li>)}
                {!sugeridas.length && <li className="nota-peq">Nenhuma vaga encontrada.</li>}
              </ul>
            </>
          )}

          <fieldset className="as-tipos">
            <legend>Documentos</legend>
            {Object.entries(TIPOS).map(([k, t]) => (
              <button key={k} type="button" className={`as-chip ${tipos.includes(k) ? 'on' : ''}`} aria-pressed={tipos.includes(k)} onClick={() => alternarTipo(k)}>{t.nome}</button>
            ))}
          </fieldset>

          <div className="as-extras">
            <label>Língua
              <select value={lingua} onChange={(e) => setLingua(e.target.value)}>
                <option value="auto">Automática{vaga ? ` (${linguaDaVaga(vaga) === 'pt' ? 'português' : 'inglês'})` : ''}</option>
                <option value="pt">Português</option><option value="en">Inglês</option>
              </select>
            </label>
            <label>Contacto na empresa (opcional)<input value={extras.contacto} onChange={(e) => setExtras({ ...extras, contacto: e.target.value })} placeholder={cand?.contacto || 'Nome da pessoa'} /></label>
            <label className="larga">O que atrai na empresa, em factos reais (opcional)<textarea rows={2} value={extras.motivo} onChange={(e) => setExtras({ ...extras, motivo: e.target.value })} placeholder="Só o que é verdade e já confirmaste. Sem isto, o texto usa apenas o que o anúncio diz." /></label>
            {tipos.includes('agradecimento') && <label className="larga">Tema concreto da entrevista<input value={extras.tema} onChange={(e) => setExtras({ ...extras, tema: e.target.value })} /></label>}
          </div>

          <div className="def-acoes">
            <button className="btn primario" onClick={gerar} disabled={!vaga || !tipos.length || aCorrer || !ligacaoOk || !perfil}>{aCorrer ? 'A equipa está a trabalhar…' : `Gerar ${tipos.length} ${tipos.length === 1 ? 'documento' : 'documentos'}`}</button>
            {aCorrer && <button className="btn leve" onClick={parar}>Parar</button>}
          </div>
          {erro && <p className="aviso" role="alert">{erro}</p>}
        </div>

        <AnimatePresence initial={false}>
          {Object.keys(TIPOS).filter((k) => docs[k]).map((tipo) => {
            const d = docs[tipo]
            const r = d.resultado
            return (
              <motion.article key={tipo} className="as-doc" layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                <header>
                  <h3>{TIPOS[tipo].nome}</h3>
                  {r && <span className={`tag ${r.avisos.length ? '' : 'cinza'}`} style={{ '--c': r.avisos.length ? 'var(--ambar)' : 'var(--verde)' }}><b />{r.avisos.length ? `${r.avisos.length} avisos` : 'Regras cumpridas'}</span>}
                  {r?.notaEstilo != null && <span className="as-nota">Estilo {r.notaEstilo}/10</span>}
                </header>
                <ul className="as-linhas">{d.linhas.map((l, i) => <Linha key={i} l={{ ...l, parcial: l.estado === 'a-escrever' ? parciais.current[`${tipo}:${l.papel}`] : l.parcial }} />)}</ul>
                {d.falha && <p className="aviso" role="alert">{d.falha}</p>}
                {r && (
                  <div className="as-final">
                    {r.mensagemFactos && <p className="aviso">{r.mensagemFactos}</p>}
                    {!r.mensagemFactos && r.problemasFactos.length > 0 && <p className="aviso">O revisor de factos apontou {r.problemasFactos.length} {r.problemasFactos.length === 1 ? 'ponto' : 'pontos'}; o editor corrigiu-os. Confirma na mesma antes de enviar.</p>}
                    {r.avisos.length > 0 && <ul className="as-avisos">{r.avisos.map((a, i) => <li key={i}>{a}</li>)}</ul>}
                    <textarea className="nota-campo texto-longo" rows={Math.min(tipo === 'preparacao' ? 48 : 22, Math.max(8, d.texto.split('\n').length + 2))} value={d.texto} onChange={(e) => setDocs((x) => ({ ...x, [tipo]: { ...x[tipo], texto: e.target.value, guardado: false } }))} aria-label={`Texto final: ${TIPOS[tipo].nome}`} />
                    <div className="def-acoes">
                      <button className="btn primario" onClick={() => guardar(tipo)}>{d.guardado ? 'Guardado em Textos' : 'Guardar em Textos'}</button>
                      <button className="btn" onClick={() => copiar(d.texto)}>Copiar</button>
                      <span className="nota-peq">{d.texto.length} caracteres</span>
                    </div>
                  </div>
                )}
              </motion.article>
            )
          })}
        </AnimatePresence>
        <Explicacao titulo="Antes de enviar">O texto é um rascunho. Lê-o sempre, confirma cada facto e o nome da empresa, e ajusta o que soar a ti. Os modelos só recebem os factos do perfil (sem telefone nem email); a assinatura é juntada pelo site.</Explicacao>
      </Seccao>
    </div>
  )
}
