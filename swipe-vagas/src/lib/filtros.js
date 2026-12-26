import { diasAte, estaAberta } from './format'
import { FAMILIAS, familiaDe } from './model'
import { nivelPrioridade } from './prioridades'
import { vagaContem } from './procura'

export const FILTROS_INICIAIS = {
  pais: 'todos', // 'todos' | 'Portugal' | 'Estrangeiro' | nome do país
  familia: 'todas',
  veredicto: 'todos',
  incluirInativas: false,
  ordem: 'rank',
  texto: '',
}

export const ORDENS = [
  ['rank', 'Ranking do modelo'],
  ['prob', 'Probabilidade'],
  ['match', 'Match com o CV'],
  ['fit', 'Interesse (PE e finanças)'],
  ['prazo', 'Prazo mais próximo'],
  ['salario', 'Salário bruto estimado'],
]

/** Filtros guardados numa visita anterior podem falar de áreas ou ordens que já não existem: esses voltam ao início. */
export function filtrosValidos(f) {
  const out = { ...FILTROS_INICIAIS, ...f }
  if (out.familia !== 'todas' && !FAMILIAS.some(([n]) => n === out.familia)) out.familia = 'todas'
  if (!ORDENS.some(([k]) => k === out.ordem)) out.ordem = 'rank'
  return out
}

/** Quantos filtros estão a esconder ou a reordenar vagas (a pesquisa não conta). */
export const filtrosAtivos = (f, base = FILTROS_INICIAIS) => Object.keys(base).filter((k) => k !== 'texto' && f[k] !== base[k]).length

export function aplicarFiltros(vagas, f) {
  let out = vagas
  if (!f.incluirInativas) out = out.filter((v) => estaAberta(v))
  if (f.pais === 'Portugal') out = out.filter((v) => v.pais === 'Portugal')
  else if (f.pais === 'Estrangeiro') out = out.filter((v) => v.pais !== 'Portugal')
  else if (f.pais !== 'todos') out = out.filter((v) => v.pais === f.pais)
  if (f.familia !== 'todas') out = out.filter((v) => familiaDe(v.area) === f.familia)
  if (f.veredicto !== 'todos') out = out.filter((v) => v.veredicto === f.veredicto)
  if (f.texto?.trim()) out = out.filter((v) => vagaContem(v, f.texto))
  const cmp = {
    rank: (a, b) => nivelPrioridade(a) - nivelPrioridade(b) || a.rank - b.rank,
    prob: (a, b) => (b.pEfetiva ?? b.prob) - (a.pEfetiva ?? a.prob),
    match: (a, b) => b.match - a.match,
    fit: (a, b) => b.fit - a.fit || a.rank - b.rank,
    prazo: (a, b) => {
      const da = diasAte(a.deadline), db = diasAte(b.deadline)
      const va = da != null && da >= 0 ? da : 1e6, vb = db != null && db >= 0 ? db : 1e6
      return va - vb || a.rank - b.rank
    },
    salario: (a, b) => (b.salMed ?? 0) - (a.salMed ?? 0),
  }[ORDENS.some(([k]) => k === f.ordem) ? f.ordem : 'rank']
  return [...out].sort(cmp)
}

export const paisesDe = (vagas) =>
  [...new Set(vagas.map((v) => v.pais).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt'))
