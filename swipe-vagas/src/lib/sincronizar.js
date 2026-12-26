// Regras de junção entre o que está neste dispositivo e o que vem do Firestore. Puro e sem efeitos.

const ordenado = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, ordenado(x[k])])) : Array.isArray(x) ? x.map(ordenado) : x)
export const iguais = (a, b) => a === b || JSON.stringify(ordenado(a)) === JSON.stringify(ordenado(b))

/**
 * Junta duas coleções por id, ficando com o registo mais recente (em empate de hora, ganha o servidor).
 * `confirmadas` são os ids que o servidor já teve: se um deles deixou de lá estar, foi apagado noutro sítio e
 * sai daqui também. Sem isso, uma candidatura apagada voltava a aparecer.
 * Devolve o próprio objeto local quando nada mudou, para não redesenhar o site à toa.
 */
export function juntar(local, remoto, { confirmadas = {}, doServidor = false } = {}) {
  const out = { ...local }
  let mudou = false
  for (const [id, r] of Object.entries(remoto)) {
    const l = out[id]
    const tl = l?.ts ?? 0
    const tr = r.ts ?? 0
    if (!l || tr > tl || (tr === tl && !iguais(l, r))) { out[id] = r; mudou = true }
  }
  if (doServidor) {
    for (const id of Object.keys(out)) if (!(id in remoto) && confirmadas[id]) { delete out[id]; mudou = true }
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

/** Junta os eventos do servidor aos locais e tira os que o servidor já teve e deixou de ter (desfeitos noutro sítio). */
export function juntarEventos(locais, remoto, { confirmadas = {}, doServidor = false } = {}) {
  const ficam = doServidor ? locais.filter((e) => remoto[chaveEvento(e)] || !confirmadas[chaveEvento(e)]) : locais
  const ja = new Set(ficam.map(chaveEvento))
  const novos = Object.values(remoto).filter((e) => !ja.has(chaveEvento(e)))
  if (!novos.length && ficam.length === locais.length) return locais
  return [...ficam, ...novos].sort((a, b) => a.ts - b.ts)
}
