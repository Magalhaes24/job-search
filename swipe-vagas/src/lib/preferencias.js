import { familiaDe } from './model'
import { nivelPrioridade } from './prioridades'

/**
 * Aprende o que a Chancha gosta a partir dos swipes (gosto / passo), atributo a atributo,
 * e usa isso para reordenar as vagas por decidir. Puro e sem efeitos: não escreve em lado nenhum.
 *
 * Para cada valor de um atributo (ex.: país = França) estima-se a taxa de gostos com
 * suavização bayesiana em direção à taxa global: poucos swipes ⇒ fica perto da média.
 * A afinidade de uma vaga é a média (pesada por atributo) dos "lifts" em log-odds,
 * atenuada pela confiança global (poucos swipes totais ⇒ quase não mexe na ordem).
 */

export const K_SUAVIZACAO = 3 // "swipes fantasma" a favor da taxa global
export const N_CONFIANCA = 15 // swipes totais para a confiança chegar a 50%
export const FORCA = 1.2 // quanto a afinidade pode mexer na ordem (log-escala)
export const PESO_ESTRELA = 1.5

const norm = (s) => String(s || '').toLowerCase().replace(/\s*\(.*?\)/g, '').replace(/\s+/g, ' ').trim()
const vazio = (s) => !s || /^n[aã]o indicado|^depende|^—$/i.test(String(s).trim())

/** Dimensões aprendidas: nome legível, peso e extrator do valor. */
export const DIMENSOES = [
  { chave: 'area', nome: 'área', peso: 1, valor: (v) => (vazio(v.area) ? null : norm(v.area)), rotulo: (v) => v.area },
  { chave: 'familia', nome: 'família de áreas', peso: 0.6, valor: (v) => (vazio(v.area) ? null : familiaDe(v.area)), rotulo: (v) => familiaDe(v.area) },
  { chave: 'tipoEmpresa', nome: 'tipo de empresa', peso: 0.8, valor: (v) => (vazio(v.tipoEmpresa) ? null : norm(v.tipoEmpresa)), rotulo: (v) => v.tipoEmpresa },
  { chave: 'pais', nome: 'país', peso: 0.9, valor: (v) => (vazio(v.pais) ? null : norm(v.pais)), rotulo: (v) => v.pais },
  { chave: 'cidade', nome: 'cidade', peso: 0.5, valor: (v) => (vazio(v.cidade) ? null : norm(v.cidade)), rotulo: (v) => v.cidade },
  { chave: 'modalidade', nome: 'modalidade', peso: 0.3, valor: (v) => (vazio(v.modalidade) ? null : norm(v.modalidade)), rotulo: (v) => v.modalidade },
  { chave: 'dificuldade', nome: 'nível de dificuldade', peso: 0.5, valor: (v) => (vazio(v.dificuldade) ? null : norm(v.dificuldade)), rotulo: (v) => v.dificuldade },
]

const logit = (p) => Math.log(p / (1 - p))
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))

/** Sinal de um swipe: +1 (+0,5 se prioridade), -1 para passo, null se sem decisão. */
function pesoGosto(d) {
  if (!d) return null
  if (d.estado === 'like') return d.star ? PESO_ESTRELA : 1
  if (d.estado === 'pass') return 0
  return null
}

/**
 * @param vagas     lista de vagas
 * @param decisoes  mapa id -> { estado: 'like'|'pass'|'none', star }
 * @returns modelo { n, taxa, conf, tabela } ; tabela[dim][valor] = { gosto, total, taxa, lift }
 */
export function aprender(vagas, decisoes = {}) {
  const tabela = Object.fromEntries(DIMENSOES.map((d) => [d.chave, {}]))
  let gostos = 0
  let n = 0
  for (const v of vagas) {
    const g = pesoGosto(decisoes[v.id])
    if (g == null) continue
    n += 1
    gostos += Math.min(g, 1) // a estrela conta como gosto pleno na taxa global
    for (const d of DIMENSOES) {
      const x = d.valor(v)
      if (x == null) continue
      const c = (tabela[d.chave][x] ||= { gosto: 0, total: 0 })
      c.gosto += g
      c.total += 1
    }
  }
  const taxa = (gostos + 1) / (n + 2) // Laplace: nunca 0 nem 1
  const base = logit(taxa)
  for (const d of DIMENSOES) {
    for (const c of Object.values(tabela[d.chave])) {
      c.taxa = (Math.min(c.gosto, c.total) + K_SUAVIZACAO * taxa) / (c.total + K_SUAVIZACAO)
      c.lift = logit(clamp(c.taxa, 0.02, 0.98)) - base
    }
  }
  return { n, taxa, conf: n / (n + N_CONFIANCA), tabela }
}

/**
 * Afinidade de uma vaga com o gosto aprendido: [-1, 1], mais os motivos (atributos que mais pesam).
 */
export function afinidade(modelo, v) {
  let soma = 0
  let pesos = 0
  const contribs = []
  for (const d of DIMENSOES) {
    const x = d.valor(v)
    const c = x != null ? modelo.tabela[d.chave][x] : null
    if (!c) continue
    soma += d.peso * c.lift
    pesos += d.peso
    contribs.push({ dim: d.nome, valor: d.rotulo(v), efeito: d.peso * c.lift * (c.total / (c.total + K_SUAVIZACAO)), gosto: Math.round(Math.min(c.gosto, c.total)), total: c.total })
  }
  const media = pesos ? soma / pesos : 0
  const valor = Math.tanh(media * modelo.conf)
  return { valor, contribs: contribs.sort((a, b) => Math.abs(b.efeito) - Math.abs(a.efeito)) }
}

/** Frase curta com o motivo da posição na fila. Vazia se ainda não há dados suficientes. */
export function explicar(modelo, af) {
  if (modelo.n < 5) return 'Decide mais algumas vagas para a ordem se ajustar ao teu gosto.'
  const fortes = af.contribs.filter((c) => Math.abs(c.efeito) >= 0.25 && c.total >= 2).slice(0, 2)
  if (!fortes.length || Math.abs(af.valor) < 0.08) return 'O que já decidiste não pesa nem a favor nem contra; conta a probabilidade e o interesse.'
  const partes = fortes.map((c) => `${c.gosto} das ${c.total} com ${c.dim} «${c.valor}»`)
  return `${af.valor > 0 ? 'Mais acima' : 'Mais abaixo'} na fila: gostaste de ${partes.join(' e de ')}.`
}

/** Valor base: probabilidade efetiva × interesse, como no modelo original. */
export const valorBase = (v) => (v.pEfetiva ?? v.prob ?? 0) * ((v.fit ?? 3) / 5)

/**
 * Ordena por valorBase × exp(FORÇA × afinidade). Devolve [{ v, score, afinidade, motivo }].
 * Sem swipes a ordem é a do modelo base (rank). Os empates desfazem-se pelo rank original.
 */
export function ordenarPorGosto(vagas, decisoes, modelo = aprender(vagas, decisoes)) {
  const semDados = modelo.n === 0
  return vagas
    .map((v) => {
      const af = afinidade(modelo, v)
      return { v, afinidade: af.valor, score: valorBase(v) * Math.exp(FORCA * af.valor), motivo: explicar(modelo, af) }
    })
    .sort((a, b) => nivelPrioridade(a.v) - nivelPrioridade(b.v) || (semDados ? 0 : b.score - a.score) || (a.v.rank ?? 1e9) - (b.v.rank ?? 1e9))
}
