import { useEffect, useRef, useState } from 'react'
import Icon from './Icons'
import { useStore } from '../store'
import { useNav } from '../nav'
import { useConfirmar } from './Confirmar'
import { ADMIN } from '../firebase'
import { ETAPAS, ETAPA, etapaDe, foiEnviada, maxOrdem } from '../lib/pipeline'
import { TEXTOS } from '../lib/textos'
import { dataCurta, dataPT, estaAberta, hojeISO, prazoLegivel } from '../lib/format'

const CAMINHO = ETAPAS.filter((e) => e.ordem != null && e.ordem >= 2)
const FINAIS = ETAPAS.filter((e) => e.ordem == null)
const QUEM = { admin: 'Francisco', chancha: 'Chancha' }

/**
 * Campo de texto que grava quando se para de escrever, ao sair do campo e ao fechar a folha.
 * Enquanto se escreve, o que chega do servidor não apaga o que está no campo.
 */
function CampoTexto({ valor, onGravar, ...props }) {
  const [v, setV] = useState(valor || '')
  const gravar = useRef(onGravar)
  gravar.current = onGravar
  const porGravar = useRef(null)
  const relogio = useRef(null)
  const despejar = useRef(() => {
    clearTimeout(relogio.current)
    if (porGravar.current == null) return
    const texto = porGravar.current
    porGravar.current = null
    gravar.current(texto)
  }).current
  useEffect(() => { if (porGravar.current == null) setV(valor || '') }, [valor])
  useEffect(() => {
    // No telemóvel, ao mudar de app, muitas vezes só chega o «visibilitychange» e a página é morta a seguir.
    const aoEsconder = () => { if (document.visibilityState === 'hidden') despejar() }
    window.addEventListener('pagehide', despejar)
    document.addEventListener('visibilitychange', aoEsconder)
    return () => { window.removeEventListener('pagehide', despejar); document.removeEventListener('visibilitychange', aoEsconder); despejar() }
  }, [despejar])
  const escrever = (e) => {
    setV(e.target.value)
    porGravar.current = e.target.value
    clearTimeout(relogio.current)
    relogio.current = setTimeout(despejar, 700)
  }
  const Campo = props.rows ? 'textarea' : 'input'
  return <Campo value={v} onChange={escrever} onBlur={despejar} {...props} />
}

export default function Candidatura({ v, compacto = false }) {
  const { s, atualizarCandidatura, reporCandidatura, apagarCandidatura, toast } = useStore()
  const { irPara } = useNav()
  const confirmar = useConfirmar()
  const c = s.candidaturas[v.id]
  const enviada = foiEnviada(c)
  const [aConfirmar, setAConfirmar] = useState(false)
  const etapa = etapaDe(c)

  const abrir = () => {
    window.open(v.link, '_blank', 'noopener')
    if (!enviada && !ADMIN) setAConfirmar(true)
  }
  // Marcou como enviada sem querer: volta à fase de antes e perde as datas que o envio criou.
  const anularEnvio = () => {
    const { dataEnvio: _a, seguimento: _b, seguimentoEnviado: _c, maxEtapa: _d, ...resto } = c
    const anterior = [...(c.historico || [])].reverse().find((h) => !ETAPA[h.estado]?.enviada)?.estado || 'por-enviar'
    reporCandidatura(v.id, { ...resto, estado: anterior, historico: [...(c.historico || []), { estado: anterior, ts: Date.now(), por: ADMIN ? 'admin' : 'chancha' }] })
    toast(`${v.empresa}: voltou a «${ETAPA[anterior].nome}».`, 'normal', { nome: 'Desfazer', fazer: () => reporCandidatura(v.id, c) })
  }
  const aberta = estaAberta(v)
  const temLink = /^https?:\/\//i.test(v.link || '')
  const temTextos = Object.values(s.textos[v.id]?.ficheiros || {}).some(Boolean)

  return (
    <div className={`candidatura ${compacto ? 'compacto' : ''}`}>
      <div className="cand-estado">
        <span className="tag" style={{ '--c': etapa.cor }}><b />{etapa.nome}</span>
        {c?.historico?.length > 0 && <small>{dataCurta(c.historico[c.historico.length - 1].ts)}{c.historico[c.historico.length - 1].por === 'admin' && !ADMIN ? ' · atualizado pelo Francisco' : ''}</small>}
      </div>

      {!enviada ? (
        <>
          <div className="cand-acoes">
            {temLink && <button className={`btn ${aberta ? 'primario' : ''}`} onClick={abrir}><Icon nome="link" tam={16} /> {ADMIN || !aberta ? 'Abrir a vaga' : 'Candidatar-me'}</button>}
            {ADMIN ? (
              <>
                {c?.estado !== 'em-preparacao' && <button className="btn" onClick={() => atualizarCandidatura(v.id, { estado: 'em-preparacao' })}>Em preparação</button>}
                <button className="btn" onClick={() => atualizarCandidatura(v.id, { estado: 'enviada' })}>Marcar como enviada</button>
              </>
            ) : (
              <button className="btn" onClick={() => atualizarCandidatura(v.id, { estado: 'enviada' })}>Já enviei</button>
            )}
            {ADMIN && <button className="btn leve" onClick={() => irPara('textos', v.id)}><Icon nome="copy" tam={16} /> {temTextos ? 'Ver textos' : 'Preparar textos'}</button>}
          </div>
          {!ADMIN && etapa.k === 'em-preparacao' && <p className="nota-peq">O Francisco está a preparar esta candidatura. {temTextos ? 'Os textos já estão prontos, aqui em baixo.' : ''}</p>}
          {aConfirmar && (
            <div className="confirma">
              <span>Enviaste a candidatura?</span>
              <button className="btn primario pequeno" onClick={() => { atualizarCandidatura(v.id, { estado: 'enviada' }); setAConfirmar(false) }}>Sim, enviei</button>
              <button className="btn pequeno" onClick={() => setAConfirmar(false)}>Ainda não</button>
            </div>
          )}
          {aberta && <p className="nota-peq">{prazoLegivel(v.deadline)}. {!temLink ? 'Não há ligação direta: procura a função no site da empresa.' : v.qualidade !== 'Verificada na página' ? 'Confirma na página se a vaga continua aberta.' : 'Vaga verificada na página da empresa.'}</p>}
        </>
      ) : (
        <>
          <p className="etq">Em que fase está</p>
          <div className="fases" role="group" aria-label="Fase da candidatura">
            {CAMINHO.map((e) => (
              <button key={e.k} className={`fase ${c.estado === e.k ? 'on' : ''} ${(ETAPA[c.maxEtapa]?.ordem ?? -1) >= e.ordem ? 'feita' : ''}`} style={{ '--c': e.cor }} aria-pressed={c.estado === e.k} onClick={() => c.estado !== e.k && atualizarCandidatura(v.id, { estado: e.k })} title={e.ajuda}>{e.curto}</button>
            ))}
          </div>
          <div className="fases fim" role="group" aria-label="Resultado">
            {FINAIS.map((e) => (
              <button key={e.k} className={`fase ${c.estado === e.k ? 'on' : ''}`} style={{ '--c': e.cor }} aria-pressed={c.estado === e.k} onClick={() => c.estado !== e.k && atualizarCandidatura(v.id, { estado: e.k })} title={e.ajuda}>{e.nome}</button>
            ))}
          </div>

          <div className="cand-campos">
            <label>Enviada a
              <input type="date" value={c.dataEnvio || ''} max={hojeISO()} onChange={(e) => e.target.value && atualizarCandidatura(v.id, { dataEnvio: e.target.value })} />
            </label>
            <label>Seguimento previsto
              <input type="date" value={c.seguimento || ''} onChange={(e) => atualizarCandidatura(v.id, { seguimento: e.target.value })} />
            </label>
            {(c.maxEtapa === 'entrevista' || c.maxEtapa === 'final' || ['entrevista', 'final'].includes(c.estado) || c.dataEntrevista) && (
              <label>Data da entrevista
                <input type="date" value={c.dataEntrevista || ''} onChange={(e) => atualizarCandidatura(v.id, { dataEntrevista: e.target.value })} />
              </label>
            )}
            <label>Contacto na empresa
              <CampoTexto key={`c-${v.id}`} valor={c.contacto} onGravar={(contacto) => atualizarCandidatura(v.id, { contacto })} placeholder="Nome ou email" />
            </label>
          </div>

          <div className="cand-linha">
            {c.seguimentoEnviado ? (
              <span className="ok"><Icon nome="check" tam={14} /> Seguimento enviado</span>
            ) : (
              <button className="btn pequeno" onClick={() => atualizarCandidatura(v.id, { seguimentoEnviado: true })}>
                {c.seguimento ? `Seguimento a ${dataPT(c.seguimento)} · marcar enviado` : 'Marcar seguimento enviado'}
              </button>
            )}
            {ADMIN && <button className="btn leve pequeno" onClick={() => irPara('textos', v.id)}><Icon nome="copy" tam={14} /> Textos</button>}
            {c.estado === 'enviada' && maxOrdem(c) <= 2 && <button className="btn leve pequeno" onClick={anularEnvio}>Afinal, não enviei</button>}
          </div>

          {c.historico?.length > 1 && (
            <details className="historia">
              <summary>Histórico desta candidatura</summary>
              <ol>
                {[...c.historico].reverse().map((h, i) => (
                  <li key={i}><b>{ETAPA[h.estado]?.nome || h.estado}</b><span>{dataCurta(h.ts)} · {QUEM[h.por] || h.por}</span></li>
                ))}
              </ol>
            </details>
          )}
          {ADMIN && (
            <button className="btn leve pequeno" onClick={async () => { if (await confirmar({ titulo: 'Remover do acompanhamento?', texto: 'A vaga volta a «por candidatar». As notas e o histórico desta candidatura perdem-se.', acao: 'Remover', perigo: true })) apagarCandidatura(v.id) }}>Remover do acompanhamento</button>
          )}
        </>
      )}
      {!ADMIN && temTextos && (
        <details className="historia">
          <summary>Textos prontos (preparados pelo Francisco)</summary>
          {TEXTOS.filter((t) => s.textos[v.id].ficheiros[t.k]).map((t) => (
            <div key={t.k} className="texto-pronto">
              <div><b>{t.nome}</b><button className="btn pequeno" onClick={async () => { try { await navigator.clipboard.writeText(s.textos[v.id].ficheiros[t.k]); toast('Copiado.') } catch { toast('Não consegui copiar.') } }}>Copiar</button></div>
              <pre>{s.textos[v.id].ficheiros[t.k]}</pre>
            </div>
          ))}
        </details>
      )}
      <CampoTexto key={`n-${v.id}`} className="nota-campo" aria-label="Notas sobre esta vaga" rows={2} valor={c?.nota} onGravar={(nota) => atualizarCandidatura(v.id, { nota })} placeholder="Notas sobre esta vaga (contactos, ideias, dúvidas)" />
    </div>
  )
}
