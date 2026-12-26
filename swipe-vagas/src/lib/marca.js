import { familiaDe } from './model'

// Matiz (0 a 360) de empresas conhecidas; as outras recebem um matiz estável a partir do nome.
const CONHECIDAS = [
  [/goldman/i, 212], [/blackstone/i, 228], [/bnp/i, 150], [/deloitte/i, 98], [/\bey\b|ernst/i, 50],
  [/kpmg/i, 224], [/pwc|pricewaterhouse/i, 20], [/santander/i, 4], [/caixa/i, 214], [/rothschild/i, 222],
  [/apollo/i, 262], [/lazard/i, 160], [/bcp|millennium/i, 340], [/novo banco/i, 148], [/bpi/i, 24],
  [/carlyle/i, 205], [/ardian/i, 190], [/eurazeo/i, 330], [/accenture/i, 285], [/mckinsey/i, 210],
]

const hash = (t) => [...t].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7)

export const matizEmpresa = (empresa = '') => CONHECIDAS.find(([re]) => re.test(empresa))?.[1] ?? hash(empresa.toLowerCase())

/** Letra grande e iniciais para o monograma da empresa. */
export function iniciais(empresa = '') {
  const palavras = empresa.replace(/\(.*?\)/g, '').split(/[\s/-]+/).filter((p) => /[a-zà-ú0-9]/i.test(p) && !/^(&|and|of|de|da|do|e|the)$/i.test(p))
  const a = palavras[0]?.[0] ?? '?'
  const b = palavras[1]?.[0] ?? ''
  return { letra: a.toUpperCase(), duas: (a + b).toUpperCase() }
}

/** Variáveis CSS para pintar um cartão com a cor da empresa. */
export const estiloEmpresa = (empresa) => ({ '--h': matizEmpresa(empresa) })

// Cor de cada família de área, para categorizar de relance.
const FAMILIA_MATIZ = {
  'Private equity e VC': 262,
  'Banca de investimento e M&A': 214,
  'Mercados e gestão de ativos': 174,
  'Finanças e contabilidade': 88,
  'Banca, risco e compliance': 34,
  'Consultoria e auditoria': 332,
}
// Sem matiz próprio (o grupo «resto»), a etiqueta fica cinzenta em vez de imitar outra família.
export const familiaCorPorNome = (nome) => (FAMILIA_MATIZ[nome] == null ? 'hsl(220 9% 52%)' : `hsl(${FAMILIA_MATIZ[nome]} 68% ${nome === 'Finanças e contabilidade' ? 40 : 52}%)`)
export const familiaCor = (area) => familiaCorPorNome(familiaDe(area))
