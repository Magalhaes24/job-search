import { ETAPAS, ETAPA } from './pipeline'
import { mesclarVaga } from './vaga'

// Mesmos cabeçalhos da folha «Dados completos» do Excel, para os scripts Python continuarem a funcionar.
export const COLUNAS = [
  ['id', 'ID'], ['empresa', 'Empresa'], ['role', 'Role'], ['area', 'Tipo / área'],
  ['tipoEmpresa', 'Tipo de empresa'], ['pais', 'País'], ['cidade', 'Cidade'],
  ['modalidade', 'Modalidade'], ['inicio', 'Início'], ['duracao', 'Duração'],
  ['descricao', 'Descrição (o que vais fazer)'], ['requisitos', 'Requirements'],
  ['idiomas', 'Idiomas'], ['elegibilidade', 'Elegibilidade (estudante / recém-licenciada)'],
  ['deadline', 'Deadline'], ['salarioIndicado', 'Salário indicado na oferta (como indicado)'],
  ['salMin', 'Salário bruto est. mín (€/mês)'], ['salMax', 'Salário bruto est. máx (€/mês)'],
  ['salMed', 'Salário bruto est. médio (€/mês)'], ['fonteSalario', 'Fonte / confiança do salário bruto'],
  ['dificuldade', 'Dificuldade de ser aceite'], ['fit', 'Fit com PE/Finance (1-5)'],
  ['facilidade', 'Facilidade (1-5)'], ['score', 'Score (60% fit + 40% facilidade)'],
  ['lingua', 'Língua-chave'], ['exigLingua', 'Exigência da língua (0-1)'],
  ['fIdioma', 'Idioma (0-1)'], ['fExperiencia', 'Experiência (0-1)'],
  ['fElegibilidade', 'Elegibilidade (0-1)'], ['fPerfil', 'Perfil / skills (0-1)'],
  ['match', 'Match com o CV (0-100)'], ['probBase', 'Prob. base (dificuldade)'],
  ['prob', 'Prob. estimada de aceitação'], ['chance', 'Chance'], ['porque', 'Porquê (CV)'],
  ['estado', 'Estado'], ['veredicto', 'Veredicto'], ['notas', 'Notas / riscos'],
  ['link', 'Link'], ['tipoLink', 'Tipo de link'], ['qualidade', 'Qualidade da informação'],
  ['ativa', 'Ativa'], ['pEfetiva', 'P efetiva'], ['indice', 'Índice (P × interesse)'], ['rank', 'Rank'],
]
const NUMERICOS = new Set(['id', 'salMin', 'salMax', 'salMed', 'fit', 'facilidade', 'score', 'exigLingua', 'fIdioma', 'fExperiencia', 'fElegibilidade', 'fPerfil', 'match', 'probBase', 'prob', 'ativa', 'pEfetiva', 'indice', 'rank'])

const norm = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

// Nomes alternativos aceites ao importar um Excel feito à mão.
const ALIAS = {
  empresa: ['empresa', 'company', 'organizacao'],
  role: ['role', 'funcao', 'cargo', 'posicao', 'titulo', 'title', 'vaga'],
  area: ['area', 'tipo area', 'tipo / area'],
  pais: ['pais', 'country'],
  cidade: ['cidade', 'city', 'local', 'localizacao'],
  link: ['link', 'url', 'ligacao'],
  deadline: ['deadline', 'prazo', 'data limite'],
  descricao: ['descricao', 'description'],
  requisitos: ['requisitos', 'requirements'],
  idiomas: ['idiomas', 'linguas', 'languages'],
  inicio: ['inicio', 'start'],
  duracao: ['duracao', 'duration'],
  notas: ['notas', 'notes'],
  fit: ['fit', 'interesse'],
  match: ['match'],
  dificuldade: ['dificuldade', 'difficulty'],
  lingua: ['lingua', 'lingua chave'],
}
const MAPA_CABECALHO = (() => {
  const m = new Map()
  Object.entries(ALIAS).forEach(([k, nomes]) => nomes.forEach((n) => m.set(norm(n), k)))
  COLUNAS.forEach(([k, h]) => { m.set(norm(h), k); if (!m.has(norm(k))) m.set(norm(k), k) })
  return m
})()

const pad = (n) => String(n).padStart(2, '0')
const dataPT = (d) => `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`
const dataISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

function celula(k, bruto) {
  if (bruto == null || bruto === '') return undefined
  if (bruto instanceof Date) return k === 'deadline' ? dataPT(bruto) : dataPT(bruto)
  if (NUMERICOS.has(k)) {
    const n = Number(String(bruto).replace(',', '.'))
    return Number.isFinite(n) ? n : undefined
  }
  return String(bruto).trim()
}

async function xlsx() {
  return import('xlsx')
}

function larguras(ws, linhas) {
  const n = Math.max(...linhas.map((l) => l.length))
  ws['!cols'] = Array.from({ length: n }, (_, i) => ({ wch: Math.min(48, Math.max(10, ...linhas.slice(0, 60).map((l) => String(l[i] ?? '').length)) + 2) }))
}

function folha(X, linhas) {
  const ws = X.utils.aoa_to_sheet(linhas)
  larguras(ws, linhas)
  return ws
}

export async function exportarExcel({ vagas, s, vagasPorId, so = 'tudo', nome }) {
  const X = await xlsx()
  const wb = X.utils.book_new()
  const hoje = dataPT(new Date())
  // Linha 3 = cabeçalhos, como no Excel original (scripts/export_vagas.py lê a partir daqui).
  const linhasVagas = [
    [`Vagas exportadas do site em ${hoje}`], [],
    COLUNAS.map(([, h]) => h),
    ...vagas.map((v) => COLUNAS.map(([k]) => v[k] ?? '')),
  ]
  X.utils.book_append_sheet(wb, folha(X, linhasVagas), 'Dados completos')

  if (so === 'tudo') {
    const info = (id) => vagasPorId[id] || {}
    const dec = Object.values(s.decisoes).filter((d) => d.estado === 'like' || d.estado === 'pass')
    X.utils.book_append_sheet(wb, folha(X, [
      ['ID', 'Empresa', 'Função', 'País', 'Decisão', 'Prioridade', 'Data'],
      ...dec.map((d) => [d.id, info(d.id).empresa ?? '', info(d.id).role ?? '', info(d.id).pais ?? '', d.estado === 'like' ? 'Gostei' : 'Passei', d.star ? 'Sim' : '', d.ts ? dataPT(new Date(d.ts)) : '']),
    ]), 'Decisões')

    const cands = Object.values(s.candidaturas)
    X.utils.book_append_sheet(wb, folha(X, [
      ['ID', 'Empresa', 'Função', 'Fase', 'Fase mais avançada', 'Enviada a', 'Seguimento', 'Seguimento enviado', 'Data da entrevista', 'Contacto', 'Notas'],
      ...cands.map((c) => [c.id, info(c.id).empresa ?? '', info(c.id).role ?? '', ETAPA[c.estado]?.nome ?? c.estado, ETAPA[c.maxEtapa]?.nome ?? '', c.dataEnvio ?? '', c.seguimento ?? '', c.seguimentoEnviado ? 'Sim' : '', c.dataEntrevista ?? '', c.contacto ?? '', c.nota ?? '']),
    ]), 'Candidaturas')

    const hist = cands.flatMap((c) => (c.historico || []).map((h) => [c.id, info(c.id).empresa ?? '', ETAPA[h.estado]?.nome ?? h.estado, dataPT(new Date(h.ts)), h.por === 'admin' ? 'Francisco' : 'Chancha']))
    X.utils.book_append_sheet(wb, folha(X, [['ID', 'Empresa', 'Fase', 'Data', 'Por'], ...hist]), 'Histórico')
  }
  X.writeFile(wb, nome || `vagas-${dataISO(new Date())}.xlsx`)
}

export async function modeloExcel() {
  const X = await xlsx()
  const wb = X.utils.book_new()
  const cab = ['Empresa', 'Role', 'País', 'Cidade', 'Tipo / área', 'Deadline', 'Link', 'Descrição (o que vais fazer)', 'Requirements', 'Dificuldade de ser aceite', 'Fit com PE/Finance (1-5)', 'Match com o CV (0-100)']
  const ex = ['Exemplo Capital', 'Investment Analyst Intern', 'Portugal', 'Lisboa', 'Private Equity', '30-11-2026', 'https://exemplo.pt/vaga', 'Apoio a análise de oportunidades.', 'Excel; inglês fluente', 'Alta', 4, 60]
  X.utils.book_append_sheet(wb, folha(X, [cab, ex]), 'Vagas')
  X.utils.book_append_sheet(wb, folha(X, [
    ['ID', 'Fase', 'Enviada a', 'Seguimento', 'Data da entrevista', 'Contacto', 'Notas'],
    [1, 'Candidatura feita', '2026-10-20', '2026-10-28', '', '', ''],
  ]), 'Candidaturas')
  X.utils.book_append_sheet(wb, folha(X, [
    ['Dificuldade possível'], ...['Muito alta', 'Alta', 'Média-alta', 'Média'].map((d) => [d]),
    [], ['Fases possíveis'], ...ETAPAS.map((e) => [e.nome]),
  ]), 'Valores aceites')
  X.writeFile(wb, 'modelo-importar-vagas.xlsx')
}

const lerData = (v) => {
  if (!v) return ''
  if (v instanceof Date) return dataISO(v)
  const t = String(v).trim()
  const m = /^(\d{2})-(\d{2})-(\d{4})/.exec(t)
  return m ? `${m[3]}-${m[2]}-${m[1]}` : /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : ''
}

function etapaPorNome(t) {
  const n = norm(t)
  return ETAPAS.find((e) => norm(e.nome) === n || norm(e.curto) === n || e.k === String(t).trim())?.k
}

/** Lê um Excel e devolve as vagas e candidaturas encontradas (sem tocar em nada). */
/** Texto de um CSV com os acentos certos: UTF-8 ou, se não for, o «ANSI» que o Excel em português grava. */
export function textoDoCsv(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { return new TextDecoder('windows-1252').decode(bytes) }
}

export async function lerExcel(ficheiro) {
  const X = await xlsx()
  const bytes = await ficheiro.arrayBuffer()
  const wb = /\.(csv|txt)$/i.test(ficheiro.name || '')
    ? X.read(textoDoCsv(bytes).replace(/^\uFEFF/, ''), { type: 'string', raw: true })
    : X.read(bytes, { type: 'array', cellDates: true })
  const avisos = []
  const nomeFolha = (...nomes) => wb.SheetNames.find((n) => nomes.includes(norm(n)))
  const fv = nomeFolha('dados completos', 'vagas') || wb.SheetNames[0]
  const linhas = X.utils.sheet_to_json(wb.Sheets[fv], { header: 1, defval: '', raw: true })
  const hi = linhas.slice(0, 12).findIndex((l) => {
    const ks = l.map((c) => MAPA_CABECALHO.get(norm(c)))
    return ks.includes('empresa') && ks.includes('role')
  })
  const vagas = []
  if (hi < 0) avisos.push(`Na folha «${fv}» não encontrei os cabeçalhos «Empresa» e «Role».`)
  else {
    const cols = linhas[hi].map((c) => MAPA_CABECALHO.get(norm(c)))
    linhas.slice(hi + 1).forEach((l, i) => {
      if (l.every((c) => c === '' || c == null)) return
      const v = {}
      cols.forEach((k, j) => { if (k) { const x = celula(k, l[j]); if (x !== undefined) v[k] = x } })
      vagas.push({ ...v, _linha: hi + i + 2 })
    })
  }

  const candidaturas = []
  const fc = nomeFolha('candidaturas')
  if (fc) {
    const cl = X.utils.sheet_to_json(wb.Sheets[fc], { header: 1, defval: '', raw: true })
    const cab = (cl[0] || []).map((c) => norm(c))
    const col = (...ns) => cab.findIndex((c) => ns.includes(c))
    const iId = col('id'), iFase = col('fase', 'estado'), iEnv = col('enviada a', 'data envio'), iSeg = col('seguimento')
    const iEnt = col('data da entrevista', 'entrevista'), iCon = col('contacto'), iNot = col('notas')
    if (iId < 0 || iFase < 0) avisos.push('A folha «Candidaturas» precisa das colunas «ID» e «Fase».')
    else cl.slice(1).forEach((l, i) => {
      const id = Number(l[iId])
      if (!id) return
      const estado = etapaPorNome(l[iFase])
      if (!estado) { avisos.push(`Candidaturas, linha ${i + 2}: fase «${l[iFase]}» desconhecida.`); return }
      const p = { id, estado }
      const set = (k, i2, f = (x) => String(x).trim()) => { if (i2 >= 0 && l[i2] !== '' && l[i2] != null) p[k] = f(l[i2]) }
      set('dataEnvio', iEnv, lerData); set('seguimento', iSeg, lerData); set('dataEntrevista', iEnt, lerData)
      set('contacto', iCon); set('nota', iNot)
      candidaturas.push(p)
    })
  }
  return { vagas, candidaturas, avisos, folha: fv }
}

const chave = (v) => `${norm(v.empresa)}|${norm(v.role)}`

/** Compara o que veio do Excel com as vagas atuais: o que é novo, o que muda e o que fica igual. */
export function planearImportacao(importadas, existentes) {
  const porId = new Map(existentes.map((v) => [v.id, v]))
  const porChave = new Map(existentes.map((v) => [chave(v), v]))
  const nomes = Object.fromEntries(COLUNAS.map(([k, h]) => [k, h]))
  return importadas.map((inc) => {
    const { _linha, ...dados } = inc
    if (!dados.empresa || !dados.role) return { linha: _linha, tipo: 'ignorada', motivo: 'Falta a empresa ou a função.', dados }
    const alvo = (dados.id && porId.get(dados.id)) || porChave.get(chave(dados))
    if (!alvo) return { linha: _linha, tipo: 'nova', dados }
    const { id: _ignorar, ...resto } = dados
    const mudam = Object.keys(resto).filter((k) => String(resto[k]) !== String(alvo[k] ?? ''))
    if (!mudam.length) return { linha: _linha, tipo: 'igual', existente: alvo, dados }
    return {
      linha: _linha, tipo: 'atualiza', existente: alvo, dados,
      mudam: mudam.map((k) => nomes[k] || k),
      final: mesclarVaga(alvo, Object.fromEntries(mudam.map((k) => [k, resto[k]]))),
    }
  })
}
