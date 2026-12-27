import { useEffect, useMemo, useRef, useState } from 'react'
import { MotionConfig, motion } from 'framer-motion'
import { Contador, Explicacao, Seccao } from '../components/Pecas'
import Icon from '../components/Icons'
import { useStore } from '../store'
import { sairAdmin, ADMIN_PRECISA_LOGIN, USER_ID } from '../firebase'
import { COLUNAS, exportarExcel, lerExcel, modeloExcel, planearImportacao } from '../lib/excel'
import { ETAPA } from '../lib/pipeline'
import { hojeISO } from '../lib/format'
import { ligacaoDe } from '../lib/ligacao'
import { dataCurta, horaCurta } from '../lib/format'
import { lerFalhas } from '../falhas'
import { BotaoEstado, useDesfazer } from './pecas'

const ROTULO = { nova: 'Nova', atualiza: 'Atualiza', igual: 'Igual', ignorada: 'Ignorada', fase: 'Fase' }
const CHAVES_AVISO = [['pais', 'país'], ['link', 'link'], ['deadline', 'prazo']]

/** O que rebentou no site, em qualquer dispositivo. Sem isto, só se sabia se a Chancha se queixasse. */
function Falhas() {
  const [lista, setLista] = useState(null)
  useEffect(() => { let vivo = true; lerFalhas().then((l) => vivo && setLista(l), () => vivo && setLista('erro')); return () => { vivo = false } }, [])
  return (
    <Seccao titulo="Falhas do site" sub="Erros registados nos dispositivos de quem usa o site">
      {lista === null ? <p className="nota-peq">A ler…</p>
        : lista === 'erro' ? <p className="nota-peq">Não consegui ler o registo. Confirma a ligação e volta a abrir este ecrã.</p>
          : !lista.length ? <p className="nota-peq">Nenhuma falha registada.</p>
            : (
              <ul className="def ad-falhas">
                {lista.map((f) => (
                  <li key={f.ts}>
                    <details><summary><b>{f.mensagem}</b><span>{dataCurta(f.ts)}, {horaCurta(f.ts)} · {f.ecra || 'ecrã desconhecido'}</span></summary><pre>{`${f.pilha || ''}\n\n${f.browser || ''}\n${f.versao || ''}`.trim()}</pre></details>
                  </li>
                ))}
              </ul>
            )}
    </Seccao>
  )
}

/** Botão que pede confirmação no próprio lugar, sem diálogos do browser. */
function Confirmar({ texto, aviso, onConfirmar, className = 'btn leve' }) {
  const [a, setA] = useState(false)
  useEffect(() => { if (!a) return; const t = setTimeout(() => setA(false), 5000); return () => clearTimeout(t) }, [a])
  return a ? (
    <span className="ad-confirma"><span>{aviso}</span><button className="btn pequeno primario" onClick={() => { setA(false); onConfirmar() }}>Sim, repor</button><button className="btn pequeno leve" onClick={() => setA(false)}>Não</button></span>
  ) : <button className={className} onClick={() => setA(true)}>{texto}</button>
}

export default function Dados() {
  const { s, vagas, vagasTodas, vagasPorId, estado, auth, guardarVagas, removerVaga, atualizarCandidatura, reporCandidatura, retirarEvento, semearVagas } = useStore()
  const { avisar, barra } = useDesfazer()
  const [lido, setLido] = useState(null)
  const [aLer, setALer] = useState(false)
  const [aAplicar, setAAplicar] = useState(false)
  const [arrasta, setArrasta] = useState(false)
  const [ver, setVer] = useState('mudam')
  const [tudo, setTudo] = useState(false)
  const input = useRef(null)

  // Compara com todas, incluindo as escondidas: senão uma vaga escondida entrava outra vez como nova.
  const plano = useMemo(() => (lido ? planearImportacao(lido.vagas, vagasTodas) : []), [lido, vagasTodas])
  const n = (t) => plano.filter((p) => p.tipo === t).length
  const candidaturasMudam = useMemo(
    () => (lido?.candidaturas || []).filter((p) => {
      const c = s.candidaturas[p.id]
      return vagasPorId[p.id] && (!c || Object.entries(p).some(([k, v]) => k !== 'id' && String(c[k] ?? '') !== String(v)))
    }),
    [lido, s.candidaturas, vagasPorId],
  )
  const candDesconhecidas = (lido?.candidaturas || []).filter((p) => !vagasPorId[p.id])

  // Uma lista só, com aviso por linha.
  const linhas = useMemo(() => {
    const l = plano.filter((p) => p.tipo !== 'igual').map((p, i) => {
      const avisos = []
      if (p.tipo === 'ignorada') avisos.push(`Linha ${p.linha}: ${p.motivo}`)
      if (p.tipo === 'nova') CHAVES_AVISO.forEach(([k, nome]) => { if (!p.dados[k]) avisos.push(`Sem ${nome}`) })
      return {
        k: `v${i}`, tipo: p.tipo, empresa: p.dados.empresa || '—', role: p.dados.role || '—',
        diffs: p.tipo === 'atualiza' ? Object.keys(p.dados).filter((k) => k !== 'id' && String(p.dados[k]) !== String(p.existente[k] ?? '')).map((k) => ({ nome: COLUNAS.find(([c]) => c === k)?.[1] || k, de: String(p.existente[k] ?? ''), para: String(p.dados[k]) })) : null,
        info: p.tipo === 'atualiza' ? '' : p.tipo === 'nova' ? `Linha ${p.linha}` : '', avisos,
      }
    })
    candidaturasMudam.forEach((p) => {
      const nome = ETAPA[p.estado]?.nome
      l.push({ k: `c${p.id}`, tipo: 'fase', empresa: vagasPorId[p.id]?.empresa, role: nome || p.estado || '—', info: s.candidaturas[p.id] ? 'Atualiza a candidatura' : 'Nova candidatura', avisos: nome ? [] : ['Fase não reconhecida'] })
    })
    candDesconhecidas.forEach((p) => l.push({ k: `x${p.id}`, tipo: 'ignorada', empresa: `ID ${p.id}`, role: 'Candidatura', info: '', avisos: ['Não existe nenhuma vaga com este ID'] }))
    return l
  }, [plano, candidaturasMudam, candDesconhecidas, vagasPorId, s.candidaturas])
  const comAviso = linhas.filter((l) => l.avisos.length).length
  const mostrar = linhas.filter((l) => (ver === 'mudam' ? true : ver === 'avisos' ? l.avisos.length : l.tipo === ver))
  const cortadas = tudo ? mostrar : mostrar.slice(0, 30)
  const aAplicarN = n('nova') + n('atualiza') + candidaturasMudam.length

  const ler = async (f) => {
    if (!f) return
    setALer(true)
    setVer('mudam'); setTudo(false)
    try { setLido({ ...(await lerExcel(f)), nome: f.name }) }
    catch { avisar('Não consegui ler esse ficheiro. Usa um .xlsx ou .csv.') }
    setALer(false)
  }
  const escolher = (e) => { const f = e.target.files?.[0]; e.target.value = ''; ler(f) }

  const exportarJson = () => {
    const blob = new Blob([JSON.stringify({ decisoes: s.decisoes, candidaturas: s.candidaturas, eventos: s.eventos, textos: s.textos }, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `copia-${USER_ID}-${hojeISO()}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  const aplicar = async () => {
    setAAplicar('a-guardar')
    const lista = plano.filter((p) => p.tipo === 'nova' || p.tipo === 'atualiza').map((p) => (p.tipo === 'nova' ? p.dados : p.final))
    const antesV = plano.filter((p) => p.tipo === 'atualiza').map((p) => p.existente)
    const antesC = candidaturasMudam.map((p) => [p.id, s.candidaturas[p.id] || null])
    const ids = lista.length ? await guardarVagas(lista) : []
    if (!ids) { setAAplicar(false); return } // o store já explicou porquê
    const existentes = new Set(vagasTodas.map((v) => v.id))
    const criadas = ids.filter((id) => !existentes.has(id))
    const evs = candidaturasMudam.map(({ id, ...patch }) => atualizarCandidatura(id, patch))
    // Desfazer repõe as vagas atualizadas e as candidaturas como estavam, e esconde as vagas criadas.
    avisar(
      `Importação concluída: ${ids.length} vagas e ${candidaturasMudam.length} candidaturas.`,
      ids.length || antesC.length ? () => {
        if (antesV.length) guardarVagas(antesV)
        criadas.forEach((id) => removerVaga(id))
        antesC.forEach(([id, c]) => reporCandidatura(id, c))
        evs.forEach(retirarEvento)
      } : undefined,
    )
    setAAplicar('ok')
    await new Promise((r) => setTimeout(r, 750))
    setLido(null)
    setAAplicar(false)
  }

  const solta = (e) => { e.preventDefault(); setArrasta(false); ler(e.dataTransfer.files?.[0]) }
  const FILTROS = [['mudam', `Tudo (${linhas.length})`], ['nova', `Novas (${n('nova')})`], ['atualiza', `Atualizam (${n('atualiza')})`], ['fase', `Fases (${candidaturasMudam.length})`], ['ignorada', `Ignoradas (${linhas.filter((l) => l.tipo === 'ignorada').length})`], ['avisos', `Com aviso (${comAviso})`]]

  return (
    <MotionConfig reducedMotion="user">
    <div className="pagina ad-dados">
      <header className="topo-vista"><div><h1>Dados</h1><p className="sub">Importar e exportar Excel, cópias de segurança e sincronização.</p></div></header>

      <Seccao titulo="Exportar" sub="Para Excel ou cópia de segurança">
        <div className="def-acoes ad-sem-topo">
          <button className="btn primario" onClick={() => exportarExcel({ vagas, s, vagasPorId })}>Tudo (vagas, decisões, candidaturas)</button>
          <button className="btn" onClick={() => exportarExcel({ vagas, s, vagasPorId, so: 'vagas', nome: 'Estagios_Janeiro2027.xlsx' })}>Só as vagas</button>
          <button className="btn" onClick={exportarJson}>Cópia completa (JSON)</button>
        </div>
        <Explicacao titulo="Compatível com o resto">
          A folha «Dados completos» tem os mesmos cabeçalhos do Excel original, na linha 3. Podes pô-la na pasta acima do site e correr <code>npm run vagas</code> ou o gerador de candidaturas sem mudar nada.
        </Explicacao>
      </Seccao>

      <Seccao titulo="Importar" sub="Vagas novas, correções e estado das candidaturas">
        <input ref={input} type="file" accept=".xlsx,.xls,.csv" hidden onChange={escolher} />
        {!lido && (
          <div className={`ad-solta ${arrasta ? 'on' : ''}`} onDragOver={(e) => { e.preventDefault(); setArrasta(true) }} onDragLeave={() => setArrasta(false)} onDrop={solta}>
            <i><Icon nome="cloud" tam={22} /></i>
            <b>{aLer ? 'A ler o ficheiro…' : 'Larga aqui o ficheiro Excel'}</b>
            <span>.xlsx ou .csv. Antes de gravar vês tudo o que muda.</span>
            <div className="def-acoes">
              <button className="btn pequeno primario" onClick={() => input.current?.click()} disabled={aLer}>Escolher ficheiro</button>
              <button className="btn pequeno" onClick={modeloExcel}>Descarregar modelo</button>
            </div>
          </div>
        )}
        <Explicacao titulo="Como funciona">
          A folha «Dados completos» ou «Vagas» traz as vagas (basta «Empresa» e «Role»). Com o ID, atualiza essa vaga; sem ID, procura empresa e função iguais, e se não houver cria uma nova. A folha «Candidaturas» (ID, Fase, Enviada a…) atualiza as fases.
        </Explicacao>

        {lido && (
          <div className="previa ad-previa">
            <div className="ad-previa-topo">
              <div><h4>{lido.nome}</h4><span>{plano.length} linhas de vagas · {lido.candidaturas?.length || 0} de candidaturas</span></div>
              <button className="btn leve pequeno" onClick={() => setLido(null)}>Escolher outro</button>
            </div>
            {lido.avisos.map((a, i) => <p key={i} className="aviso">{a}</p>)}
            <div className="kpis ad-kpis-previa">
              <div className="nova"><b><Contador valor={n('nova')} /></b><small>vagas novas</small></div>
              <div className="atualiza"><b><Contador valor={n('atualiza')} /></b><small>a atualizar</small></div>
              <div><b><Contador valor={n('igual')} /></b><small>sem alterações</small></div>
              <div className="fase"><b><Contador valor={candidaturasMudam.length} /></b><small>fases a mudar</small></div>
              <div className={comAviso ? 'aviso-k' : ''}><b><Contador valor={comAviso} /></b><small>com aviso</small></div>
            </div>
            <div className="segmentos ad-seg-wrap">{FILTROS.map(([k, nome]) => <button key={k} aria-pressed={ver === k} className={ver === k ? 'on' : ''} onClick={() => { setVer(k); setTudo(false) }}><span>{nome}</span></button>)}</div>
            <ul className="previa-lista ad-previa-lista">
              {cortadas.map((l, i) => (
                <motion.li key={l.k} className={l.tipo} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 36, delay: Math.min(i, 10) * 0.03 }}>
                  <span className="pilula">{ROTULO[l.tipo]}</span>
                  <span className="ad-pl-txt"><b>{l.empresa}</b> · {l.role}{l.info && <small>{l.info}</small>}{l.diffs?.map((d) => <small key={d.nome} className="ad-diff"><em>{d.nome.split(' (')[0]}</em> <s>{d.de.slice(0, 40) || 'vazio'}</s> → <b>{d.para.slice(0, 40)}</b></small>)}{l.avisos.map((a) => <small key={a} className="ad-linha-aviso"><Icon nome="info" tam={12} /> {a}</small>)}</span>
                </motion.li>
              ))}
              {!mostrar.length && <li className="vazio-l">Nada neste filtro.</li>}
            </ul>
            {mostrar.length > 30 && !tudo && <button className="btn pequeno centro-btn" onClick={() => setTudo(true)}>Mostrar as {mostrar.length - 30} restantes</button>}
            <div className="ad-aplicar">
              <span className="nota-peq">{aAplicarN ? `${aAplicarN} alterações. Podes desfazer logo a seguir.` : 'Não há nada para aplicar.'}</span>
              <button className="btn leve" onClick={exportarJson}>Cópia de segurança</button>
              <BotaoEstado estado={aAplicar} repouso={`Aplicar ${aAplicarN || ''}`.trim()} trabalho="A gravar" feito="Gravado" disabled={!!aAplicar || !aAplicarN} onClick={aplicar} />
            </div>
          </div>
        )}
      </Seccao>

      <Seccao titulo="Sincronização">
        <ul className="def">
          <li><span>Estado</span><b className={`estado ${ligacaoDe(estado).classe}`}><i className="ad-dot" />{ligacaoDe(estado).longo}</b></li>
          <li><span>Dados de</span><b>{USER_ID} {auth === 'ok' ? '(autenticado)' : '(sem autenticação ativa)'}</b></li>
          <li><span>Vagas</span><b>{vagas.length}</b></li>
        </ul>
        <div className="def-acoes">
          <Confirmar texto="Repor vagas base no Firestore" aviso="Os campos que editaste nas vagas base voltam ao original." onConfirmar={() => { semearVagas(); avisar('Vagas base repostas.') }} className="btn" />
          {ADMIN_PRECISA_LOGIN && <button className="btn leve" onClick={() => sairAdmin().then(() => window.location.reload())}>Terminar sessão de admin</button>}
        </div>
      </Seccao>
      <Falhas />
      {barra}
    </div>
    </MotionConfig>
  )
}
