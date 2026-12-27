import { diasAte, diasPassados, estaAberta } from './format'
import { simples } from './procura'

export const RHO = 0.5

/** Probabilidade de pelo menos uma oferta, com correlação rho entre candidaturas. */
export function pAlgumaOferta(ps, rho = RHO) {
  if (!ps.length) return 0
  const soma = ps.reduce((a, p) => a + Math.log(1 - Math.min(p, 0.999)), 0)
  return 1 - Math.exp((1 - rho) * soma)
}

export const PESOS = [
  { chave: 'fIdioma', nome: 'Idioma', peso: 0.3, texto: 'A tua proficiência na língua-chave da vaga, pesada pela exigência.' },
  { chave: 'fExperiencia', nome: 'Experiência', peso: 0.3, texto: 'O que a vaga pede de experiência prévia face ao teu CV.' },
  { chave: 'fElegibilidade', nome: 'Elegibilidade', peso: 0.25, texto: 'Se aceita recém-licenciadas ou exige estar inscrita.' },
  { chave: 'fPerfil', nome: 'Perfil e skills', peso: 0.15, texto: 'Excel, Python e liderança face ao que a vaga pede.' },
]

export const TAXAS_BASE = [
  ['Muito alta', 0.01],
  ['Alta', 0.03],
  ['Média-alta', 0.08],
  ['Média', 0.12],
]

const fraseDoPrazo = (dias) => (dias === 0 ? 'o prazo termina hoje' : dias === 1 ? 'o prazo termina amanhã' : `o prazo termina em ${dias} dias`)

/** Ordena as vagas gostadas: primeiro as que ainda se podem enviar, dentro delas as marcadas como prioridade, e depois urgência × valor esperado. */
export function recomendar(vagas) {
  return vagas
    .map((v) => {
      const dias = diasAte(v.deadline)
      const ativa = estaAberta(v)
      const valor = (v.pEfetiva ?? v.prob ?? 0) * ((v.fit ?? 3) / 5)
      let urgencia = 1
      if (dias != null && dias >= 0) urgencia = dias <= 7 ? 2 : dias <= 21 ? 1.5 : 1.15
      const razoes = []
      if (v.star) razoes.push('a marcaste como prioridade')
      if (dias != null && dias >= 0 && dias <= 21) razoes.push(fraseDoPrazo(dias))
      const parada = v.gostouEm ? diasPassados(v.gostouEm) : 0
      if (dias == null && parada >= 14) razoes.push(`está na tua lista há ${parada} dias, sem prazo indicado`)
      if ((v.fit ?? 0) >= 4.5) razoes.push('está no topo do teu interesse em private equity e finanças')
      if (v.chance === 'Boa') razoes.push('tem das melhores probabilidades da tua lista')
      if (v.qualidade === 'Verificada na página') razoes.push('a vaga foi verificada na página da empresa')
      if (v.lingua === 'PT') razoes.push('é em português, sem barreira de língua')
      return { v, dias, ativa, score: ativa ? valor * urgencia * (v.tipoEmpresa === 'Via de acesso' ? 0.5 : 1) : -1, razoes }
    })
    .sort((a, b) => b.ativa - a.ativa || (a.ativa ? !!b.v.star - !!a.v.star : 0) || b.score - a.score)
}

// Famílias de áreas, pela ordem em que se testam (sobre o texto sem acentos). A última apanha o resto.
export const FAMILIAS = [
  ['Private equity e VC', /private (equity|debt)|venture|capital de risco|\bpe\b|fund finance|\bfundos\b|investment team/],
  ['Banca de investimento e M&A', /\bib\b|m&a|fusoes|corporate finance|banca de investimento|transacoes|advisory/],
  ['Mercados e gestão de ativos', /capital markets|\basset|\bativos\b|quant|mercados|research|\besg\b|investimentos?\b|trading|bolsa/],
  ['Consultoria e auditoria', /consultoria|auditoria|big 4/],
  ['Finanças e contabilidade', /controlo de (gestao|custos)|controlling|fp&a|contabil|tesour|fiscal|contas a pagar|^(?!.*(risco|credito|compliance|banca|seguros|instituicao)).*financ/],
  ['Banca, risco e compliance', /banca|banking|bancari|risco|credito|seguros|compliance|\bkyc\b|\baml\b|regula|instituicao financeira/],
  ['Estratégia, operações e programas', /.*/],
]
export const familiaDe = (area) => { const t = simples(area); return FAMILIAS.find(([, re]) => re.test(t))[0] }
