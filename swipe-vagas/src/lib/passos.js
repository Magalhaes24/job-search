import { diasAte, estaAberta, hojeISO } from './format'
import { diasDesde, emCurso } from './pipeline'

export const dataDiaMes = (iso) => (iso ? iso.split('-').reverse().slice(0, 2).join('-') : '')
const dias = (n) => `${n} ${n === 1 ? 'dia' : 'dias'}`

/** O que esta candidatura pede agora, do mais para o menos urgente. */
function doProcesso({ v, c, estado }, hoje) {
  const out = []
  if (c?.dataEntrevista && c.dataEntrevista >= hoje && ['entrevista', 'final'].includes(estado)) {
    const d = -diasDesde(c.dataEntrevista)
    out.push({ tipo: 'entrevista', urg: 1000 - d, tom: 'forte', texto: d <= 0 ? 'Entrevista hoje' : d === 1 ? 'Entrevista amanhã' : `Entrevista em ${dias(d)} (${dataDiaMes(c.dataEntrevista)})` })
  }
  if (['por-enviar', 'em-preparacao'].includes(estado) && estaAberta(v)) {
    const d = diasAte(v.deadline)
    if (d != null && d <= 14) out.push({ tipo: 'prazo', urg: 900 - d, tom: d <= 5 ? 'atraso' : 'breve', texto: d === 0 ? 'Prazo termina hoje' : d === 1 ? 'Prazo termina amanhã' : `Prazo termina em ${dias(d)}` })
  }
  if (c && emCurso(c) && !c.seguimentoEnviado && c.seguimento && ['enviada', 'em-analise'].includes(estado)) {
    const atraso = diasDesde(c.seguimento)
    if (atraso >= -3) out.push({ tipo: 'seguimento', urg: atraso > 0 ? 500 + Math.min(atraso, 300) : 400 + atraso, tom: atraso > 0 ? 'atraso' : 'breve', texto: atraso > 0 ? `Seguimento em atraso há ${dias(atraso)}` : atraso === 0 ? 'Seguimento para hoje' : `Seguimento a ${dataDiaMes(c.seguimento)}` })
  }
  if (estado === 'enviada' && diasDesde(c?.dataEnvio) > 21) out.push({ tipo: 'sem-resposta', urg: 100, tom: 'breve', texto: `Sem resposta há ${dias(diasDesde(c.dataEnvio))}` })
  return out.sort((a, b) => b.urg - a.urg)
}

/** Uma linha por vaga, com o que é mais urgente: entrevistas, prazos a acabar, seguimentos e silêncios. */
export function proximosPassos(linhas, hoje = hojeISO()) {
  return linhas
    .map((l) => { const [p] = doProcesso(l, hoje); return p ? { k: `${p.tipo}-${l.v.id}`, v: l.v, ...p } : null })
    .filter(Boolean)
    .sort((a, b) => b.urg - a.urg)
}
