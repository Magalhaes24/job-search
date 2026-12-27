import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { collection, deleteDoc, disableNetwork, doc, enableNetwork, getDocs, onSnapshot, setDoc, waitForPendingWrites, writeBatch } from 'firebase/firestore'
import { ADMIN, db, EM_TESTE, entrar, USER_ID } from './firebase'
import vagasBase from './data/vagas.json'
import { calcStats, CONQUISTAS, mensagem } from './lib/gamify'
import { alterar, chaveEvento, decisaoAnterior, eEco, estadoValido, eventosPorEnviar, fundir, horaSeguinte, juntar, juntarEventos, porEnviar, substituir } from './lib/sincronizar'
import { hojeISO, somarDias } from './lib/format'
import { aplicarEtapa, ETAPA, foiEnviada } from './lib/pipeline'
import { completarVaga } from './lib/vaga'

const LS = `swipe-vagas:v1:${USER_ID}`
const LS_DESFAZER = `swipe-vagas:desfazer:${USER_ID}`
// `confirmadas` guarda os ids que o servidor já teve, para se saber quando um registo foi apagado noutro sítio.
const VAZIO = { decisoes: {}, candidaturas: {}, eventos: [], conquistas: {}, textos: {}, confirmadas: {} }
const POR = ADMIN ? 'admin' : 'chancha'
const TIPO_EVENTO = { enviada: 'candidatou', 'em-preparacao': 'preparou', 'em-analise': 'resposta', teste: 'teste', entrevista: 'entrevista', final: 'entrevista', oferta: 'oferta', aceite: 'aceite', recusada: 'recusa' }

const carregarLocal = () => {
  try {
    return estadoValido(JSON.parse(localStorage.getItem(LS) || 'null'), VAZIO)
  } catch {
    return VAZIO
  }
}
const guardarLocal = (s) => {
  try {
    localStorage.setItem(LS, JSON.stringify(s))
  } catch {
    /* sem armazenamento local */
  }
}

// Decisões desta sessão, para o «Desfazer»: sobrevivem a recarregar a página, mas não a fechar o separador.
const lerPilha = () => { try { const p = JSON.parse(sessionStorage.getItem(LS_DESFAZER) || '[]'); return Array.isArray(p) ? p : [] } catch { return [] } }
const guardarPilha = (p) => { try { sessionStorage.setItem(LS_DESFAZER, JSON.stringify(p)) } catch { /* ok */ } }

const Ctx = createContext(null)
export const useStore = () => useContext(Ctx)

const userCol = (nome) => collection(db, 'users', USER_ID, nome)
const userDoc = (nome, id) => doc(db, 'users', USER_ID, nome, String(id))
/**
 * Refaz a ligação ao Firestore. Quando o telemóvel troca de rede ou passa num túnel, a ligação antiga fica aberta mas morta,
 * e o Firestore pode esperar minutos por ela: a escrita ficava presa até se recarregar a página.
 */
const refazerLigacao = () => disableNetwork(db).catch(() => {}).then(() => enableNetwork(db)).catch(() => {})

export function StoreProvider({ children }) {
  const [s, setS] = useState(carregarLocal)
  const sRef = useRef(s)
  const [vagasRemotas, setVagasRemotas] = useState({})
  const [toasts, setToasts] = useState([])
  const [estado, setEstado] = useState('a ligar') // a ligar | sincronizado | offline
  const [porConfirmar, setPorConfirmar] = useState(false) // há gravações que o servidor demora a confirmar
  const [recusado, setRecusado] = useState(false) // o servidor recusou uma gravação que ainda não voltou a seguir
  const [auth, setAuth] = useState('a ligar')
  const authRef = useRef('a ligar')
  const vagasLidas = useRef(false)
  const [tentativa, setTentativa] = useState(0) // volta a ligar quando a rede regressa
  const [vagasDoServidor, setVagasDoServidor] = useState(false)
  const sequencia = useRef({ tipo: null, n: 0 })
  const pilha = useRef(lerPilha())
  const apagados = useRef({}) // «coleção/id»: hora em que se apagou neste separador, até o servidor o confirmar
  const rever = useRef({}) // por coleção, volta a aplicar o último aviso do Firestore
  /**
   * O servidor respondeu ao pedido de apagar: a marca deixa de valer. Se o registo voltar a aparecer, é porque alguém lhe
   * mexeu noutro dispositivo ao mesmo tempo, e tem de se ver aqui também.
   */
  const apagouSe = useCallback((colecao, ids, hora) => {
    for (const id of ids) if (apagados.current[`${colecao}/${id}`] === hora) delete apagados.current[`${colecao}/${id}`]
    rever.current[colecao]?.()
  }, [])
  // Pedidos de apagar que o servidor ainda não confirmou. Um registo a apagar já não aparece nos avisos do Firestore: sem
  // esta lista, um pedido preso não se notava e o site dizia «Sincronizado».
  const aApagar = useRef(new Set())
  const verApagar = useRef(() => {})
  const recusas = useRef(0)
  const reenviarTudo = useRef(false)
  const religar = useRef(() => {})
  const espera = useRef(0) // tentativas seguidas sem resposta do servidor

  const commit = useCallback((fn) => {
    const next = fn(sRef.current)
    if (next === sRef.current) return next // nada mudou
    sRef.current = next
    setS(next)
    guardarLocal(next)
    return next
  }, [])

  // Vagas: base local + eventuais alterações guardadas no Firestore.
  const vagasTodas = useMemo(() => {
    const ids = new Set(vagasBase.map((v) => v.id))
    const base = vagasBase.map((v) => ({ ...v, ...(vagasRemotas[v.id] || {}) }))
    // vagas criadas ou importadas pelo admin (não existem no ficheiro base)
    const extra = Object.values(vagasRemotas)
      .filter((r) => r && r.empresa && !ids.has(Number(r.id)))
      .map((r) => completarVaga(r))
    return [...base, ...extra]
  }, [vagasRemotas])
  const vagas = useMemo(() => vagasTodas.filter((v) => !v.removida), [vagasTodas])
  const vagasPorId = useMemo(() => Object.fromEntries(vagas.map((v) => [v.id, v])), [vagas])
  const vagasRef = useRef(vagasPorId)
  vagasRef.current = vagasPorId
  const todasRef = useRef(vagasTodas)
  todasRef.current = vagasTodas

  const stats = useMemo(() => calcStats(s, vagasPorId), [s, vagasPorId])

  /** Aviso curto. `acao` é opcional: { nome, fazer } mostra um botão (por exemplo, «Desfazer»). */
  const toast = useCallback((texto, tom = 'normal', acao = null) => {
    if (!texto) return
    const id = Math.random().toString(36).slice(2)
    setToasts((t) => [...t.filter((x) => x.texto !== texto).slice(-1), { id, texto, tom, acao }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), acao ? 8000 : 5200)
  }, [])

  // ---- escrita no Firestore (nunca bloqueia a interface; sem rede, fica em fila) ----
  // O que já seguiu nesta visita e o servidor ainda não confirmou.
  const enviados = useRef({})
  const esquecer = (colecao, id) => { delete enviados.current[`${colecao}/${id}`] }
  /**
   * Uma gravação recusada: volta a entrar na conta e a enviar, no máximo três vezes. As marcas de envio só se limpam ao
   * voltar a ligar: limpas aqui, cada recusa provocava logo outro envio, sem fim.
   */
  const recusou = useCallback((e) => {
    if (e?.code !== 'permission-denied') { setEstado('offline'); religar.current(); return }
    setRecusado(true)
    if (recusas.current >= 3) toast('O servidor recusou guardar. O que fizeste está neste dispositivo. Recarrega a página; se continuar, fala com o Francisco.')
    else if (religar.current()) { recusas.current += 1; reenviarTudo.current = true }
  }, [toast])
  const marcar = (colecao, id, dados) => { delete aceites.current[colecao]?.[id]; if (dados.ts) enviados.current[`${colecao}/${id}`] = dados.ts }
  // O servidor aceitou: conta logo como confirmado. Se alguém apagar o registo nesse instante, sai daqui também; sem isto
  // ficava só neste dispositivo, dado como enviado.
  const aceites = useRef({})
  const aceite = (colecao, id, dados) => {
    if (enviados.current[`${colecao}/${id}`] !== dados.ts) return // entretanto seguiu uma versão mais nova
    esquecer(colecao, id)
    aceites.current[colecao] = { ...aceites.current[colecao], [id]: 1 }
  }
  const escrever = useCallback((colecao, id, dados) => {
    marcar(colecao, id, dados)
    setDoc(userDoc(colecao, id), dados, { merge: true }).then(() => aceite(colecao, id, dados)).catch(recusou)
  }, [recusou])
  /** Vários registos completos de uma vez: uma gravação por cada 400, em vez de uma por registo. */
  const escreverLista = useCallback((colecao, lista, idDe = (d) => d.id) => {
    for (let i = 0; i < lista.length; i += 400) {
      const lote = writeBatch(db)
      const parte = lista.slice(i, i + 400)
      parte.forEach((d) => { marcar(colecao, idDe(d), d); lote.set(userDoc(colecao, idDe(d)), d) })
      lote.commit().then(() => parte.forEach((d) => aceite(colecao, idDe(d), d))).catch(recusou)
    }
  }, [recusou])

  const apagarNoServidor = useCallback((colecao, ids, hora, pedido) => {
    const chaves = ids.map((id) => `${colecao}/${id}`)
    chaves.forEach((k) => aApagar.current.add(k))
    verApagar.current()
    return pedido.catch(recusou).then(() => {
      chaves.forEach((k) => aApagar.current.delete(k))
      verApagar.current()
      apagouSe(colecao, ids, hora)
    })
  }, [apagouSe, recusou])

  const registarEvento = useCallback(
    (tipo, id) => {
      const ev = { tipo, id, ts: Date.now(), por: POR }
      commit((st) => ({ ...st, eventos: [...st.eventos, ev] }))
      escrever('eventos', chaveEvento(ev), ev)
      return ev
    },
    [commit, escrever],
  )
  const retirarEvento = useCallback((ev) => {
    if (!ev) return
    const chave = chaveEvento(ev)
    const hora = Date.now()
    apagados.current[`eventos/${chave}`] = hora
    esquecer('eventos', chave)
    commit((st) => ({ ...st, eventos: st.eventos.filter((e) => chaveEvento(e) !== chave) }))
    apagarNoServidor('eventos', [chave], hora, deleteDoc(userDoc('eventos', chave)))
  }, [apagarNoServidor, commit])

  // ---- conquistas: desbloqueia e avisa uma só vez ----
  const verificarConquistas = useCallback(
    (st) => {
      const stt = calcStats(st, vagasRef.current)
      const novas = CONQUISTAS.filter((c) => c.ok(stt) && !st.conquistas[c.id])
      if (!novas.length) return
      const ts = Date.now()
      commit((x) => ({
        ...x,
        conquistas: { ...x.conquistas, ...Object.fromEntries(novas.map((c) => [c.id, { id: c.id, ts }])) },
      }))
      novas.forEach((c) => escrever('conquistas', c.id, { id: c.id, ts }))
      toast(`Conquista: ${novas[0].titulo}`, 'conquista')
    },
    [commit, escrever, toast],
  )

  // ---- ações ----
  /** Repõe a decisão que havia antes (ou «sem decisão»). */
  const reporDecisao = useCallback((id, antes) => {
    const dados = decisaoAnterior(id, antes, horaSeguinte(sRef.current.decisoes[id]))
    commit((st) => ({ ...st, decisoes: { ...st.decisoes, [id]: dados } }))
    escrever('decisoes', id, dados)
    registarEvento('desfez', id)
    pilha.current = pilha.current.filter((p) => p.id !== id)
    guardarPilha(pilha.current)
  }, [commit, escrever, registarEvento])

  /**
   * Guarda uma decisão: 'like', 'pass' ou 'none'. Sem `star`, um gosto que já era prioridade continua a sê-lo.
   * `avisar` mostra um aviso com «Desfazer», para quando se decide fora do baralho.
   */
  const decidir = useCallback(
    (id, escolha, { star, avisar = false } = {}) => {
      const antes = sRef.current.decisoes[id]
      const estrela = escolha === 'like' && (star ?? (antes?.estado === 'like' && !!antes.star))
      // Repetir a mesma decisão (dois cliques seguidos) não conta outra vez.
      if ((antes?.estado ?? 'none') === escolha && !!antes?.star === estrela) return
      const dados = { id, estado: escolha, star: estrela, ts: horaSeguinte(antes) }
      const tinha = antes?.estado === 'like' || antes?.estado === 'pass'
      const soEstrela = tinha && antes.estado === escolha
      const mudou = tinha && !soEstrela && escolha !== 'none'
      commit((st) => ({ ...st, decisoes: { ...st.decisoes, [id]: dados } }))
      escrever('decisoes', id, dados)
      registarEvento(soEstrela ? 'prioridade' : escolha === 'none' ? 'desfez' : mudou ? 'mudou' : escolha, id)
      pilha.current = [...pilha.current, { id, antes: antes || null }].slice(-60)
      guardarPilha(pilha.current)

      const seq = sequencia.current
      if (!soEstrela && escolha !== 'none') sequencia.current = { tipo: escolha, n: seq.tipo === escolha ? seq.n + 1 : 1 }
      const st = calcStats(sRef.current, vagasRef.current)
      const nome = vagasRef.current[id]?.empresa || 'Vaga'
      const desfazer = { nome: 'Desfazer', fazer: () => reporDecisao(id, antes) }
      if (avisar) {
        toast(
          soEstrela ? `${nome}: ${estrela ? 'marcada como prioridade' : 'deixou de ser prioridade'}.`
            : escolha === 'none' ? `${nome}: voltou ao baralho.`
              : escolha === 'like' ? `${nome}: está na tua lista.` : `${nome}: passou para os passos.`,
          'normal', desfazer,
        )
      } else {
        toast(
          (mudou && mensagem('mudou', st)) ||
          (dados.star && mensagem('star', st)) ||
          (escolha !== 'none' && mensagem(escolha, st, { sequencia: sequencia.current.n })) ||
          null,
        )
      }
      verificarConquistas(sRef.current)
    },
    [commit, escrever, registarEvento, reporDecisao, toast, verificarConquistas],
  )

  const desfazerUltima = useCallback(() => {
    const p = pilha.current[pilha.current.length - 1]
    if (!p) {
      toast('Não há nada para desfazer nesta visita. No Histórico podes mudar qualquer decisão.')
      return null
    }
    reporDecisao(p.id, p.antes)
    const v = vagasRef.current[p.id]
    const voltou = !p.antes || p.antes.estado === 'none'
    toast(v ? `${v.empresa}: ${voltou ? 'voltou ao baralho' : 'decisão anterior reposta'}.` : 'Decisão desfeita.')
    return p.id
  }, [reporDecisao, toast])

  /** Repõe uma candidatura tal como estava (ou retira-a, se ainda não existia). Substitui o registo inteiro. */
  const reporCandidatura = useCallback((id, antes) => {
    const ts = horaSeguinte(sRef.current.candidaturas[id])
    if (!antes) {
      apagados.current[`candidaturas/${id}`] = ts
      esquecer('candidaturas', id)
      commit((st) => {
        const { [id]: _x, ...resto } = st.candidaturas
        return { ...st, candidaturas: resto }
      })
      apagarNoServidor('candidaturas', [id], ts, deleteDoc(userDoc('candidaturas', id)))
      return
    }
    const dados = substituir(antes, ts)
    commit((st) => ({ ...st, candidaturas: { ...st.candidaturas, [id]: dados } }))
    marcar('candidaturas', id, dados)
    setDoc(userDoc('candidaturas', id), dados).then(() => aceite('candidaturas', id, dados)).catch(recusou)
  }, [apagarNoServidor, commit, recusou])

  /** Muda uma candidatura. `calado` não mostra o aviso habitual, para quando quem chama mostra o seu. Devolve o evento registado. */
  const atualizarCandidatura = useCallback(
    (id, patch, { calado = false } = {}) => {
      const existia = sRef.current.candidaturas[id]
      const antes = existia || { id, estado: 'por-enviar' }
      let mudancas = { ...(existia ? {} : antes), ...patch, id }
      let tipo = null
      if (patch.estado && patch.estado !== antes.estado) {
        const ep = aplicarEtapa(antes, patch.estado, POR)
        if (patch.dataEnvio) delete ep.dataEnvio
        mudancas = { ...mudancas, ...ep }
        const depois = { ...antes, ...mudancas }
        if (foiEnviada(depois) && !depois.dataEnvio) mudancas.dataEnvio = hojeISO()
        if (foiEnviada(depois) && !depois.seguimento) mudancas.seguimento = somarDias(mudancas.dataEnvio || depois.dataEnvio, 8)
        tipo = patch.estado === 'enviada' && foiEnviada(antes) ? 'fase' : TIPO_EVENTO[patch.estado] || 'fase'
      }
      if (patch.seguimentoEnviado && !antes.seguimentoEnviado) {
        tipo = 'seguimento'
        mudancas.seguimentoEm = hojeISO() // a espera pela resposta volta a contar daqui
      }
      // Só segue o que mudou: assim uma nota escrita sem rede não repõe a fase que entretanto mudou noutro dispositivo.
      const { dados, patch: envio } = alterar(existia, mudancas, horaSeguinte(existia))
      commit((st) => ({ ...st, candidaturas: { ...st.candidaturas, [id]: dados } }))
      escrever('candidaturas', id, envio)
      if (tipo) {
        const ev = registarEvento(tipo, id)
        if (ADMIN) return ev
        if (calado) { verificarConquistas(sRef.current); return ev }
        const v = vagasRef.current[id]
        const st = calcStats(sRef.current, vagasRef.current)
        const marco = tipo === 'candidatou' || tipo === 'oferta' || tipo === 'aceite'
        const sstreak = mensagem('streak', st)
        if (sstreak) toast(sstreak)
        verificarConquistas(sRef.current)
        // Um toque ao lado não pode ficar gravado para sempre: o aviso traz sempre «Desfazer».
        toast(
          mensagem(tipo, st, { arriscada: v?.chance === 'Baixa', p: v?.pEfetiva ?? v?.prob }) || `Fase: ${ETAPA[dados.estado]?.nome || dados.estado}.`,
          marco ? 'forte' : 'normal',
          { nome: 'Desfazer', fazer: () => { reporCandidatura(id, existia); retirarEvento(ev) } },
        )
        return ev
      }
      return null
    },
    [commit, escrever, registarEvento, reporCandidatura, retirarEvento, toast, verificarConquistas],
  )

  // Remove uma candidatura (volta a «por candidatar»), só para o admin.
  const apagarCandidatura = useCallback((id) => reporCandidatura(id, null), [reporCandidatura])

  // ---- textos de candidatura (cartas, emails, ficha de entrevista) ----
  const guardarTextos = useCallback(
    (id, ficheiros) => {
      const antes = sRef.current.textos[id]
      const dados = { id: Number(id), ficheiros: { ...antes?.ficheiros, ...ficheiros }, ts: horaSeguinte(antes) }
      commit((st) => ({ ...st, textos: { ...st.textos, [id]: dados } }))
      escrever('textos', id, { ...dados, ficheiros }) // junta aos que lá estão, sem repor os outros
    },
    [commit, escrever],
  )

  // ---- vagas (admin) ----
  // Conta também as escondidas: um número repetido escrevia por cima de uma vaga que já existe.
  const proximoIdVaga = useCallback(() => Math.max(0, ...todasRef.current.map((v) => Number(v.id) || 0)) + 1, [])

  // As escritas de vagas são otimistas: a interface atualiza logo e o Firestore sincroniza quando puder
  // (sem rede, ficam em fila na cache local).
  const falhou = useCallback(() => toast('Não consegui guardar no Firestore. Confirma as regras e a ligação.'), [toast])
  // Só com a lista do servidor à vista é que se sabe qual é o próximo número livre.
  const podeCriar = useCallback(() => {
    if (vagasDoServidor) return true
    toast('Ainda não li as vagas do servidor, por isso não crio vagas novas: o número podia repetir-se. Tenta outra vez daqui a pouco.')
    return false
  }, [vagasDoServidor, toast])

  const guardarVaga = useCallback(
    async (v) => {
      if (!v.id && !podeCriar()) return null
      const id = v.id ? Number(v.id) : proximoIdVaga()
      const dados = completarVaga({ ...v, id })
      setVagasRemotas((r) => ({ ...r, [id]: { ...(r[id] || {}), ...dados } }))
      setDoc(doc(db, 'vagas', String(id)), dados, { merge: true }).catch(falhou)
      return id
    },
    [podeCriar, proximoIdVaga, falhou],
  )

  /** Importa várias vagas de uma vez. Cada item pode ter `id` (atualiza) ou não (cria). Devolve os ids, ou null se não gravou. */
  const guardarVagas = useCallback(
    async (lista) => {
      if (lista.some((v) => !v.id) && !podeCriar()) return null
      let prox = proximoIdVaga()
      const prontas = lista.map((v) => completarVaga({ ...v, id: v.id ? Number(v.id) : prox++ }))
      setVagasRemotas((r) => ({ ...r, ...Object.fromEntries(prontas.map((v) => [v.id, { ...(r[v.id] || {}), ...v }])) }))
      for (let i = 0; i < prontas.length; i += 400) {
        const lote = writeBatch(db)
        prontas.slice(i, i + 400).forEach((v) => lote.set(doc(db, 'vagas', String(v.id)), v, { merge: true }))
        lote.commit().catch(falhou)
      }
      return prontas.map((v) => v.id)
    },
    [podeCriar, proximoIdVaga, falhou],
  )

  /** Esconde uma vaga (das duas listas) ou volta a mostrá-la. Nunca apaga: as decisões e candidaturas dela continuam a fazer sentido. */
  const removerVaga = useCallback(async (id, { restaurar = false } = {}) => {
    setVagasRemotas((r) => ({ ...r, [id]: { ...(r[id] || {}), id: Number(id), removida: !restaurar } }))
    setDoc(doc(db, 'vagas', String(id)), { removida: !restaurar }, { merge: true }).catch(falhou)
  }, [falhou])

  // ---- ligação ao Firestore ----
  useEffect(() => {
    let cancel = false
    const cancelar = []
    let semeado = false
    let relogio = null
    let relogioReligar = null

    // «Sem ligação» só aparece quando não há mesmo rede ou quando o servidor não responde em 8 segundos.
    // Se nem assim responder, a ligação pode estar morta: refaz-se, cada vez mais espaçado, até um minuto.
    let voltas = 0
    const pararRelogio = () => { clearTimeout(relogio); relogio = null; voltas = 0 }
    const esperarServidor = () => {
      if (relogio) return // já está a contar; recomeçar a cada aviso fazia com que nunca chegasse ao fim
      relogio = setTimeout(() => {
        relogio = null
        if (cancel) return
        setEstado((e) => (e === 'a ligar' ? 'offline' : e))
        if (voltas && navigator.onLine !== false) refazerLigacao()
        voltas += 1
        esperarServidor()
      }, Math.min(60000, 8000 * 2 ** voltas))
    }
    const doServidor = () => { pararRelogio(); espera.current = 0; setEstado('sincronizado') }
    // Volta a entrar e a ouvir: já a seguir, e depois cada vez mais espaçado, até um minuto.
    const ligarOutraVez = (jaAgora = false) => {
      if (cancel || (relogioReligar && !jaAgora)) return false
      clearTimeout(relogioReligar)
      relogioReligar = setTimeout(() => !cancel && setTentativa((n) => n + 1), jaAgora ? 0 : Math.min(60000, 2000 * 2 ** espera.current))
      espera.current += 1
      return true
    }
    religar.current = ligarOutraVez
    if (reenviarTudo.current) { reenviarTudo.current = false; enviados.current = {} }
    setPorConfirmar(false)
    const semRede = () => { pararRelogio(); setEstado('offline') }
    // Com rede mas sem nenhuma confirmação em 8 segundos (ligação morta, quota do Firestore esgotada), o site di-lo e refaz a
    // ligação. Se continuar igual, volta a tentar cada vez mais espaçado, até um minuto.
    const pendentes = {}
    let relogioEnvio = null
    let demora = 8000
    const vigiarEnvio = () => {
      relogioEnvio = setTimeout(() => {
        if (cancel) return
        setPorConfirmar(true)
        if (navigator.onLine !== false) refazerLigacao()
        demora = Math.min(60000, demora * 2)
        vigiarEnvio()
      }, demora)
    }
    const verEnvio = (nome, ids) => {
      const avancou = [...(pendentes[nome] || [])].some((id) => !ids.has(id))
      pendentes[nome] = ids
      const falta = Object.values(pendentes).some((x) => x.size)
      if (avancou || !falta) { clearTimeout(relogioEnvio); relogioEnvio = null; demora = 8000 }
      if (!falta) setPorConfirmar(false)
      else if (!relogioEnvio) vigiarEnvio()
    }
    const voltouRede = () => {
      setEstado((e) => (e === 'sincronizado' ? e : 'a ligar'))
      pararRelogio()
      esperarServidor()
      if (relogioReligar || authRef.current !== 'ok') ligarOutraVez(true)
    }
    // De volta ao site depois de o telemóvel o ter suspendido: se a ligação caiu, não espera pela próxima tentativa.
    // Se esteve escondido um bocado, a ligação pode ter morrido sem ninguém dar por isso: refaz-se.
    let escondidoDesde = 0
    const aoVer = () => {
      if (document.visibilityState !== 'visible') { escondidoDesde = Date.now(); return }
      if (relogioReligar || authRef.current !== 'ok') ligarOutraVez(true)
      else if (escondidoDesde && Date.now() - escondidoDesde > 10000) refazerLigacao()
      escondidoDesde = 0
    }

    /**
     * Ouve uma coleção. `includeMetadataChanges` é essencial: quando o que está guardado neste dispositivo já é igual
     * ao do servidor, o Firestore só avisa por aí que a ligação se fez. Sem isto, o site dizia «Offline» com rede.
     */
    const ouvir = (nome, aplicar) => {
      const receber = (snap) => {
        if (cancel) return
        const cache = snap.metadata.fromCache
        verEnvio(nome, new Set(snap.docs.filter((d) => d.metadata.hasPendingWrites).map((d) => d.id)))
        if (nome === 'decisoes') {
          if (!cache) doServidor()
          else if (navigator.onLine === false) semRede()
          else { setEstado((e) => (e === 'sincronizado' ? 'a ligar' : e)); esperarServidor() }
        }
        const remoto = {}
        const certos = {}
        snap.forEach((d) => {
          if (eEco(apagados.current, `${nome}/${d.id}`, d.data())) return
          remoto[d.id] = d.data()
          if (!cache && !d.metadata.hasPendingWrites) certos[d.id] = 1
        })
        aplicar(remoto, cache, certos)
      }
      const un = onSnapshot(
        userCol(nome),
        { includeMetadataChanges: true },
        (snap) => { rever.current[nome] = () => receber(snap); receber(snap) },
        // Depois de um erro, o Firestore deixa de avisar para sempre: sem voltar a ligar, o ecrã ficava parado no tempo.
        () => { if (cancel) return; semRede(); ligarOutraVez() },
      )
      cancelar.push(un)
    }

    // Coleções com um registo por vaga: junta, tira o que foi apagado noutro sítio e envia o que falta.
    const ouvirRegistos = (nome, { juntarCom = juntar, ...opcoes } = {}) => ouvir(nome, (remoto, cache, certos) => {
      commit((st) => {
        const confirmadas = st.confirmadas?.[nome] || {}
        const juntos = juntarCom(st[nome], remoto, { ...opcoes, confirmadas: { ...confirmadas, ...aceites.current[nome] }, doServidor: !cache, repor: !EM_TESTE })
        const mesmos = cache || (Object.keys(certos).length === Object.keys(confirmadas).length && Object.keys(certos).every((id) => confirmadas[id]))
        if (juntos === st[nome] && mesmos) return st
        return { ...st, [nome]: juntos, confirmadas: mesmos ? st.confirmadas : { ...st.confirmadas, [nome]: certos } }
      })
      if (cache) return
      // Confirmado: se mais tarde o servidor voltar a uma versão antiga (um dispositivo que esteve sem rede), segue outra vez.
      for (const id of Object.keys(certos)) if (enviados.current[`${nome}/${id}`] <= (remoto[id].ts ?? 0)) esquecer(nome, id)
      if (nome === 'eventos') escreverLista(nome, eventosPorEnviar(sRef.current.eventos, remoto, { enviados: enviados.current }), chaveEvento)
      else escreverLista(nome, porEnviar(sRef.current[nome], remoto, { nome, enviados: enviados.current }))
      // Tudo confirmado: a recusa, se a houve, está resolvida.
      if (!Object.keys(enviados.current).length) { recusas.current = 0; setRecusado(false) }
    })

    entrar().then((r) => {
      if (cancel) return
      authRef.current = r
      setAuth(r)
      if (r !== 'ok') {
        semRede()
        if (r === 'sem-auth') setEstado('sem entrada')
        // Conta recusada: insistir minuto a minuto só a bloqueava. Fica à espera que se volte ao site ou que a rede mude.
        if (r === 'sem-rede' || espera.current < 5) ligarOutraVez()
        return
      }
      // O que ficou por enviar de uma visita anterior, incluindo pedidos de apagar.
      verEnvio('visita anterior', new Set(['fila']))
      waitForPendingWrites(db).catch(() => {}).then(() => !cancel && verEnvio('visita anterior', new Set()))
      verApagar.current = () => !cancel && verEnvio('por apagar', new Set(aApagar.current))
      verApagar.current()
      ouvirRegistos('decisoes')
      ouvirRegistos('candidaturas', { fundir })
      ouvirRegistos('textos')
      ouvirRegistos('conquistas')
      ouvirRegistos('eventos', { juntarCom: juntarEventos })
      // vagas guardadas no Firestore (semeia na primeira vez)
      const unV = onSnapshot(
        collection(db, 'vagas'),
        { includeMetadataChanges: true },
        (snap) => {
          if (cancel) return
          if (!snap.metadata.fromCache) setVagasDoServidor(true)
          if (snap.docChanges().length || !vagasLidas.current) {
            vagasLidas.current = true
            const remoto = {}
            snap.forEach((d) => (remoto[d.id] = d.data()))
            setVagasRemotas(remoto)
          }
          if (!snap.metadata.fromCache && snap.empty && !semeado && ADMIN && !EM_TESTE) {
            semeado = true
            semearVagas()
          }
        },
        () => { if (!cancel) ligarOutraVez() },
      )
      cancelar.push(unV)
    })

    esperarServidor()
    window.addEventListener('online', voltouRede)
    window.addEventListener('offline', semRede)
    document.addEventListener('visibilitychange', aoVer)
    return () => {
      cancel = true
      clearTimeout(relogio)
      clearTimeout(relogioEnvio)
      clearTimeout(relogioReligar)
      document.removeEventListener('visibilitychange', aoVer)
      window.removeEventListener('online', voltouRede)
      window.removeEventListener('offline', semRede)
      cancelar.forEach((f) => f())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tentativa])

  const semearVagas = useCallback(async () => {
    try {
      for (let i = 0; i < vagasBase.length; i += 400) {
        const lote = writeBatch(db)
        vagasBase.slice(i, i + 400).forEach((v) => lote.set(doc(db, 'vagas', String(v.id)), v, { merge: true }))
        await lote.commit()
      }
      toast('Vagas guardadas no Firestore.')
      return true
    } catch {
      toast('Não consegui escrever no Firestore. Confirma as regras e a ligação.')
      return false
    }
  }, [toast])

  // Só usado no perfil de teste: apaga o que existe até este momento, aqui e no servidor. O que se fizer a seguir fica.
  const limparTudo = useCallback(async () => {
    const hora = Date.now()
    const nomes = ['decisoes', 'candidaturas', 'eventos', 'conquistas', 'textos']
    const apagar = (nome, id) => { apagados.current[`${nome}/${id}`] = hora }
    const antes = sRef.current
    for (const nome of nomes) (nome === 'eventos' ? antes.eventos.map(chaveEvento) : Object.keys(antes[nome])).forEach((id) => apagar(nome, id))
    enviados.current = {}
    aceites.current = {}
    pilha.current = []
    guardarPilha([])
    commit(() => VAZIO)
    toast('Dados de teste apagados.')
    await Promise.all(nomes.map(async (nome) => {
      const snap = await getDocs(userCol(nome)).catch(() => null)
      // Entre a leitura e este ponto pode ter havido uma decisão nova sobre a mesma vaga: essa fica.
      const velhos = (snap?.docs || []).filter((d) => (d.data().ts ?? 0) <= hora && !(sRef.current[nome][d.id]?.ts > hora))
      velhos.forEach((d) => apagar(nome, d.id))
      const lotes = []
      for (let i = 0; i < velhos.length; i += 400) {
        const lote = writeBatch(db)
        const parte = velhos.slice(i, i + 400)
        parte.forEach((d) => lote.delete(d.ref))
        lotes.push(apagarNoServidor(nome, parte.map((d) => d.id), hora, lote.commit())) // sem rede fica em fila até ela voltar
      }
      await Promise.all(lotes)
      apagouSe(nome, Object.keys(apagados.current).filter((k) => k.startsWith(`${nome}/`)).map((k) => k.slice(nome.length + 1)), hora)
    }))
  }, [apagarNoServidor, apagouSe, commit, toast])

  // Volta a pôr todas as vagas por decidir. O aviso deixa repor tudo como estava.
  const reiniciar = useCallback(() => {
    const antes = Object.values(sRef.current.decisoes).filter((d) => d.estado === 'like' || d.estado === 'pass')
    if (!antes.length) return
    const gravar = (lista) => {
      commit((st) => ({ ...st, decisoes: { ...st.decisoes, ...Object.fromEntries(lista.map((d) => [d.id, d])) } }))
      escreverLista('decisoes', lista)
    }
    gravar(antes.map((d) => ({ id: Number(d.id), estado: 'none', star: false, ts: horaSeguinte(d) })))
    pilha.current = []
    guardarPilha([])
    toast('Baralho reposto. As candidaturas mantêm-se.', 'normal', {
      nome: 'Desfazer',
      fazer: () => { gravar(antes.map((d) => ({ ...d, ts: horaSeguinte(sRef.current.decisoes[d.id]) }))); toast('Decisões repostas.') },
    })
  }, [commit, escreverLista, toast])

  const valor = {
    s, vagas, vagasTodas, vagasPorId, stats, toasts, auth,
    estado: estado === 'sincronizado' && (porConfirmar || recusado) ? 'por enviar' : estado,
    vagasProntas: vagasDoServidor,
    decidir, reporDecisao, atualizarCandidatura, reporCandidatura, retirarEvento, apagarCandidatura, guardarTextos, guardarVaga, guardarVagas, removerVaga, proximoIdVaga, desfazerUltima, semearVagas, reiniciar, limparTudo, toast,
    dispensarToast: (id) => setToasts((t) => t.filter((x) => x.id !== id)),
  }
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}
