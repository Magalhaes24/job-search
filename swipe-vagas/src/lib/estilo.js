// Verificador de estilo, equivalente ao humanizador do gerador em Python (gerar-candidaturas/candidatura/humanizador.py).
// Sem travessões, sem «não X mas Y», sem enumerações de três por efeito, sem palavras típicas de texto gerado,
// grafia do AO90 e vocabulário de Portugal.

// \b do JavaScript só conhece ASCII; esta versão trata as letras acentuadas como letras.
const L = '\\p{L}\\p{N}_'
const FRONTEIRA = `(?:(?<![${L}])(?=[${L}])|(?<=[${L}])(?![${L}]))`
const re = (fonte, flags = 'iu') => new RegExp(fonte.replace(/\\b/g, FRONTEIRA), flags)

const TRAVESSOES = /\s*(—|–|\s--\s)\s*/g

const AO90 = [
  ['acç(ão|ões)', 'aç$1'], ['direcç(ão|ões)', 'direç$1'], ['directo(s?)', 'direto$1'], ['directa(s?)', 'direta$1'],
  ['projecto(s?)', 'projeto$1'], ['sector(es)?', 'setor$1'], ['objectivo(s?)', 'objetivo$1'], ['actividade(s?)', 'atividade$1'],
  ['activ(o|a|os|as)', 'ativ$1'], ['actual(is)?', 'atual$1'], ['perspectiva(s?)', 'perspetiva$1'], ['respectiv(o|a|os|as)', 'respetiv$1'],
  ['recepç(ão|ões)', 'receç$1'], ['excepç(ão|ões)', 'exceç$1'], ['óptim(o|a|os|as)', 'ótim$1'], ['electrónic(o|a|os|as)', 'eletrónic$1'],
  ['optimiz(ar|ação)', 'otimiz$1'], ['adopç(ão|ões)', 'adoç$1'], ['aspecto(s?)', 'aspeto$1'], ['selecç(ão|ões)', 'seleç$1'],
  ['efectiv(o|a|os|as)', 'efetiv$1'], ['afect(ar|a|ado|ada)', 'afet$1'], ['colectiv(o|a|os|as)', 'coletiv$1'], ['protecç(ão|ões)', 'proteç$1'],
  ['contracto(s?)', 'contrato$1'], ['facturação', 'faturação'],
].map(([de, para]) => [re(`\\b${de}\\b`, 'giu'), para, de])

const BRASILEIRISMOS = [
  '\\bvocê(s?)\\b', '\\bequipe(s?)\\b', '\\bcelular\\b', '\\bgerenciar\\b', '\\bpra\\b', '\\bônibus\\b',
  '\\bcafé da manhã\\b', '\\bdeletar\\b', '\\bestágiário\\b',
].map((p) => [re(p), p])
const GERUNDIO_BR = re('\\b(estou|estás|está|estamos|estão|estava|estavam)\\s+[\\p{L}]+(ando|endo|indo)\\b')

const PALAVRAS_IA_PT = [
  '\\bapaixonad(o|a|os|as)\\b', '\\bdinâmic(o|a|os|as)\\b', '\\bsinergias?\\b', '\\bcrucial\\b', '\\bfundamental\\b',
  '\\bmergulh(ar|o)\\b', '\\bpanorama\\b', '\\btestemunho\\b', '\\bvibrante\\b', '\\bvenho por este meio\\b',
  '\\bem constante mudança\\b', '\\bdesempenha um papel\\b', '\\bpapel crucial\\b', '\\bno mundo atual\\b',
  '\\bpilar(es)?\\b', '\\balavancar\\b',
].map((p) => [re(p), p])
const PALAVRAS_IA_EN = [
  '\\bdelve\\b', '\\bpivotal\\b', '\\bcrucial\\b', '\\btestament\\b', '\\btapestry\\b', '\\blandscape\\b', '\\bvibrant\\b',
  '\\bshowcase\\b', '\\bunderscore\\b', '\\bmeticulous[\\p{L}]*\\b', '\\bpassionate\\b', '\\bthrilled\\b', '\\bleverag[\\p{L}]+\\b',
  '\\bsynerg[\\p{L}]+\\b', '\\bfast-paced\\b', '\\bdynamic\\b', '\\bcutting-edge\\b', '\\beager to\\b', '\\bexcited to\\b',
  '\\bI am writing to express\\b', "\\bin today'?s\\b", '\\bhighly motivated\\b', '\\bteam player\\b',
].map((p) => [re(p), p])

// Padrões estruturais do humanizer (Wikipedia, «Signs of AI writing»): significado inflacionado, verbos de ligação
// evitados («serve como»), fórmulas de preenchimento, ganchos encenados e restos de chatbot.
const EXPRESSOES_PT = [
  '\\bserve como\\b', '\\bfunciona como\\b', '\\bconstitui um\\b', '\\brepresenta um\\b', '\\bmarca um momento\\b', '\\bmomento (decisivo|marcante)\\b',
  '\\bpapel (fundamental|essencial|vital|determinante)\\b', '\\b(é|e) importante (salientar|referir|notar|sublinhar|destacar)\\b',
  '\\bvale a pena (notar|salientar|referir|destacar)\\b', '\\bem suma\\b', '\\bem última análise\\b', '\\bno cerne\\b', '\\bno fundo\\b',
  '\\bvasta gama\\b', '\\bleque (variado|diversificado|amplo)\\b', '\\brico património\\b', '\\bjornada\\b', '\\bsem dúvida\\b',
  '\\bo futuro (é|promete)\\b', '\\bfuturo promissor\\b', '\\bespero que esta mensagem\\b', '\\bsinto-me honrada\\b', '\\bgrande entusiasmo\\b',
  '\\bde extrema importância\\b', '\\bao longo da minha trajetória\\b', '\\bresponder aos desafios\\b', '\\bpercurso de excelência\\b',
  ',\\s+(garantindo|destacando|sublinhando|evidenciando|refletindo|reforçando|promovendo|fomentando|demonstrando assim)\\b',
  '\\bem constante evolução\\b', '\\bum verdadeiro\\b', '\\bmuito mais do que\\b',
].map((p) => [re(p), p])
const EXPRESSOES_EN = [
  '\\bserves as\\b', '\\bstands as\\b', '\\bfunctions as\\b', '\\brepresents a\\b', '\\bmarking a\\b', '\\bplays an? (key|vital|significant|important|crucial) role\\b',
  '\\ba testament to\\b', "\\bit(?:'| i)s worth noting\\b", '\\bit is important to note\\b', '\\bin conclusion\\b', '\\bin summary\\b', '\\bmoreover\\b',
  '\\bfurthermore\\b', '\\badditionally\\b', '\\bin order to\\b', '\\ba wide range of\\b', '\\bat its core\\b', '\\bjourney\\b', '\\bgame-changer\\b',
  '\\bthe future looks bright\\b', "\\blet'?s dive\\b", '\\bI hope this (email|message) finds you well\\b', '\\bdeeply passionate\\b', '\\bvaluable\\b',
  ',\\s+(highlighting|underscoring|emphasi[sz]ing|ensuring|reflecting|fostering|showcasing|demonstrating)\\b',
  '\\bthe real (question|issue)\\b', '\\bgreat opportunity\\b', '\\bunique opportunity\\b',
].map((p) => [re(p), p])
const CONTRACOES_EN = re("\\b(I'm|I've|I'd|I'll|don't|can't|won't|isn't|aren't|it's|that's|we're|they're|didn't|wouldn't|couldn't|doesn't)\\b")
const COLOQUIAL_PT = [
  '\\bfixe\\b', '\\bsuper (interessad|motivad|entusiasm)[ao]s?\\b', '\\ba malta\\b', '\\btipo\\b', '\\bgiro\\b', '\\bpá\\b', '\\bbué\\b', '\\bpois é\\b',
].map((p) => [re(p), p])
const EMOJI = /\p{Extended_Pictographic}/u
const ASPAS_CURVAS = /[“”]/

const CONTRASTE_PT = re('\\bnão (é|são|foi|se trata|apenas|só|somente|se limita)\\b[^.!?]{0,80}?(\\bmas\\b|\\be sim\\b|, é\\b|\\bmas sim\\b)')
const CONTRASTE_PT2 = re('\\bnão (só|apenas)\\b')
const CONTRASTE_EN = re("\\bnot (just|only|merely|simply)\\b|\\bnot [^.,;]{1,40}, but\\b|\\bit('| i)s not\\b[^.]{0,60}\\bit('| i)s\\b|\\bthis is not\\b[^.]{0,60}\\bit is\\b")

// Três itens curtos numa só frase: «A, B e C» ou «A, B, and C».
const PAL = '[\\p{L}\\p{N}_\\-]+'
const DET = '(?:o|a|os|as|um|uma|the|an|my|i|we|to|de|em|para|com|sempre|que|se|me|nos|por|no|na|with|from|in|at|of|and|e|or|ou)'
const ITEM = `(?!${DET}\\b)${PAL}(?:\\s(?!(?:e|ou|and|or)\\b)${PAL})?`
const ITEM1 = `${PAL}(?:\\s(?!(?:e|ou|and|or)\\b)${PAL})?`
const TRIADE = re(`(?<![\\p{L}\\p{N}_,] )${ITEM1}, ${ITEM},? (?:e|ou|and|or) ${ITEM}\\b`)

// A candidata é mulher: formas no masculino a ela referidas são erro. Só se corrigem estas palavras, que nunca se
// aplicam a outra pessoa nestes textos.
const FEMININO = [['certificado', 'certificada'], ['interessado', 'interessada'], ['motivado', 'motivada'], ['preparado', 'preparada'],
  ['licenciado', 'licenciada'], ['empenhado', 'empenhada'], ['habituado', 'habituada'], ['obrigado', 'obrigada'], ['focado', 'focada'],
  ['organizado', 'organizada'], ['formado', 'formada'], ['habilitado', 'habilitada'], ['familiarizado', 'familiarizada']]
  // Só depois de «sou», «estou», «fui»..., para não estragar o substantivo («um certificado de Python»).
  .map(([m, f]) => [re(`(?<=(?<![${L}])(?:sou|estou|fui|era|estava|estive|fiquei|sinto-me|encontro-me|sou também|estou também)\\s+(?:(?:muito|bem|também|particularmente|especialmente|extremamente)\\s+)?)\\b${m}\\b`, 'giu'), f, m])
// Erros que os modelos cometem ao «corrigir» formas certas.
const GRAMATICA = [[re('\\bcandidate-me\\b', 'giu'), 'candidato-me']]

const mascarar = (texto, entidades = []) => {
  const mapa = {}
  let t = texto
  ;[...new Set(entidades.filter(Boolean))].sort((a, b) => b.length - a.length).forEach((e, i) => {
    const marca = `ENT${i}Z`
    if (t.includes(e)) { t = t.split(e).join(marca); mapa[marca] = e }
  })
  return [t, mapa]
}
const repor = (t, mapa) => Object.entries(mapa).reduce((x, [m, e]) => x.split(m).join(e), t)

/** Correções seguras: travessões e grafias anteriores ao AO90. */
export function corrigir(texto, lingua, entidades = []) {
  let [t, mapa] = mascarar(texto, entidades)
  t = t.replace(TRAVESSOES, ', ')
  if (lingua === 'pt') {
    const caso = (m, novo) => (m[0] === m[0].toUpperCase() && m[0] !== m[0].toLowerCase() ? novo[0].toUpperCase() + novo.slice(1) : novo)
    for (const [padrao, novo] of [...GRAMATICA, ...FEMININO]) t = t.replace(padrao, (m) => caso(m, novo))
    for (const [padrao, subst] of AO90) {
      t = t.replace(padrao, (m, ...g) => {
        const novo = subst.replace(/\$(\d)/g, (_, n) => g[Number(n) - 1] ?? '')
        return m[0] === m[0].toUpperCase() && m[0] !== m[0].toLowerCase() ? novo[0].toUpperCase() + novo.slice(1) : novo
      })
    }
  }
  return repor(t, mapa)
}

/**
 * Devolve a lista de avisos. Lista vazia = texto limpo.
 * modo «estrito»: cartas, emails e mensagens (todas as regras).
 * modo «notas»: apontamentos internos, como a preparação da entrevista (só ortografia, travessões, feminino e restos).
 */
export function verificar(texto, lingua, entidades = [], modo = 'estrito') {
  const avisos = []
  const [t] = mascarar(texto, entidades)
  const achado = (padrao) => { padrao.lastIndex = 0; return padrao.exec(t)?.[0] }
  if (/—|–|\s--\s/.test(t)) avisos.push('travessão no texto')
  if (/\{[^}]*\}|\[\s*\]|\bTODO\b|\bXXX\b/.test(t)) avisos.push('marcador por preencher')
  if (modo === 'estrito' && t.includes('**')) avisos.push('negrito decorativo')
  if (lingua === 'pt') {
    for (const [padrao] of AO90) { const m = achado(padrao); if (m) avisos.push(`grafia anterior ao AO90: «${m}»`) }
    for (const [padrao] of BRASILEIRISMOS) { const m = achado(padrao); if (m) avisos.push(`brasileirismo: «${m}»`) }
    for (const [padrao] of FEMININO) { const m = achado(padrao); if (m) avisos.push(`masculino: «${m}» (a candidata é mulher)`) }
    if (GERUNDIO_BR.test(t)) avisos.push("gerúndio brasileiro (usa «estar a + infinitivo»)")
  }
  if (EMOJI.test(t)) avisos.push('emoji no texto')
  for (const [padrao] of lingua === 'pt' ? EXPRESSOES_PT : EXPRESSOES_EN) {
    const m = achado(padrao)
    if (m) avisos.push(`fórmula típica de texto gerado: «${m.trim()}»`)
  }
  if (lingua === 'pt') {
    // Hífen em falta nos pronomes depois do verbo («interessa me», «foca se»).
    const m = /(?<![\p{L}])(?!(?:que|não|nao|se|me|te|lhe|nos|vos|lhes|para|como|quando|onde|já|também|só|nunca|sempre|de|a|o|e|mas|porque|pois|por|em|com|sem|ao|do|da|no|na)\s)\p{L}{3,}\s(me|te|lhe)(?=[\s,.;:])/iu.exec(t)
    if (m && !/^(que|não|se|me|te)\b/i.test(m[0])) avisos.push(`hífen em falta: «${m[0]}» (usa «${m[0].replace(/\s/, '-')}»)`)
  }
  if (modo !== 'estrito') return avisos
  if (ASPAS_CURVAS.test(t)) avisos.push('aspas curvas')
  if (lingua === 'en') { const m = achado(CONTRACOES_EN); if (m) avisos.push(`contração num texto formal: «${m}»`) }
  if (lingua === 'pt') for (const [padrao] of COLOQUIAL_PT) { const m = achado(padrao); if (m) avisos.push(`registo informal: «${m}»`) }
  if (t.includes('!')) avisos.push('ponto de exclamação')
  for (const [padrao] of lingua === 'pt' ? PALAVRAS_IA_PT : PALAVRAS_IA_EN) {
    const m = achado(padrao)
    if (m) avisos.push(`palavra típica de texto gerado: «${m}»`)
  }
  if ((lingua === 'pt' ? [CONTRASTE_PT, CONTRASTE_PT2] : [CONTRASTE_EN]).some((c) => c.test(t))) avisos.push("fórmula de contraste «não X mas Y»")
  if (TRIADE.test(t)) avisos.push('enumeração de três elementos (confirma se são mesmo três ideias)')
  for (const par of t.split(/\n\s*\n/)) {
    const ini = par.split(/(?<=[.?])\s+/).map((f) => f.trim().split(/\s+/)[0]?.toLowerCase()).filter(Boolean)
    for (let i = 0; i < ini.length - 2; i++) {
      if (ini[i] === ini[i + 1] && ini[i + 1] === ini[i + 2]) { avisos.push(`três frases seguidas a começar por «${ini[i]}»`); break }
    }
  }
  return avisos
}

// Regras em texto, para dar aos modelos escritores e revisores.
export const REGRAS_ESTILO = {
  pt: [
    'Português de Portugal com o Acordo Ortográfico de 1990 (ação, direção, projeto, setor, atual, ativo). Nada de brasileirismos (você, equipe, celular, gerenciar, estou fazendo).',
    'Tom formal, educado e direto. Frases curtas e concretas.',
    'Sem travessões a ligar frases (— e –). Usa vírgulas ou pontos. Mantém sempre o hífen das palavras e dos pronomes (interessa-me, dá-me, candidato-me, cash-flow).',
    'Sem pontos de exclamação e sem negrito.',
    'Sem a fórmula «não é X, mas Y» nem «não só... mas também».',
    'Sem enumerações de três elementos feitas por efeito.',
    'Sem palavras típicas de texto gerado: apaixonada, dinâmico, sinergias, crucial, fundamental, mergulhar, panorama, vibrante, pilar, alavancar, «venho por este meio», «no mundo atual».',
    'Nunca três frases seguidas a começar pela mesma palavra.',
    'Tom formal, educado e humano: sem gíria nem contrações coloquiais, e também sem fórmulas de manual («venho por este meio», «é importante salientar», «em suma»).',
    'Escreve para esta pessoa e esta vaga: um pormenor concreto vale mais do que um adjetivo. Nada de significado inflacionado («momento decisivo», «papel fundamental», «jornada», «futuro promissor»).',
    'Usa «é», «são», «tem» em vez de «serve como», «constitui», «representa». Não acrescentes gerúndios a explicar o óbvio («, garantindo…», «, destacando…», «, refletindo…»).',
    'Sem frase final que repete a ideia, sem elogios vagos à empresa e sem enchimento («vale a pena notar»). Varia o comprimento das frases.',
    'Cada frase acrescenta algo que o leitor ainda não sabe. Corta o que repete o anúncio, o currículo ou o parágrafo anterior.',
  ],
  en: [
    'Clear, formal, direct British English. Short, concrete sentences.',
    'No em dashes or en dashes. Use commas or full stops.',
    'No exclamation marks and no bold.',
    'No «not X but Y» or «not only... but also» constructions.',
    'No three-item lists written for effect.',
    'No words typical of generated text: delve, pivotal, crucial, testament, tapestry, landscape, vibrant, showcase, underscore, meticulous, passionate, thrilled, leverage, synergy, fast-paced, dynamic, cutting-edge, «eager to», «excited to», «I am writing to express», «highly motivated», «team player».',
    'Never three sentences in a row starting with the same word.',
    'Formal, polite and human in tone: no slang and no contractions (write «I am», «do not»), and no stock phrases («it is worth noting», «in conclusion», «furthermore», «in order to»).',
    'Write for this person and this role: one concrete detail beats an adjective. No inflated significance («pivotal moment», «plays a key role», «journey», «the future looks bright»).',
    'Use «is», «are», «has» instead of «serves as», «stands as», «represents». Do not tack on -ing phrases that explain the obvious («, highlighting…», «, ensuring…», «, reflecting…»).',
    'No closing line that repeats the point, no vague praise of the company and no filler. Vary sentence length.',
    'Every sentence tells the reader something new. Cut what repeats the advert, the CV or the previous paragraph.',
  ],
}
