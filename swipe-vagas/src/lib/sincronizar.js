// Regras de junção entre o que está neste dispositivo e o que vem do Firestore. Puro e sem efeitos.

const ordenado = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, ordenado(x[k])])) : Array.isArray(x) ? x.map(ordenado) : x)
export const iguais = (a, b) => a === b || JSON.stringify(ordenado(a)) === JSON.stringify(ordenado(b))

/**
 * Hora de uma alteração: sempre depois da que substitui. Com o relógio de um dispositivo adiantado, a decisão nova
 * ficava com uma hora «mais antiga» e o outro dispositivo voltava a pôr a decisão velha.
 */
export const horaSeguinte = (antes, agora = Date.now()) => Math.max(agora, (antes?.ts ?? 0) + 1)

// ---- candidaturas: junção campo a campo ----
// Duas pessoas mexem no mesmo registo (ela escreve uma nota, o Francisco muda a fase). `campos` guarda a hora de cada
// campo alterado: `_` é a hora de todos os outros e `_ts` a do registo a que estas horas dizem respeito.

/** As horas só valem se forem deste registo: um script que grave sem `campos` conta como alteração do registo inteiro. */
const temHoras = (r) => !!r?.campos && r.campos._ts === r.ts
const horas = (r) => (temHoras(r) ? r.campos : { _: r?.ts ?? 0 })
const horaDoCampo = (h, k) => Math.max(h[k] ?? 0, h._ ?? 0)
const semHoras = ({ ts: _t, campos: _c, ...resto }) => resto

/** Aplica alterações a um registo. Devolve o registo completo e só o que mudou, que é o que se envia. */
export function alterar(antes, mudancas, ts) {
  const novas = Object.fromEntries(Object.entries(mudancas).filter(([k, v]) => v !== undefined && k !== 'ts' && k !== 'campos' && !iguais(v, antes?.[k])))
  const mudaram = { ...Object.fromEntries(Object.keys(novas).map((k) => [k, ts])), _ts: ts }
  const id = mudancas.id ?? antes?.id
  return {
    dados: { ...antes, ...novas, id, ts, campos: { ...horas(antes), ...mudaram } },
    patch: { ...novas, id, ts, campos: temHoras(antes) ? mudaram : { ...horas(antes), ...mudaram } },
  }
}

/** Registo completo que substitui o que houver, também nos campos que deixou de ter. */
export const substituir = (registo, ts) => ({ ...semHoras(registo), ts, campos: { _: ts, _ts: ts } })

/** Junta duas versões da mesma candidatura: em cada campo fica a alteração mais recente (em empate, a do servidor). */
export function fundir(local, remoto) {
  const hl = horas(local)
  const hr = horas(remoto)
  const junto = {}
  const h = { _: Math.max(hl._ ?? 0, hr._ ?? 0) }
  for (const k of new Set([...Object.keys(semHoras(local)), ...Object.keys(semHoras(remoto))])) {
    const tl = horaDoCampo(hl, k)
    const tr = horaDoCampo(hr, k)
    const [ganha, outro] = tl > tr ? [local, remoto] : [remoto, local]
    // Um campo em falta só conta como retirado se o registo tiver horas por campo; nos antigos pode apenas não o conhecer.
    const v = ganha[k] === undefined && !temHoras(ganha) ? outro[k] : ganha[k]
    if (v !== undefined) junto[k] = v
    if (Math.max(tl, tr) > h._) h[k] = Math.max(tl, tr)
  }
  if (iguais(junto, semHoras(remoto))) return iguais(local, remoto) ? local : remoto
  const tl = local.ts ?? 0
  const tr = remoto.ts ?? 0
  if (tl > tr && iguais(junto, semHoras(local))) return local
  // Nenhum dos lados tinha tudo: hora nova, para o resultado seguir para o servidor.
  const ts = Math.max(tl, tr) + 1
  return { ...junto, ts, campos: { ...h, _ts: ts } }
}

/**
 * Desapareceu do servidor, de uma vez, mais de metade do que lá estava? O site nunca apaga assim. É um acidente, ou alguém
 * de fora: cada dispositivo guarda a sua cópia e volta a enviá-la, em vez de a apagar também.
 */
export const apagao = (emFalta, confirmadas) => emFalta >= 5 && emFalta > Object.keys(confirmadas).length / 2

/**
 * Junta duas coleções por id, ficando com o registo mais recente (em empate de hora, ganha o servidor).
 * `confirmadas` são os ids que o servidor já teve: se um deles deixou de lá estar, foi apagado noutro sítio e
 * sai daqui também. Sem isso, uma candidatura apagada voltava a aparecer.
 * `fundir` junta dois registos com o mesmo id campo a campo, em vez de escolher um deles.
 * `repor` liga a proteção contra apagões (ver `apagao`).
 * Devolve o próprio objeto local quando nada mudou, para não redesenhar o site à toa.
 */
export function juntar(local, remoto, { confirmadas = {}, doServidor = false, repor = false, fundir: juntarDois } = {}) {
  const out = { ...local }
  let mudou = false
  for (const [id, r] of Object.entries(remoto)) {
    const l = out[id]
    if (l && juntarDois) {
      const x = juntarDois(l, r)
      if (x !== l) { out[id] = x; mudou = true }
      continue
    }
    const tl = l?.ts ?? 0
    const tr = r.ts ?? 0
    if (!l || tr > tl || (tr === tl && !iguais(l, r))) { out[id] = r; mudou = true }
  }
  if (doServidor) {
    const emFalta = Object.keys(out).filter((id) => !(id in remoto) && confirmadas[id])
    if (!(repor && apagao(emFalta.length, confirmadas))) for (const id of emFalta) { delete out[id]; mudou = true }
  }
  return mudou ? out : local
}

/**
 * Um registo apagado aqui há instantes ainda pode chegar do Firestore, porque a gravação anterior vinha a caminho.
 * `apagados` guarda a hora em que cada um foi apagado: o que for mais antigo do que isso é eco e ignora-se.
 */
export const eEco = (apagados, chave, registo) => (apagados[chave] ?? -1) >= (registo?.ts ?? 0)

/**
 * Registos que só existem aqui, ou que aqui são mais recentes: faltam enviar.
 * `enviados` («coleção/id»: hora) são os que já seguiram nesta visita. O Firestore avisa depois de cada gravação, e sem
 * esta marca cada aviso reenviava tudo o que ainda estava na fila: 160 decisões davam quase 13 mil gravações.
 */
export const porEnviar = (local, remoto, { nome = '', enviados = {} } = {}) =>
  Object.entries(local)
    .filter(([id, d]) => (!remoto[id] || (remoto[id].ts ?? 0) < (d.ts ?? 0)) && (enviados[`${nome}/${id}`] ?? -1) < (d.ts ?? 0))
    .map(([, d]) => d)

/** Decisão a repor quando se desfaz: a anterior, se havia, ou «sem decisão». */
export const decisaoAnterior = (id, antes, ts) =>
  antes && (antes.estado === 'like' || antes.estado === 'pass')
    ? { id, estado: antes.estado, star: !!antes.star, ts }
    : { id, estado: 'none', star: false, ts }

/**
 * O que está guardado no browser pode vir estragado (escrita a meio, versão antiga, extensão).
 * Aproveita o que tem a forma certa e ignora o resto: o servidor repõe o que faltar.
 */
export function estadoValido(bruto, vazio) {
  const obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x)
  if (!obj(bruto)) return vazio
  const limpo = { ...vazio }
  for (const [k, v] of Object.entries(vazio)) {
    if (Array.isArray(v)) { if (Array.isArray(bruto[k])) limpo[k] = bruto[k].filter(obj) }
    else if (obj(bruto[k])) limpo[k] = k === 'confirmadas' ? bruto[k] : Object.fromEntries(Object.entries(bruto[k]).filter(([, r]) => obj(r)))
  }
  return limpo
}

export const chaveEvento = (e) => `${e.ts}_${e.id}_${e.tipo}`

/** Eventos que só existem aqui: o servidor recusou-os, ou a página fechou antes de seguirem. */
export function eventosPorEnviar(locais, remoto, { enviados = {} } = {}) {
  // Compara pelo conteúdo e não pelo nome do documento: os scripts antigos davam outros nomes.
  const la = new Set(Object.values(remoto).map(chaveEvento))
  return locais.filter((e) => !la.has(chaveEvento(e)) && enviados[`eventos/${chaveEvento(e)}`] == null)
}

/** Junta os eventos do servidor aos locais e tira os que o servidor já teve e deixou de ter (desfeitos noutro sítio). */
export function juntarEventos(locais, remoto, { confirmadas = {}, doServidor = false, repor = false } = {}) {
  let ficam = doServidor ? locais.filter((e) => remoto[chaveEvento(e)] || !confirmadas[chaveEvento(e)]) : locais
  if (repor && apagao(locais.length - ficam.length, confirmadas)) ficam = locais
  const ja = new Set(ficam.map(chaveEvento))
  const novos = Object.values(remoto).filter((e) => !ja.has(chaveEvento(e)))
  if (!novos.length && ficam.length === locais.length) return locais
  return [...ficam, ...novos].sort((a, b) => a.ts - b.ts)
}
