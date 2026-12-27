import { diasAte, diasPassados, estaAberta, hojeISO } from './format'
import { diasDesde, emCurso, ETAPA } from './pipeline'

/** Dias sem resposta a partir dos quais se propõe encerrar a candidatura em vez de insistir. */
export const SILENCIO = 45
/** Dias que uma vaga de que se gostou pode esperar antes de aparecer nos próximos passos. */
const PARADA = 3
/** Uma vaga com prazo a menos destes dias já é urgente. */
const PRAZO = 14

export const dataDiaMes = (iso) => (iso ? iso.split('-').reverse().slice(0, 2).join('-') : '')
const dias = (n) => `${n} ${n === 1 ? 'dia' : 'dias'}`

/**
 * As vagas em acompanhamento: as de que se gostou e as que já têm um processo a andar. Um registo «por candidatar» só
 * conta com o gosto: guarda notas e a hora a que se abriu a página, e não pode trazer de volta uma vaga que se passou.
 */
export function linhasDe({ decisoes, candidaturas }, vagasPorId) {
  const linhas = new Map()
  const add = (id) => {
    const v = vagasPorId[id]
    if (!v || linhas.has(v.id)) return
    const c = candidaturas[v.id]
    const estado = c?.estado && ETAPA[c.estado] ? c.estado : 'por-enviar'
    const d = decisoes[v.id]
    const gostou = d?.estado === 'like'
    if (gostou || estado !== 'por-enviar') linhas.set(v.id, { v, c, estado, gostouEm: gostou ? d.ts : null })
  }
  Object.values(decisoes).filter((d) => d.estado === 'like').forEach((d) => add(d.id))
  Object.keys(candidaturas).forEach(add)
  return [...linhas.values()]
}

/** O que esta candidatura pede agora, do mais para o menos urgente. */
function doProcesso({ v, c, estado, gostouEm }, hoje) {
  const out = []
  if (c?.dataEntrevista && c.dataEntrevista >= hoje && ['entrevista', 'final'].includes(estado)) {
    const d = -diasDesde(c.dataEntrevista)
    out.push({ tipo: 'entrevista', dias: d, urg: 1000 - d, tom: 'forte', texto: d <= 0 ? 'Entrevista hoje' : d === 1 ? 'Entrevista amanhã' : `Entrevista em ${dias(d)} (${dataDiaMes(c.dataEntrevista)})` })
  }
  if (['por-enviar', 'em-preparacao'].includes(estado) && estaAberta(v)) {
    if (c?.abriuEm > 0) {
      const d = diasPassados(c.abriuEm)
      out.push({ tipo: 'abriu', dias: d, urg: 950, tom: 'forte', texto: `Página aberta ${d <= 0 ? 'hoje' : d === 1 ? 'ontem' : `há ${dias(d)}`}. Foi enviada?` })
    }
    const d = diasAte(v.deadline)
    if (d != null && d <= PRAZO) out.push({ tipo: 'prazo', dias: d, urg: 900 - d, tom: d <= 5 ? 'atraso' : 'breve', texto: d === 0 ? 'Prazo termina hoje' : d === 1 ? 'Prazo termina amanhã' : `Prazo termina em ${dias(d)}` })
    // Sem prazo indicado nada avisava, e a maior parte das vagas de que se gostou fechou sem ninguém se candidatar.
    const p = gostouEm ? diasPassados(gostouEm) : 0
    if (d == null && p >= PARADA) out.push({ tipo: 'parada', dias: p, urg: 300 + Math.min(p, 90), tom: 'breve', texto: `Por enviar há ${dias(p)}, sem prazo indicado` })
  }
  if (c && emCurso(c) && ['enviada', 'em-analise'].includes(estado)) {
    const atraso = c.seguimento ? diasDesde(c.seguimento) : null // negativo: ainda não chegou o dia
    const passaram = diasDesde(c.dataEnvio)
    const calada = c.seguimentoEnviado
      ? (c.seguimentoEm ? diasDesde(c.seguimentoEm) > 14 : passaram > 21)
      : passaram >= SILENCIO || (atraso == null && passaram > 21)
    if (calada && !(atraso < 0)) {
      out.push({ tipo: 'silencio', dias: passaram, urg: 100 + Math.min(passaram, 99), tom: 'breve', texto: `${estado === 'em-analise' ? 'Sem novidades' : 'Sem resposta'} há ${dias(passaram)}` })
    } else if (!c.seguimentoEnviado && atraso != null && atraso >= -3) {
      out.push({ tipo: 'seguimento', dias: atraso, urg: atraso > 0 ? 500 + Math.min(atraso, 300) : 400 + atraso, tom: atraso > 0 ? 'atraso' : 'breve', texto: atraso > 0 ? `Seguimento em atraso há ${dias(atraso)}` : atraso === 0 ? 'Seguimento para hoje' : `Seguimento a ${dataDiaMes(c.seguimento)}` })
    }
  }
  return out.sort((a, b) => b.urg - a.urg)
}

/** Uma linha por vaga, com o que é mais urgente: entrevistas, envios por confirmar, prazos, seguimentos, vagas paradas e silêncios. */
export function proximosPassos(linhas, hoje = hojeISO()) {
  return linhas
    .map((l) => { const [p] = doProcesso(l, hoje); return p ? { k: `${p.tipo}-${l.v.id}`, v: l.v, ...p } : null })
    .filter(Boolean)
    .sort((a, b) => b.urg - a.urg)
}
