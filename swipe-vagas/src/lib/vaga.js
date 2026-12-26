import { TAXAS_BASE } from './model'
import { normalizarPrazo } from './format'

export const DIFICULDADES = TAXAS_BASE.map(([nome, base]) => ({ nome, base }))
export const VEREDICTOS = ['Prioridade', 'Candidatar (reach)', 'Reserva']
/** Como se lê no ecrã. O valor guardado mantém-se, porque o Excel e os scripts usam-no. */
export const nomeVeredicto = (v) => (v === 'Candidatar (reach)' ? 'Vale a tentativa' : v || '')
export const LINGUAS = ['PT', 'EN', 'FR', 'DE', 'ES', 'IT', 'NL']
export const ESTADOS_VAGA = ['Aberta (prazo definido)', 'Aberta (prazo não indicado)', 'Aberta (rolling)', 'Por confirmar', 'Prazo expirado', 'Monitorizar (não aberta)']

/** Campos que o formulário de admin edita, por ordem e com o tipo de controlo. */
export const CAMPOS_VAGA = [
  { k: 'empresa', nome: 'Empresa', obrig: true },
  { k: 'role', nome: 'Função', obrig: true },
  { k: 'area', nome: 'Área (ex.: Private Equity)' },
  { k: 'tipoEmpresa', nome: 'Tipo de empresa' },
  { k: 'pais', nome: 'País', obrig: true },
  { k: 'cidade', nome: 'Cidade' },
  { k: 'modalidade', nome: 'Modalidade' },
  { k: 'inicio', nome: 'Início' },
  { k: 'duracao', nome: 'Duração' },
  { k: 'deadline', nome: 'Prazo (dd-mm-aaaa)' },
  { k: 'link', nome: 'Link da vaga', tipo: 'url' },
  { k: 'idiomas', nome: 'Idiomas pedidos' },
  { k: 'elegibilidade', nome: 'Elegibilidade' },
  { k: 'descricao', nome: 'Descrição', tipo: 'texto' },
  { k: 'requisitos', nome: 'Requisitos', tipo: 'texto' },
  { k: 'notas', nome: 'Notas e riscos', tipo: 'texto' },
]

const numero = (x, def = null) => {
  if (x === '' || x == null) return def
  const n = typeof x === 'string' ? Number(x.replace(',', '.')) : x
  return Number.isFinite(n) ? n : def
}

const chanceDe = (p) => (p >= 0.08 ? 'Boa' : p >= 0.03 ? 'Média' : 'Baixa')

/** «www.empresa.pt/vaga» passa a https://… para o botão de abrir a vaga funcionar. */
const normalizarLink = (l) => { const t = String(l ?? '').trim(); return /^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(t) ? `https://${t}` : t }

export function resumirTexto(desc, limite = 190) {
  const d = String(desc || '').replace(/\s+/g, ' ').trim()
  if (d.length <= limite) return d
  const corte = d.slice(0, limite)
  const ponto = Math.max(corte.lastIndexOf('. '), corte.lastIndexOf('; '))
  if (ponto > 80) return corte.slice(0, ponto + 1)
  return corte.slice(0, corte.lastIndexOf(' ')).replace(/[,;:]+$/, '') + '…'
}

/**
 * Completa uma vaga criada à mão (ou importada) com os campos calculados que o resto da
 * aplicação espera. Respeita o que já vier preenchido; só estima o que falta.
 * Fórmulas iguais às do modelo: prob = taxa base × (0,4 + 1,2 × match/100), teto de 50%.
 */
export function completarVaga(v) {
  const dif = DIFICULDADES.find((d) => d.nome === v.dificuldade) || DIFICULDADES[1]
  const fit = numero(v.fit, 3)
  const facilidade = numero(v.facilidade, { 'Muito alta': 1, Alta: 2, 'Média-alta': 3.5, Média: 4 }[dif.nome])
  const match = numero(v.match, 50)
  const probBase = numero(v.probBase, dif.base)
  const prob = numero(v.prob, Math.min(0.5, probBase * (0.4 + (1.2 * match) / 100)))
  const pEfetiva = numero(v.pEfetiva, prob)
  const score = numero(v.score, +(0.6 * fit + 0.4 * facilidade).toFixed(1))
  const veredicto = v.veredicto || (score >= 3.5 ? 'Prioridade' : score >= 3 ? 'Candidatar (reach)' : 'Reserva')
  const salMed = numero(v.salMed, numero(v.salMin) != null && numero(v.salMax) != null ? (numero(v.salMin) + numero(v.salMax)) / 2 : null)
  return {
    area: '', tipoEmpresa: '', pais: '', cidade: '', modalidade: '', inicio: '', duracao: '', descricao: '', requisitos: '',
    idiomas: '', elegibilidade: '', deadline: 'Não indicado', salarioIndicado: 'Não indicado', fonteSalario: '',
    porque: '', notas: '', link: '', tipoLink: 'Direto (site/ATS da empresa)', qualidade: 'Por confirmar',
    estado: 'Aberta (prazo não indicado)', lingua: 'EN', fIdioma: 0.5, fExperiencia: 0.5, fElegibilidade: 0.5, fPerfil: 0.5,
    ...v,
    deadline: normalizarPrazo(v.deadline) || 'Não indicado',
    link: normalizarLink(v.link),
    dificuldade: dif.nome,
    fit, facilidade, match, probBase, prob, pEfetiva, score, veredicto, salMed,
    salMin: numero(v.salMin), salMax: numero(v.salMax),
    chance: v.chance && (v.chance !== '—' || v.ativa === 0) ? v.chance : chanceDe(pEfetiva),
    indice: numero(v.indice, pEfetiva * (fit / 5)),
    ativa: v.ativa === 0 || v.ativa === '0' ? 0 : 1,
    rank: numero(v.rank, 5000),
    resumo: v.resumo || resumirTexto(v.descricao),
    id: Number(v.id),
  }
}

const DERIVADOS = ['prob', 'pEfetiva', 'probBase', 'indice', 'chance', 'score', 'veredicto', 'facilidade']

/**
 * Junta alterações a uma vaga já existente. Se mudar a dificuldade, o match ou o interesse,
 * as probabilidades e o veredicto são recalculados em vez de ficarem desatualizados.
 */
export function mesclarVaga(existente, alteracoes) {
  const novo = { ...existente, ...alteracoes }
  const reativada = Number(alteracoes.ativa) === 1 && Number(existente?.ativa) === 0
  const mudou = reativada || ['dificuldade', 'match', 'fit'].some((k) => k in alteracoes && String(alteracoes[k]) !== String(existente?.[k]))
  if (mudou) DERIVADOS.filter((k) => !(k in alteracoes)).forEach((k) => delete novo[k])
  return novo
}
