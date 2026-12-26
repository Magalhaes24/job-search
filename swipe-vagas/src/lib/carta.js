// Carta de apresentação completa, escrita por código a partir do dossiê e do anúncio. Não usa IA e não inventa
// factos: só junta o que está no dossiê, escolhendo o que mais pesa para a vaga. Enche uma página (cerca de 380 a 450 palavras).

const sem = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

// O que a vaga trata, lido das palavras do anúncio.
const TEMAS = [
  { k: 'dados', re: /\b(data|dados|analytics|ai\b|ia\b|python|bi\b|business intelligence)/, en: 'working with data to answer business questions', pt: 'trabalhar com dados para responder a questões do negócio' },
  { k: 'compliance', re: /(compliance|kyc|aml|risk|risco|regulat|audit)/, en: 'the care and rigour that compliance and risk work demand', pt: 'o rigor e a atenção ao detalhe que o trabalho de compliance e risco exigem' },
  { k: 'contas', re: /(payable|receivable|invoice|accounting|contabil|fatura|reconcil|treasury|tesouraria)/, en: 'keeping accounts accurate and payments on time', pt: 'manter as contas certas e os pagamentos a horas' },
  { k: 'mercados', re: /(market|mercado|trading|fixed income|equity|capital markets|securities|asset|invest|private equity|m&a|advisory|corporate finance)/, en: 'how financial markets and investment decisions work', pt: 'perceber como funcionam os mercados financeiros e as decisões de investimento' },
  { k: 'consultoria', re: /(consult|strategy|estrat|transformation|transforma|advis)/, en: 'solving business problems with structured analysis', pt: 'resolver problemas de negócio com análise estruturada' },
  { k: 'operacoes', re: /(operation|operaç|logistic|supply|process|coo|project|projeto|programme)/, en: 'making processes run smoothly across teams', pt: 'fazer os processos funcionarem bem entre equipas' },
]

function tema(v) {
  const t = sem(`${v.role} ${v.area} ${v.descricao} ${v.requisitos}`)
  return TEMAS.find((x) => x.re.test(t)) || { en: 'applying what I study in a real finance environment', pt: 'aplicar o que estudo num contexto financeiro real' }
}

// As frases com a experiência da candidata vêm do dossiê (`carta.PT` e `carta.EN`), porque este código é público.
const com = (frase, dados) => String(frase || '').replace(/\{(\w+)\}/g, (_, k) => dados[k] ?? '')
const juntar = (...partes) => partes.filter(Boolean).join(' ')

const pesa = (v, re) => re.test(sem(`${v.role} ${v.descricao} ${v.requisitos}`))

export function escreverCarta(v, dossie, { lingua } = {}) {
  if (!dossie?.pessoal?.nomeProprio) throw new Error('Falta o dossiê: sem ele a carta não tem factos nem assinatura.')
  const lg = (lingua || (v.lingua === 'PT' ? 'PT' : 'EN')).toUpperCase()
  const p = dossie.pessoal || {}
  const F = dossie.carta?.[lg] || {}
  const edu = (dossie.educacao || [])[0] || {}
  const exp = dossie.experiencia || []
  const logistica = exp.find((e) => /logist/i.test(e.cargo)) || exp[0]
  const escola = exp.find((e) => /teacher|professor|assistente/i.test(e.cargo))
  const baby = exp.find((e) => /childcare|baby/i.test(e.cargo))
  const trieste = (dossie.educacao || []).find((e) => /trieste/i.test(e.escola))
  const ingles = (dossie.linguas || []).find((l) => /ingl|english/i.test(l.lingua))
  const fim = edu.fim ? `${edu.fimMes === '01' ? (lg === 'PT' ? 'janeiro de ' : 'January ') : ''}${edu.fim}` : '2027'
  const T = tema(v)
  const local = v.cidade ? (lg === 'PT' ? ` em ${v.cidade}` : ` in ${v.cidade}`) : ''
  const empresa = v.empresa && !/por confirmar/i.test(v.empresa) ? v.empresa : null
  const qual = empresa ? (lg === 'PT' ? ` na ${empresa}` : ` at ${empresa}`) : ''
  const excel = pesa(v, /excel|office|spreadsheet|analis|analys|data|dados|financ/)
  const python = pesa(v, /python|data|dados|ai\b|ia\b|analytics/)
  const intl = pesa(v, /international|internacional|global|english|ingles|europe|multicultur|nationalit/) || (ingles && lg === 'EN')

  const volunt = (dossie.voluntariado || []).length > 0
  if (lg === 'PT') {
    const par = []
    par.push(`Exmos. Senhores,\n\nEscrevo para me candidatar à vaga de ${v.role}${qual}${local}. Estou a terminar a licenciatura em Economia na Nova SBE, que conclui em ${fim}, e posso começar logo a seguir. Procuro um primeiro contacto com a área financeira em que possa aprender depressa e ser útil desde cedo.`)
    par.push(`O que me atrai nesta função é ${T.pt}. Quero fazer parte de uma equipa em que possa aprender com quem já faz este trabalho todos os dias. Na licenciatura, as minhas áreas de interesse são ${edu.areasInteresse ? edu.areasInteresse.toLowerCase() : 'as finanças e a macroeconomia'}, e gosto de ver a teoria aplicada a casos reais.`)
    par.push(juntar(F.tecnico, ingles && com(F.linguas, { nivel: ingles.nivel }), F.tecnicoFim))
    par.push(juntar('A minha experiência é sobretudo em organizar pessoas e pormenores.', logistica && com(F.logistica, logistica), escola && com(F.escola, escola), baby && F.criancas))
    if (volunt && F.voluntariado) par.push(F.voluntariado)
    if (intl && trieste && F.estrangeiro) par.push(F.estrangeiro)
    par.push(`Fico disponível para conversar, presencialmente ou online, no momento que for mais conveniente, e para enviar o que for preciso. Agradeço desde já a atenção.\n\nCom os melhores cumprimentos,\n${p.nomeProprio} ${p.apelidos}\n${p.telemovel} | ${p.email}`)
    return par.filter(Boolean).join('\n\n')
  }

  const par = []
  par.push(`Dear Hiring Team,\n\nI am writing to apply for the ${v.role} position${qual}${local}. I am finishing my Economics degree at Nova SBE, which I complete in ${fim}, and I could start right after. I am looking for a first experience in finance where I can learn quickly and be useful from the start.`)
  par.push(`What draws me to this role is ${T.en}. I would like to join a team where I can learn from people who do this work every day. In my degree, my main areas of interest are ${edu.areasInteresse ? edu.areasInteresse.replace('Finanças e Macroeconomia', 'Finance and Macroeconomics') : 'Finance and Macroeconomics'}, and I enjoy seeing theory applied to real cases.`)
  par.push(juntar(F.tecnico, ingles && com(F.linguas, { nivel: ingles.nivel }), F.tecnicoFim))
  par.push(juntar('My other experience is in organising people and details.', logistica && com(F.logistica, logistica), escola && com(F.escola, escola), baby && F.criancas))
  if (volunt && F.voluntariado) par.push(F.voluntariado)
  if (intl && trieste && F.estrangeiro) par.push(F.estrangeiro)
  par.push(`I would be glad to talk about the role, in person or online, whenever suits you, and to send anything else you need. Thank you for your time.\n\nKind regards,\n${p.nomeProprio} ${p.apelidos}\n${p.telemovel} | ${p.email}`)
  return par.filter(Boolean).join('\n\n')
}

/** Abre uma janela só com a carta e o diálogo de impressão, de onde se grava em PDF (A4, uma página). */
export function imprimirCarta(texto, titulo = 'Carta de apresentação') {
  const w = window.open('', '_blank', 'width=820,height=1000')
  if (!w) return false
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  w.document.write(`<!doctype html><meta charset="utf-8"><title>${esc(titulo)}</title><style>@page{size:A4;margin:22mm}body{font:11pt/1.5 Arial,Helvetica,sans-serif;color:#111;white-space:pre-wrap;margin:0}</style><body>${esc(texto)}</body>`)
  w.document.close()
  setTimeout(() => { w.focus(); w.print() }, 300)
  return true
}
