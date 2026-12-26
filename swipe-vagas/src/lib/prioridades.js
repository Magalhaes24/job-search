// Prioridades da Chancha para a ordem das vagas: primeiro onde quer viver (Cascais, Marginal, Lisboa),
// depois o resto de Portugal, depois o estrangeiro; dentro de cada sítio, private equity e finanças primeiro.
// Muda aqui se as prioridades mudarem.

import { simples } from './procura'

// Os textos comparam-se sem acentos: «Finanças» e «financas» são a mesma coisa.
const CASCAIS_MARGINAL = /(cascais|estoril|carcavelos|parede|paco de arcos|oeiras|alges|linda-a-velha|cruz quebrada|porto salvo|taguspark|lagoas park|belem)/i
const GRANDE_LISBOA = /(lisboa|lisbon|amadora|sintra|loures|odivelas|almada|seixal|barreiro|carnaxide)/i
const PE_VC = /(private equity|venture|\bvc\b|capital de risco|m&a|fusoes|corporate finance|investment (analyst|team|management)|fundo|fund\b|buy-?out)/i
const FINANCAS = /(financ|finance|banc|bank|mercado|market|auditoria|audit|seguros|insurance|risco|risk|trading|asset|wealth|compliance|controlo|controlling|fp&a|treasury|tesouraria|pagamentos|payments|contab|trainee|graduate)/i

const norm = simples

/** 0 = Cascais e Marginal, 1 = Lisboa e arredores, 2 = resto de Portugal, 3 = estrangeiro. */
export function nivelLocal(v) {
  const sitio = norm(v.cidade)
  if (norm(v.pais) !== 'portugal') return 3
  if (CASCAIS_MARGINAL.test(sitio)) return 0
  if (GRANDE_LISBOA.test(sitio)) return 1
  return 2
}

/** 0 = private equity e venture capital, 1 = outras finanças, 2 = o resto. */
export function nivelArea(v) {
  const t = `${norm(v.area)} ${norm(v.role)} ${norm(v.tipoEmpresa)}`
  if (PE_VC.test(t)) return 0
  if (FINANCAS.test(t)) return 1
  return 2
}

// Ordenar compara cada vaga muitas vezes: o nível guarda-se por vaga para não o recalcular.
const niveis = new WeakMap()

/** Número pequeno é mais prioritário: o local pesa mais do que a área. */
export function nivelPrioridade(v) {
  let n = niveis.get(v)
  if (n === undefined) { n = nivelLocal(v) * 3 + nivelArea(v); niveis.set(v, n) }
  return n
}

export const rotuloLocal = (v) => ['Cascais e Marginal', 'Lisboa', 'Portugal', 'Estrangeiro'][nivelLocal(v)]
