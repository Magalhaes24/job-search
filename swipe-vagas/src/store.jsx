import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { collection, deleteDoc, doc, getDocs, onSnapshot, setDoc, writeBatch } from 'firebase/firestore'
import { ADMIN, db, entrar, USER_ID } from './firebase'
import vagasBase from './data/vagas.json'
import { calcStats, CONQUISTAS, mensagem } from './lib/gamify'
import { chaveEvento, eEco, estadoValido, decisaoAnterior, juntar, juntarEventos, porEnviar } from './lib/sincronizar'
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

export function StoreProvider({ children }) {
  const [s, setS] = useState(carregarLocal)
  const sRef = useRef(s)
  const [vagasRemotas, setVagasRemotas] = useState({})
  const [toasts, setToasts] = useState([])
  const [estado, setEstado] = useState('a ligar') // a ligar | sincronizado | offline
  const [porConfirmar, setPorConfirmar] = useState(false) // há gravações que o servidor demora a confirmar
  const [auth, setAuth] = useState('a ligar')
  const authRef = useRef('a ligar')
  const vagasLidas = useRef(false)
  const [tentativa, setTentativa] = useState(0) // volta a ligar quando a rede regressa
  const [vagasDoServidor, setVagasDoServidor] = useState(false)
  const sequencia = useRef({ tipo: null, n: 0 })
  const pilha = useRef(lerPilha())
  const apagados = useRef({}) // «coleção/id»: hora em que se apagou neste separador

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
  const recusou = useCallback((e) => {
    if (e?.code === 'permission-denied') toast('O servidor recusou guardar. Recarrega a página; se continuar, fala com o Francisco.')
    else setEstado('offline')
  }, [toast])
  // O que já seguiu nesta visita. Não se limpa quando o servidor recusa, senão a recusa e o reenvio repetiam-se sem fim.
  const enviados = useRef({})
  const marcar = (colecao, id, dados) => { if (dados.ts) enviados.current[`${colecao}/${id}`] = dados.ts }
  const escrever = useCallback((colecao, id, dados) => {
    marcar(colecao, id, dados)
    setDoc(userDoc(colecao, id), dados, { merge: true }).catch(recusou)
  }, [recusou])
  /** Vários registos de uma vez: uma gravação por cada 400, em vez de uma por registo. */
  const escreverLista = useCallback((colecao, lista) => {
    for (let i = 0; i < lista.length; i += 400) {
      const lote = writeBatch(db)
      lista.slice(i, i + 400).forEach((d) => { marcar(colecao, d.id, d); lote.set(userDoc(colecao, d.id), d, { merge: true }) })
      lote.commit().catch(recusou)
    }
  }, [recusou])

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
    apagados.current[`eventos/${chave}`] = Date.now()
    commit((st) => ({ ...st, eventos: st.eventos.filter((e) => chaveEvento(e) !== chave) }))
    deleteDoc(userDoc('eventos', chave)).catch(recusou)
  }, [commit, recusou])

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
    const dados = decisaoAnterior(id, antes, Date.now())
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
      const dados = { id, estado: escolha, star: estrela, ts: Date.now() }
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
    if (!antes) {
      apagados.current[`candidaturas/${id}`] = Date.now()
      commit((st) => {
        const { [id]: _x, ...resto } = st.candidaturas
        return { ...st, candidaturas: resto }
      })
      deleteDoc(userDoc('candidaturas', id)).catch(recusou)
      return
    }
    const dados = { ...antes, ts: Date.now() }
    commit((st) => ({ ...st, candidaturas: { ...st.candidaturas, [id]: dados } }))
    marcar('candidaturas', id, dados)
    setDoc(userDoc('candidaturas', id), dados).catch(recusou)
  }, [commit, recusou])

  const atualizarCandidatura = useCallback(
    (id, patch) => {
      const existia = sRef.current.candidaturas[id]
      const antes = existia || { id, estado: 'por-enviar' }
      let dados = { ...antes, ...patch, id, ts: Date.now() }
      let tipo = null
      if (patch.estado && patch.estado !== antes.estado) {
        const ep = aplicarEtapa(antes, patch.estado, POR)
        if (patch.dataEnvio) delete ep.dataEnvio
        dados = { ...dados, ...ep }
        if (foiEnviada(dados) && !dados.dataEnvio) dados.dataEnvio = hojeISO()
        if (foiEnviada(dados) && !dados.seguimento) dados.seguimento = somarDias(dados.dataEnvio, 8)
        tipo = patch.estado === 'enviada' && foiEnviada(antes) ? 'fase' : TIPO_EVENTO[patch.estado] || 'fase'
      }
      if (patch.seguimentoEnviado && !antes.seguimentoEnviado) tipo = 'seguimento'
      commit((st) => ({ ...st, candidaturas: { ...st.candidaturas, [id]: dados } }))
      escrever('candidaturas', id, dados)
      if (tipo) {
        const ev = registarEvento(tipo, id)
        if (ADMIN) return ev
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
      const antes = sRef.current.textos[id]?.ficheiros || {}
      const dados = { id: Number(id), ficheiros: { ...antes, ...ficheiros }, ts: Date.now() }
      commit((st) => ({ ...st, textos: { ...st.textos, [id]: dados } }))
      escrever('textos', id, dados)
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

    // «Sem ligação» só aparece quando não há mesmo rede ou quando o servidor não responde em 8 segundos.
    const esperarServidor = () => {
      clearTimeout(relogio)
      relogio = setTimeout(() => !cancel && setEstado((e) => (e === 'sincronizado' ? e : 'offline')), 8000)
    }
    const doServidor = () => { clearTimeout(relogio); setEstado('sincronizado') }
    const semRede = () => { clearTimeout(relogio); setEstado('offline') }
    // Com rede mas sem confirmação (por exemplo, quota do Firestore esgotada), ao fim de 10 segundos o site di-lo.
    const pendentes = {}
    let relogioEnvio = null
    const verEnvio = (nome, falta) => {
      pendentes[nome] = falta
      if (!Object.values(pendentes).some(Boolean)) { clearTimeout(relogioEnvio); relogioEnvio = null; setPorConfirmar(false) }
      else if (!relogioEnvio) relogioEnvio = setTimeout(() => !cancel && setPorConfirmar(true), 10000)
    }
    const voltouRede = () => {
      setEstado((e) => (e === 'sincronizado' ? e : 'a ligar'))
      esperarServidor()
      if (!cancel && authRef.current !== 'ok') setTentativa((n) => n + 1)
    }

    /**
     * Ouve uma coleção. `includeMetadataChanges` é essencial: quando o que está guardado neste dispositivo já é igual
     * ao do servidor, o Firestore só avisa por aí que a ligação se fez. Sem isto, o site dizia «Offline» com rede.
     */
    const ouvir = (nome, aplicar) => {
      const un = onSnapshot(
        userCol(nome),
        { includeMetadataChanges: true },
        (snap) => {
          if (cancel) return
          const cache = snap.metadata.fromCache
          verEnvio(nome, snap.metadata.hasPendingWrites)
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
        },
        (e) => { if (e?.code === 'permission-denied' && authRef.current === 'ok') recusou(e); else setEstado('offline') },
      )
      cancelar.push(un)
    }

    // Coleções com um registo por vaga: junta, tira o que foi apagado noutro sítio e envia o que falta.
    const ouvirRegistos = (nome, { reenviar, juntarCom = juntar }) => ouvir(nome, (remoto, cache, certos) => {
      commit((st) => {
        const confirmadas = st.confirmadas?.[nome] || {}
        const juntos = juntarCom(st[nome], remoto, { confirmadas, doServidor: !cache })
        const mesmos = cache || (Object.keys(certos).length === Object.keys(confirmadas).length && Object.keys(certos).every((id) => confirmadas[id]))
        if (juntos === st[nome] && mesmos) return st
        return { ...st, [nome]: juntos, confirmadas: mesmos ? st.confirmadas : { ...st.confirmadas, [nome]: certos } }
      })
      if (!cache && reenviar) escreverLista(nome, porEnviar(sRef.current[nome], remoto, { nome, enviados: enviados.current }))
    })

    entrar().then((r) => {
      if (cancel) return
      authRef.current = r
      setAuth(r)
      if (r !== 'ok') { semRede(); return }
      ouvirRegistos('decisoes', { reenviar: true })
      ouvirRegistos('candidaturas', { reenviar: true })
      ouvirRegistos('textos', { reenviar: false })
      ouvir('conquistas', (remoto) => commit((st) => (Object.keys(remoto).every((k) => st.conquistas[k]) ? st : { ...st, conquistas: { ...remoto, ...st.conquistas } })))
      ouvirRegistos('eventos', { reenviar: false, juntarCom: juntarEventos })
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
          if (!snap.metadata.fromCache && snap.empty && !semeado && ADMIN) {
            semeado = true
            semearVagas()
          }
        },
        () => {},
      )
      cancelar.push(unV)
    })

    esperarServidor()
    window.addEventListener('online', voltouRede)
    window.addEventListener('offline', semRede)
    return () => {
      cancel = true
      clearTimeout(relogio)
      clearTimeout(relogioEnvio)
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

  // Só usado no perfil de teste: apaga tudo o que está guardado para este utilizador.
  const limparTudo = useCallback(async () => {
    try {
      for (const nome of ['decisoes', 'candidaturas', 'eventos', 'conquistas', 'textos']) {
        const snap = await getDocs(userCol(nome))
        for (let i = 0; i < snap.docs.length; i += 400) {
          const lote = writeBatch(db)
          snap.docs.slice(i, i + 400).forEach((d) => lote.delete(d.ref))
          await lote.commit()
        }
      }
    } catch {
      /* sem ligação: apaga só o local */
    }
    pilha.current = []
    guardarPilha([])
    sRef.current = VAZIO
    setS(VAZIO)
    guardarLocal(VAZIO)
    toast('Dados de teste apagados.')
  }, [toast])

  // Volta a pôr todas as vagas por decidir. O aviso deixa repor tudo como estava.
  const reiniciar = useCallback(() => {
    const antes = Object.values(sRef.current.decisoes).filter((d) => d.estado === 'like' || d.estado === 'pass')
    if (!antes.length) return
    const gravar = (lista) => {
      commit((st) => ({ ...st, decisoes: { ...st.decisoes, ...Object.fromEntries(lista.map((d) => [d.id, d])) } }))
      escreverLista('decisoes', lista)
    }
    const ts = Date.now()
    gravar(antes.map((d) => ({ id: Number(d.id), estado: 'none', star: false, ts })))
    pilha.current = []
    guardarPilha([])
    toast('Baralho reposto. As candidaturas mantêm-se.', 'normal', {
      nome: 'Desfazer',
      fazer: () => { const agora = Date.now(); gravar(antes.map((d) => ({ ...d, ts: agora }))); toast('Decisões repostas.') },
    })
  }, [commit, escreverLista, toast])

  const valor = {
    s, vagas, vagasTodas, vagasPorId, stats, toasts, auth,
    estado: estado === 'sincronizado' && porConfirmar ? 'por enviar' : estado,
    vagasProntas: vagasDoServidor,
    decidir, reporDecisao, atualizarCandidatura, reporCandidatura, retirarEvento, apagarCandidatura, guardarTextos, guardarVaga, guardarVagas, removerVaga, proximoIdVaga, desfazerUltima, semearVagas, reiniciar, limparTudo, toast,
    dispensarToast: (id) => setToasts((t) => t.filter((x) => x.id !== id)),
  }
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}
