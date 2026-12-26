// Equipa de agentes para preparar candidaturas e gerir o processo.
// Cada agente é um modelo do Ollama com um papel, para que o texto passe por vários olhares:
//
//   Analista da vaga  →  Estratega  →  Redator  →  ┌ Revisor de factos ┐  →  Editor  →  Verificador de estilo (regras, sem IA)
//                                                   └ Revisor de estilo ┘        ↑________ volta ao Editor se houver avisos
//
// Os modelos de famílias diferentes corrigem-se uns aos outros: quem escreve não é quem revê.
import { conversarComReserva } from './ollama'
import { corrigir, REGRAS_ESTILO, verificar } from './estilo'
import { gerarCaso } from './casos'
import { guardaFactos, regrasHumanizador } from './humanizador'

/* ---------------- papéis e modelos ---------------- */

// Modelos em nuvem incluídos no plano gratuito, testados com esta conta (outubro de 2026).
// A primeira escolha de cada papel pode ser mudada no ecrã; as seguintes servem de reserva.
const GEMMA31 = 'gemma4:31b-cloud'
const GPT120 = 'gpt-oss:120b-cloud'
const NEMO120 = 'nemotron-3-super:cloud'
const GEMMA = 'gemma4:cloud'
// Plano B no próprio computador (CPU, 16 GB de RAM), para quando a nuvem falha: mais lentos, mas funcionam sem rede.
const LOCAL_GEMMA = 'gemma4:e4b-it-q4_K_M'
const LOCAL_QWEN = 'qwen3.5:9b'

export const PAPEIS = {
  analista: { nome: 'Analista da vaga', descricao: 'Lê o anúncio e extrai o que a equipa procura.', padrao: [GPT120, NEMO120, GEMMA31, GEMMA, LOCAL_GEMMA, LOCAL_QWEN] },
  estratega: { nome: 'Estratega', descricao: 'Liga o que a Chancha fez ao que a vaga pede, sem inventar.', padrao: [GPT120, NEMO120, GEMMA31, GEMMA, LOCAL_GEMMA, LOCAL_QWEN] },
  redator: { nome: 'Redator', descricao: 'Escreve o primeiro texto na língua certa.', padrao: [GEMMA31, GEMMA, GPT120, NEMO120, LOCAL_GEMMA, LOCAL_QWEN] },
  revisorFactos: { nome: 'Revisor de factos', descricao: 'Procura tudo o que não está nos factos do perfil.', padrao: [GPT120, NEMO120, GEMMA31, GEMMA, LOCAL_GEMMA, LOCAL_QWEN] },
  revisorEstilo: { nome: 'Revisor de estilo', descricao: 'Avalia clareza, tom, língua e concretude.', padrao: [NEMO120, GEMMA31, GPT120, GEMMA, LOCAL_GEMMA, LOCAL_QWEN] },
  editor: { nome: 'Editor', descricao: 'Reescreve com as correções e fecha o texto.', padrao: [GEMMA31, GEMMA, GPT120, NEMO120, LOCAL_GEMMA, LOCAL_QWEN] },
  humanizador: { nome: 'Humanizador', descricao: 'Tira os tiques de texto escrito por IA, sem mudar o que o texto diz.', padrao: [GEMMA31, GEMMA, GPT120, NEMO120] },
  investigador: { nome: 'Investigador da empresa', descricao: 'Explica o que a empresa faz e como costuma ser o processo de seleção.', padrao: [GPT120, NEMO120, GEMMA31, GEMMA, LOCAL_GEMMA, LOCAL_QWEN] },
  preparador: { nome: 'Preparador da entrevista', descricao: 'Apresentação, perguntas prováveis, respostas-modelo e perguntas a fazer.', padrao: [GEMMA31, GPT120, NEMO120, GEMMA, LOCAL_GEMMA, LOCAL_QWEN] },
  gestor: { nome: 'Gestor do dia', descricao: 'Ordena o trabalho por urgência e valor.', padrao: [GPT120, NEMO120, GEMMA31, GEMMA, LOCAL_GEMMA, LOCAL_QWEN] },
  auditor: { nome: 'Auditor do plano', descricao: 'Confere o plano contra os dados reais.', padrao: [NEMO120, GPT120, GEMMA31, GEMMA, LOCAL_GEMMA, LOCAL_QWEN] },
}

const CHAVE_MODELOS = 'swipe-vagas:modelos-ia'
export const modelosEscolhidos = () => { try { return JSON.parse(localStorage.getItem(CHAVE_MODELOS) || '{}') } catch { return {} } }
export const escolherModelo = (papel, modelo) => {
  const m = modelosEscolhidos()
  if (modelo) m[papel] = modelo; else delete m[papel]
  try { localStorage.setItem(CHAVE_MODELOS, JSON.stringify(m)) } catch { /* ok */ }
}
export const modelosDe = (papel) => {
  const e = modelosEscolhidos()[papel]
  return [...new Set([e, ...PAPEIS[papel].padrao].filter(Boolean))]
}

/* ---------------- tipos de documento ---------------- */

export const TIPOS = {
  carta: { nome: 'Carta de apresentação', palavras: '120 a 200', corpo: 'Três parágrafos curtos. (1) Abre com a candidatura (função, empresa, início em janeiro de 2027, curso a terminar na Nova SBE) e logo a seguir a razão concreta pela qual esta função e esta equipa lhe interessam, tirada de uma tarefa ou de um pormenor do anúncio. (2) Duas provas, no máximo, escolhidas entre os factos, cada uma ligada a uma tarefa da vaga; sem lista de competências nem inventário do currículo. (3) Disponibilidade e um convite simples para conversar. Línguas só se a vaga as pedir.', saudacao: true, exemplo: true },
  emailCandidatura: { nome: 'Email de candidatura', palavras: '60 a 110', corpo: 'Email curto que acompanha o CV e a carta. Começa por dizer que segue em anexo o CV e a carta para a função X na empresa Y (pelos nomes). Depois uma frase sobre o interesse e a formação, e a disponibilidade para uma conversa. Não repitas a carta.', saudacao: true, assunto: ['Candidatura a {role} | {nome}', 'Application for {role} | {nome}'], exemplo: true },
  seguimento: { nome: 'Email de seguimento', palavras: '50 a 90', corpo: 'Seguimento educado de uma candidatura já enviada: diz que se candidatou à função X na empresa Y e pergunta se a candidatura foi recebida e se há novidades. Nomeia a função e a empresa. Mantém o interesse e oferece enviar mais informação. Não repitas qualificações nem factos do perfil, e não digas que já és licenciada.', rapido: true, saudacao: true, assunto: ['Seguimento da candidatura a {role} | {nome}', 'Following up on my application for {role} | {nome}'] },
  agradecimento: { nome: 'Agradecimento após entrevista', palavras: '70 a 120', corpo: 'Agradece a entrevista e reforça o interesse e a disponibilidade. Só refere um tema da conversa se for dado; sem tema, não inventes nada sobre o que foi dito ou visto na entrevista.', saudacao: true, rapido: true, assunto: ['Obrigada pela entrevista | {role}', 'Thank you for the interview | {role}'] },
  confirmarEntrevista: { nome: 'Confirmação de entrevista', palavras: '40 a 80', corpo: 'Responde a um convite para entrevista: agradece, confirma a data indicada (se for dada) e a disponibilidade.', saudacao: true, rapido: true, assunto: ['Confirmação da entrevista | {role}', 'Interview confirmation | {role}'] },
  pedidoConversa: { nome: 'Pedido de conversa de 15 minutos', palavras: '70 a 110', rapido: true, corpo: 'Três ou quatro frases: quem é (estudante de Economia na Nova SBE), porque escreve a esta pessoa ou equipa (interesse na área), e o pedido explícito de 15 minutos de chamada ou vídeo, na hora que lhe for mais conveniente. Não resumas o currículo.', saudacao: true, assunto: ['Pedido de conversa de 15 minutos | {nome}', 'Request for a 15-minute conversation | {nome}'] },
  pedidoFeedback: { nome: 'Pedido de feedback após recusa', palavras: '60 a 100', corpo: 'Agradece a resposta, aceita a decisão com elegância e pede, sem insistir, uma ou duas indicações para melhorar.', saudacao: true, rapido: true, assunto: ['Pedido de feedback | {role}', 'Request for feedback | {role}'] },
  linkedin: { nome: 'Nota de ligação no LinkedIn', palavras: 'no máximo 280 caracteres', corpo: 'Uma ou duas frases: quem é (estudante de Economia na Nova SBE), porque quer ligar-se a esta pessoa ou equipa, sem pedir nada.', saudacao: false, limite: 300, rapido: true },
  preparacao: { nome: 'Preparação da entrevista', corpo: 'Guia completo em Markdown: a empresa, o que vão valorizar no currículo, o processo e os casos habituais, um caso prático para treinar com solução, apresentação, perguntas e respostas-modelo, perguntas a fazer.', saudacao: false },
}

/* ---------------- contexto da vaga e do perfil ---------------- */

export const linguaDaVaga = (v) => (v.lingua === 'PT' ? 'pt' : 'en')

export function textoDaVaga(v) {
  const l = (k, t) => (v[k] && !/^não indicado$/i.test(String(v[k]).trim()) ? `${t}: ${v[k]}` : null)
  return [
    `Empresa: ${v.empresa}`, `Função: ${v.role}`,
    `Local: ${[v.cidade, v.pais].filter(Boolean).join(', ')}`,
    l('modalidade', 'Modalidade'), l('inicio', 'Início'), l('duracao', 'Duração'),
    l('area', 'Área'), l('tipoEmpresa', 'Tipo de empresa'),
    l('descricao', 'O que vai fazer'), l('requisitos', 'Requisitos'), l('idiomas', 'Línguas pedidas'),
    l('elegibilidade', 'Elegibilidade'), l('deadline', 'Prazo'), l('notas', 'Notas'),
  ].filter(Boolean).join('\n')
}

/** Transforma um aviso do verificador numa instrução concreta para o editor. */
const orientacao = (a) => {
  if (/três frases seguidas a começar por/.test(a)) return `${a}. Reescreve duas dessas frases: junta-as com uma conjunção ou começa uma delas por um complemento (data, local, função), sem mudar os factos.`
  if (/enumeração de três/.test(a)) return `${a}. Troca a lista por duas ideias, ou escreve-a numa frase corrida com outra construção.`
  return a
}
const palavras = (t) => (t.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length
/** Avisa se o texto fica claramente fora do tamanho pedido (margem de 12%). */
export function avisoDeTamanho(corpo, tipo) {
  const t = TIPOS[tipo]
  const m = /(\d+) a (\d+)/.exec(t.palavras || '')
  if (!m) return null
  const n = palavras(corpo)
  const min = Math.round(Number(m[1]) * 0.88), max = Math.round(Number(m[2]) * 1.12)
  if (n < min) return `tem ${n} palavras e devia ter entre ${m[1]} e ${m[2]}: desenvolve o que falta, sem inventar factos`
  if (n > max) return `tem ${n} palavras e devia ter entre ${m[1]} e ${m[2]}: corta o que repete`
  return null
}

const nivelNome = { PT: 'nativo', EN: 'C1 (Cambridge)' }

/** Lista de factos verdadeiros do perfil, na língua do texto. Só estes podem aparecer nos documentos. */
export function factosDoPerfil(p, lingua) {
  if (!p) return { factos: [], semFalar: [] }
  const en = lingua === 'en'
  const k = (a) => a?.[en ? 'en' : 'pt']
  const c = p.curso || {}
  const f = []
  if (c.escola) f.push(en ? `${c.grau_en} in ${c.area_en} at ${c.escola}, finishing in ${c.conclusao_en}` : `${c.grau_pt} em ${c.area_pt} na ${c.escola}, com conclusão em ${c.conclusao_pt}`)
  if (p.media) f.push(en ? `Current average: ${p.media}` : `Média atual: ${p.media} valores`)
  if (p.cadeiras_destaque?.length) f.push(en ? `Relevant courses: ${p.cadeiras_destaque.join(', ')}` : `Cadeiras relevantes: ${p.cadeiras_destaque.join(', ')}`)
  ;(p.projetos_financas || []).forEach((x) => (en ? x.en : x.pt) && f.push(en ? x.en : x.pt))
  const comp = p.competencias || {}
  ;['excel', 'python', 'powerpoint'].forEach((n) => { const t = comp[`${n}_${en ? 'en' : 'pt'}`]; if (t) f.push(en ? `Skill: ${t}` : `Competência: ${t}`) })
  const exp = p.experiencias || {}
  const org = exp.logistica_organizacao ? (en ? ` at ${exp.logistica_organizacao}` : `, na ${exp.logistica_organizacao}`) : ''
  ;['logistica', 'fundraising', 'voluntariado'].forEach((n) => { const t = exp[`${n}_${en ? 'en' : 'pt'}`]; if (t) f.push((en ? 'Experience: ' : 'Experiência: ') + t.replace('{org}', org)) })
  const ls = p.linguas || {}
  const falar = []
  const semFalar = []
  for (const [cod, d] of Object.entries(ls)) {
    const nome = en ? d.nome_en : d.nome_pt
    if (d.nivel >= 0.9) falar.push(`${nome} (${nivelNome[cod] || (en ? 'fluent' : 'fluente')})`)
    else if (d.nivel > 0) falar.push(`${nome} (${en ? 'basic' : 'básico'})`)
    else semFalar.push(nome)
  }
  if (falar.length) f.push((en ? 'Languages: ' : 'Línguas: ') + falar.join(', '))
  ;(p.a_aprender || []).forEach((cod) => ls[cod] && f.push((en ? 'Currently learning ' : 'A aprender ') + (en ? ls[cod].nome_en : ls[cod].nome_pt)))
  const d = p.disponibilidade || {}
  if (d.inicio_pt) f.push(en ? `Available from ${d.inicio_en}, ${d.duracao_en} internship` : `Disponível a partir de ${d.inicio_pt}, estágio de ${d.duracao_pt}`)
  return { factos: f, semFalar }
}

/** Nos emails curtos só entram os factos de que precisam (curso e disponibilidade), para não virarem um currículo. */
const factosParaTipo = (tipo, factos) => {
  if (!TIPOS[tipo].rapido) return factos
  const disponivel = factos.filter((f) => /^(Disponível|Available)/.test(f))
  const curso = factos.filter((f) => /^(licenciatura|degree|bachelor)/i.test(f) || /Nova SBE/.test(f)).slice(0, 1)
  const competencias = factos.filter((f) => /^(Competência|Skill)/.test(f)).slice(0, 2)
  return {
    seguimento: disponivel, confirmarEntrevista: disponivel, agradecimento: [], pedidoFeedback: [],
    pedidoConversa: curso, linkedin: [...curso, ...competencias],
  }[tipo] ?? curso
}

// Modelos de estrutura e tom para os textos curtos. Os modelos de linguagem erram menos com um exemplo à frente.
const MODELOS_CURTOS = {
  pt: {
    seguimento: 'Candidatei-me à função de {role} na {empresa} e escrevo para saber se a candidatura foi recebida e se há novidades sobre o processo.\n\nContinuo muito interessada na função e fico disponível para enviar qualquer informação adicional.',
    agradecimento: 'Obrigada pelo tempo dedicado à entrevista para a função de {role} na {empresa}.{tema}\n\nA conversa reforçou o meu interesse na função. Fico disponível para qualquer informação adicional.',
    confirmarEntrevista: 'Obrigada pelo convite para a entrevista para a função de {role} na {empresa}.{data} Fico disponível para qualquer esclarecimento prévio.',
    pedidoConversa: 'Sou estudante de Economia na Nova SBE e termino o curso em janeiro de 2027. Escrevo porque tenho interesse na área de {area} da {empresa}.\n\nSe lhe for possível, gostaria de ter uma conversa de 15 minutos, por chamada ou vídeo, à hora que lhe for mais conveniente, para conhecer melhor o seu trabalho.',
    pedidoFeedback: 'Agradeço a resposta sobre a minha candidatura à função de {role} na {empresa}. Compreendo a decisão.\n\nSe lhe for possível, agradecia uma ou duas indicações que me ajudem a melhorar futuras candidaturas.',
    linkedin: 'Olá, sou estudante de Economia na Nova SBE e tenho interesse na área de {area}. Gostava de me ligar à sua rede.',
  },
  en: {
    seguimento: 'I applied for the {role} position at {empresa} and am writing to check that my application was received and whether there is any news on the process.\n\nI remain very interested in the role and can send any further information you need.',
    agradecimento: 'Thank you for the time you gave me in the interview for the {role} position at {empresa}.{tema}\n\nThe conversation strengthened my interest in the role. I can provide any further information you need.',
    confirmarEntrevista: 'Thank you for the invitation to interview for the {role} position at {empresa}.{data} I am happy to answer any question beforehand.',
    pedidoConversa: 'I am an Economics student at Nova SBE and I finish my degree in January 2027. I am writing because I am interested in the {area} area at {empresa}.\n\nIf you have the time, I would value a 15-minute call or video chat, whenever suits you best, to learn more about your work.',
    pedidoFeedback: 'Thank you for your reply about my application for the {role} position at {empresa}. I understand the decision.\n\nIf you can, I would appreciate one or two pointers that would help me improve future applications.',
    linkedin: 'Hello, I am an Economics student at Nova SBE with an interest in {area}. I would like to connect.',
  },
}
// Estrutura e tom da carta: curta, na primeira pessoa e com a razão do interesse logo no início.
const MODELOS_CARTA = {
  pt: 'Candidato-me à função de {role} na {empresa}, com início em janeiro de 2027, quando termino a licenciatura em Economia na Nova SBE. [A razão concreta do interesse: uma tarefa ou aspeto do anúncio e porque a atrai, numa ou duas frases.]\n\n[Primeira prova: um facto da lista, dito com simplicidade, e a tarefa da vaga a que responde. Sem dizer para que o usou, se o facto não o diz.] [Segunda prova, só se acrescentar algo diferente da primeira.]\n\nPosso começar em janeiro de 2027 e fico disponível para uma conversa, presencial ou online, na altura que for mais conveniente.',
  en: 'I am applying for the {role} position at {empresa}, starting in January 2027, when I finish my Economics degree at Nova SBE. [The concrete reason for the interest: one task or feature of the advert and why it appeals, in one or two sentences.]\n\n[First proof: one fact from the list, stated simply, and the task of the role it answers. Do not say what it was used for if the fact does not say so.] [Second proof, only if it adds something different from the first.]\n\nI can start in January 2027 and would be glad to talk, in person or online, whenever suits you best.',
}
/** Remove as frases que contêm um dos trechos apontados pelo revisor de factos (sem suporte nos factos). */
const semAcento = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ')
export function removerFrases(corpo, trechos) {
  const chaves = trechos.map((x) => semAcento(String(x)).replace(/[«»"']/g, '').trim()).filter((x) => x.length > 12)
  if (!chaves.length) return corpo
  return corpo.split(/\n\n/).map((par) => {
    const frases = par.split(/(?<=[.?!])\s+/)
    const mantidas = frases.filter((f) => { const n = semAcento(f); return !chaves.some((k) => n.includes(k) || k.includes(n.replace(/[.?!]+$/, ''))) })
    return mantidas.join(' ')
  }).filter((par) => par.trim()).join('\n\n')
}

const modeloCurto = (tipo, lg, vaga, extras) => {
  const m = MODELOS_CURTOS[lg][tipo] || (tipo === 'carta' ? MODELOS_CARTA[lg] : '')
  if (!m) return ''
  const tema = extras.tema ? (lg === 'pt' ? ` Gostei de falar sobre ${extras.tema}.` : ` I enjoyed discussing ${extras.tema}.`) : ''
  const data = extras.dataEntrevista ? (lg === 'pt' ? ` Confirmo a minha presença a ${extras.dataEntrevista}.` : ` I confirm I will attend on ${extras.dataEntrevista}.`) : ''
  return m.replace('{role}', vaga.role).replace('{empresa}', vaga.empresa).replace('{area}', vaga.area || '').replace('{tema}', tema).replace('{data}', data)
}

const ASSINATURA = {
  pt: { carta: 'Com os melhores cumprimentos,', email: 'Com os melhores cumprimentos,', saud: 'Exmos. Senhores,' },
  en: { carta: 'Kind regards,', email: 'Kind regards,', saud: 'Dear Hiring Team,' },
}

const limparCorpo = (t) => t
  .replace(/^```[a-z]*\n?|```$/gim, '')
  .replace(/^\s*(assunto|subject)\s*:.*\n+/i, '')
  .replace(/^\s*(dear [^\n]{0,60},?|exmos?\.?[^\n]{0,60},?|caro\(?a?\)?[^\n]{0,60},?|olá[^\n]{0,40},?)\s*\n+/i, '')
  .replace(/\n+\s*(kind regards|best regards|sincerely|com os melhores cumprimentos|cumprimentos|atenciosamente)[,.]?\s*(\n[\s\S]*)?$/i, '')
  .trim()

/** Junta saudação, corpo, despedida e assinatura. A assinatura vem do perfil e nunca passa pelos modelos. */
export function montarDocumento({ corpo, tipo, lingua, vaga, perfil, contacto }) {
  const t = TIPOS[tipo]
  if (!t.saudacao) return corpo
  const a = ASSINATURA[lingua]
  const nome = perfil?.nome || ''
  const contactos = [perfil?.telemovel, perfil?.email].filter(Boolean).join(' | ')
  const saud = contacto ? (lingua === 'pt' ? `Caro(a) ${contacto},` : `Dear ${contacto},`) : a.saud
  const assunto = t.assunto ? `${lingua === 'pt' ? 'Assunto' : 'Subject'}: ${t.assunto[lingua === 'pt' ? 0 : 1].replace('{role}', vaga.role).replace('{nome}', nome)}\n\n` : ''
  const fecho = tipo === 'carta' ? `${a.carta}\n\n${nome}` : `${a.email}\n${nome}`
  return `${assunto}${saud}\n\n${corpo}\n\n${fecho}${contactos ? `\n${contactos}` : ''}`
}

/* ---------------- chamadas aos agentes ---------------- */

const LINGUA_NOME = { pt: 'português de Portugal (Acordo Ortográfico de 1990)', en: 'British English' }

async function agente(papel, { sistema, mensagem, json = false, temperatura, maxTokens, onEvento, signal, rotulo }) {
  const inicio = performance.now()
  onEvento?.({ agente: papel, estado: 'a-correr', rotulo })
  try {
    const r = await conversarComReserva(modelosDe(papel), {
      sistema, mensagem, json, temperatura, maxTokens, signal,
      onToken: (parcial) => onEvento?.({ agente: papel, estado: 'a-escrever', parcial, rotulo }),
    })
    const saida = json ? r.json : r.texto
    onEvento?.({ agente: papel, estado: 'feito', modelo: r.modelo, saida, segundos: (performance.now() - inicio) / 1000, falhas: r.falhas, rotulo })
    return { saida, modelo: r.modelo }
  } catch (e) {
    if (e?.name !== 'AbortError') onEvento?.({ agente: papel, estado: 'erro', erro: e.message, rotulo })
    throw e
  }
}

/**
 * Passo do humanizador (regras de blader/humanizer). Só aceita a versão nova se não trouxer factos novos
 * (números, nomes) nem mudar muito de tamanho; caso contrário mantém o texto anterior.
 */
async function humanizar({ corpo, lg, apoio, onEvento, signal }) {
  try {
    const r = await agente('humanizador', {
      onEvento, signal, temperatura: 0.5, maxTokens: 1800,
      sistema: regrasHumanizador(lg),
      mensagem: `Texto a reescrever:
"""
${corpo}
"""

Devolve apenas o texto reescrito, com os mesmos parágrafos e os mesmos factos.`,
    })
    const novo = limparCorpo(r.saida).replace(/^["«“]|["»”]$/g, '').trim()
    const g = guardaFactos(corpo, novo, apoio)
    if (!g.ok) { onEvento?.({ agente: 'humanizador', estado: 'aviso', avisos: [`Versão humanizada rejeitada (${g.motivo}); fica o texto anterior.`] }); return corpo }
    return novo
  } catch (e) {
    if (e?.name === 'AbortError') throw e
    return corpo
  }
}

/**
 * Prepara um documento de candidatura com a equipa completa.
 * `extras`: { motivo, contacto, dataEnvio, dataEntrevista, tema } (tudo opcional, só factos reais).
 */
export async function gerarDocumento({ vaga, tipo, perfil, lingua, extras = {}, onEvento, signal, briefing: briefingFeito }) {
  const t = TIPOS[tipo]
  const lg = lingua || linguaDaVaga(vaga)
  const completos = factosDoPerfil(perfil, lg)
  const { semFalar } = completos
  const factos = factosParaTipo(tipo, completos.factos)
  if (!completos.factos.length) throw new Error('O perfil da candidata está vazio. Importa o perfil antes de gerar.')
  if (tipo === 'carta') return gerarCarta({ vaga, perfil, lg, completos, extras, onEvento, signal, briefing: briefingFeito })
  if (tipo === 'preparacao') return gerarPreparacao({ vaga, perfil, lg, completos, extras, onEvento, signal, briefing: briefingFeito })
  const regras = REGRAS_ESTILO[lg].map((x) => `- ${x}`).join('\n')
  const listaFactos = factos.map((x) => `- ${x}`).join('\n')
  const naoFala = semFalar.length ? `\nLínguas que NÃO fala (nunca as menciones como competência): ${semFalar.join(', ')}.` : ''
  const base = { onEvento, signal }
  const entidades = [vaga.empresa, vaga.role, vaga.cidade, perfil?.nome].filter(Boolean)

  // 1. Analista: uma só vez por vaga (reaproveitado se já existir).
  const briefing = t.rapido ? null : briefingFeito || (await agente('analista', {
    ...base, json: true, temperatura: 0.2, maxTokens: 1800,
    sistema: 'És analista de recrutamento. Lês um anúncio de estágio e extrais, só a partir do texto dado, o que a equipa procura. Não inventes nada que não esteja no anúncio; se faltar informação, escreve "não indicado". Respondes sempre em JSON válido.',
    mensagem: `Anúncio:\n${textoDaVaga(vaga)}\n\nDevolve JSON com estas chaves: "resumo_da_funcao" (2 frases), "competencias_chave" (lista de até 6), "palavras_chave" (lista de até 8), "tom_da_empresa" (1 frase), "o_que_a_equipa_procura" (1 frase), "lacunas_provaveis" (lista do que uma recém-licenciada em Economia pode não ter para esta vaga), "pergunta_a_responder" (a pergunta que o texto tem de responder ao leitor).`,
  })).saida

  // 2. Estratega
  const estrategia = t.rapido ? null : (await agente('estratega', {
    ...base, json: true, temperatura: 0.3, maxTokens: 1800,
    sistema: `És estratega de candidaturas. Decides o ângulo do texto, ligando os FACTOS da candidata ao que a vaga pede.
Regras absolutas: usa apenas factos da lista; não inventes médias, projetos, estágios, nomes, números nem tecnologias; não atribuas à empresa elogios ou notícias que não estejam no anúncio. Se não houver motivo concreto para a empresa, usa só o que o anúncio diz sobre a função e a área. Respondes em JSON válido.`,
    mensagem: `Briefing da vaga:\n${JSON.stringify(briefing)}\n\nFACTOS verdadeiros da candidata:\n${listaFactos}${naoFala}\n\n${extras.motivo ? `Motivo real indicado pelo admin sobre a empresa: ${extras.motivo}\n\n` : ''}Documento a preparar: ${t.nome}.\nDevolve JSON com: "angulo" (1 frase), "motivo_para_a_empresa" (1 a 2 frases baseadas só no anúncio${extras.motivo ? ' e no motivo indicado' : ''}), "pontos" (lista de ${tipo === 'carta' ? '2 a 3' : '3 a 5'} objetos {"facto": copia exata de um facto, "ligacao_a_vaga": porque importa aqui}), "lacunas" (lista de {"lacuna", "como_tratar_com_honestidade"}), "tom" (1 frase).`,
  })).saida

  // 3. Redator
  const curto = t.rapido || tipo === 'carta' ? modeloCurto(tipo, lg, vaga, extras) : ''
  const exemplo = curto ? `

Modelo de estrutura e tom (substitui o que está entre parênteses retos por texto real; mantém a ideia, a brevidade e o registo; não acrescentes factos):
"""
${curto}
"""` : t.exemplo && perfil?.exemplos?.[`${tipo}_${lg}`] ? `\n\nExemplo do estilo desejado (outra vaga; imita o tom e a economia de palavras, não copies frases nem factos):\n"""\n${perfil.exemplos[`${tipo}_${lg}`]}\n"""` : ''
  const pedido = (extra = '') => `Documento: ${t.nome}.
Língua do texto: ${LINGUA_NOME[lg]}.
Tamanho: ${t.palavras}${t.limite ? '' : ' palavras'}.
Conteúdo esperado: ${t.corpo}
${tipo === 'seguimento' && extras.dataEnvio ? `A candidatura foi enviada a ${extras.dataEnvio}.\n` : ''}${['agradecimento', 'confirmarEntrevista'].includes(tipo) && extras.dataEntrevista ? `Data da entrevista: ${extras.dataEntrevista}.\n` : ''}${tipo === 'agradecimento' && extras.tema ? `Tema concreto da conversa a referir: ${extras.tema}.\n` : ''}
Vaga: ${vaga.role} na ${vaga.empresa}, ${vaga.cidade}${vaga.cidade ? ', ' : ''}${vaga.pais}.
${estrategia ? `Ângulo e pontos definidos pela estratega:\n${JSON.stringify(estrategia)}` : ''}
FACTOS permitidos (nada fora desta lista):\n${listaFactos}${naoFala}${extra}`
  const redator = await agente('redator', {
    ...base, temperatura: 0.7, maxTokens: 1800,
    sistema: `Escreves candidaturas de estágio em nome de uma estudante de Economia (a candidata é mulher: usa o feminino quando for preciso). Escreves só o corpo do texto: sem saudação, sem despedida, sem assinatura, sem assunto, sem títulos (exceto na preparação da entrevista) e sem comentários teus.
Usas apenas os factos fornecidos. Se um facto não existe, não o inventes nem o insinues. Não descrevas para que a candidata usou uma competência, nem tarefas ou resultados que não estejam nos factos: podes dizer que a competência é útil para a vaga («é uma base útil para o reporting»), mas nunca que a aplicou nisso. Prefere frases com ligações entre ideias a séries de frases curtas soltas, e varia o início das frases (nunca duas ou três seguidas a começar por «Eu»/«I»). Nomeia a função e a empresa logo no início, exceto nas notas de LinkedIn e na preparação da entrevista.${tipo === 'carta' ? ' Voz da carta: primeira pessoa, natural, direta e cordial, como uma pessoa que escreve com cuidado a quem não conhece; nunca como um relatório. Abre com a candidatura e uma razão específica tirada do anúncio (uma tarefa concreta da função), não com elogios à empresa. Não repitas o que o anúncio diz sobre a empresa («a X procura perfis…»). Usa no máximo duas experiências ou competências, cada uma ligada a uma tarefa da vaga, e não as enumeres todas: o CV já as tem. Não descrevas a carta nem o currículo («esta abordagem técnica coincide com…»). Cada frase tem de dizer algo novo. Fecha com a disponibilidade e um convite simples.' : ''}
Regras de estilo obrigatórias:\n${regras}${exemplo}`,
    mensagem: pedido(),
  })
  let corpo = limparCorpo(redator.saida)

  // 4. Dois revisores em paralelo, de famílias de modelos diferentes.
  const [rf, re] = await Promise.all([
    agente('revisorFactos', {
      ...base, json: true, temperatura: 0, maxTokens: 2200,
      sistema: `És revisor de factos, rigoroso e desconfiado. Para cada afirmação do texto sobre o que a candidata é, fez, sabe fazer, usa ou conseguiu (incluindo para que serve uma competência, tarefas, resultados e adjetivos de nível), indicas o facto que a sustenta: F1, F2... (lista numerada) ou "V" se for só uma descrição do que a vaga pede. Se não houver suporte literal, indicas "NENHUM". Uma competência listada («certificação em Python») não prova nenhuma utilização concreta («automatizar dados de mercado»): isso é "NENHUM". Afirmações sobre a empresa só valem se estiverem no anúncio. Em agradecimentos e confirmações de entrevista, o facto de a entrevista ter existido é um dado do pedido e não é uma afirmação a verificar; só o conteúdo da conversa (o que foi dito ou visto) precisa de tema real, caso contrário é "NENHUM". Em seguimentos e pedidos de feedback, o facto de ter havido candidatura ou resposta também é um dado. Frases de simples candidatura, disponibilidade ou fecho não são afirmações. Respondes em JSON válido.`,
      mensagem: `FACTOS da candidata (numerados):\n${factos.map((x, i) => `F${i + 1}: ${x}`).join('\n')}${naoFala}\n\nAnúncio:\n${textoDaVaga(vaga)}\n\n${extras.tema ? `Tema real da conversa: ${extras.tema}\n\n` : ''}Texto a rever:\n"""\n${corpo}\n"""\n\nDevolve JSON: {"afirmacoes": [{"trecho": "citação curta e exata do texto", "suporte": "F3" | "V" | "NENHUM"}]}. Inclui todas as afirmações relevantes.`,
    }).then((r) => {
      const sem = (r.saida.afirmacoes || []).filter((x) => /^nenhum$/i.test(String(x.suporte).trim()))
      return { ...r, saida: { aprovado: !sem.length, problemas: sem.map((x) => ({ trecho: x.trecho, motivo: 'afirmação sem suporte nos factos nem no anúncio: remove-a ou reduz-a ao que consta dos factos' })), afirmacoes: r.saida.afirmacoes } }
    }),
    agente('revisorEstilo', {
      ...base, json: true, temperatura: 0.2, maxTokens: 1400,
      sistema: `És revisor de estilo de textos de candidatura em ${LINGUA_NOME[lg]}. Avalias clareza, tom, concretude, repetições, erros de língua e cumprimento destas regras:\n${regras}\nTamanho pedido: ${t.palavras}${t.limite ? '' : ' palavras'}. Respondes em JSON válido.`,
      mensagem: `Tipo de documento: ${t.nome}.\nTexto a rever:\n"""\n${corpo}\n"""\n\nDevolve JSON: {"nota": número de 1 a 10, "problemas": [{"trecho": "...", "motivo": "...", "sugestao": "..."}]}. Só problemas reais; no máximo 6.`,
    }),
  ])

  // 5. Editor, com um segundo passo se o verificador de regras (sem IA) ainda encontrar avisos.
  const problemas = [
    ...((rf.saida.problemas || []).map((p) => `FACTO: «${p.trecho}» — ${p.motivo}`)),
    ...((re.saida.problemas || []).map((p) => `ESTILO: «${p.trecho}» — ${p.motivo}${p.sugestao ? ` (sugestão: ${p.sugestao})` : ''}`)),
  ]
  const editar = async (texto, lista, rotulo) => {
    const r = await agente('editor', {
      ...base, temperatura: 0.4, maxTokens: 1800, rotulo,
      sistema: `És editor final de candidaturas em ${LINGUA_NOME[lg]}. Reescreves o texto aplicando as correções pedidas. Mantém só factos da lista, remove qualquer afirmação não suportada, e respeita as regras:\n${regras}\nA candidata é mulher: usa o feminino (certificada, interessada). Ignora qualquer sugestão que introduza um erro de gramática. Mantém todos os parágrafos e o tamanho pedido; não cortes o parágrafo sobre o interesse na vaga. Se o texto exceder o tamanho, corta primeiro as frases que repetem o anúncio ou o parágrafo anterior e as listas de competências. Em textos curtos, não acrescentes frases novas e não mudes o assunto do texto (um agradecimento de entrevista continua a agradecer a entrevista; um seguimento continua a perguntar pela candidatura). Devolves apenas o texto final, sem saudação, despedida, assinatura nem comentários.`,
      mensagem: `FACTOS permitidos:\n${listaFactos}${naoFala}\n\n${extras.tema ? `Tema real da conversa (mantém-no no texto): ${extras.tema}\n\n` : ''}${extras.dataEntrevista ? `Data da entrevista (mantém-na): ${extras.dataEntrevista}\n\n` : ''}Texto atual:\n"""\n${texto}\n"""\n\nCorreções a aplicar:\n${lista.length ? lista.map((x) => `- ${x}`).join('\n') : '- Nenhuma correção pedida; confirma só que cumpre as regras.'}\n\nTamanho: ${t.palavras}${t.limite ? '' : ' palavras'}.`,
    })
    return limparCorpo(r.saida)
  }
  corpo = await editar(corpo, problemas, 'edição')
  if (tipo !== 'preparacao') corpo = await humanizar({ corpo, lg, apoio: `${textoDaVaga(vaga)}
${listaFactos}`, onEvento, signal })

  // 6. Verificador de regras (código, sem IA): corrige o que é seguro e devolve ao editor o resto.
  let avisos = []
  for (let volta = 0; volta < 3; volta++) {
    corpo = corrigir(corpo, lg, entidades)
    avisos = verificar(corpo, lg, entidades, tipo === 'preparacao' ? 'notas' : 'estrito')
    if (t.limite && corpo.length > t.limite) avisos.push(`tem ${corpo.length} caracteres e o limite é ${t.limite}`)
    { const a = avisoDeTamanho(corpo, tipo); if (a) avisos.push(a) }
    onEvento?.({ agente: 'verificador', estado: avisos.length ? 'avisos' : 'feito', avisos, volta })
    if (!avisos.length) break
    corpo = await editar(corpo, avisos.map((a) => `REGRA: ${orientacao(a)}`), `correção ${volta + 1}`)
  }
  corpo = corrigir(corpo, lg, entidades)
  avisos = verificar(corpo, lg, entidades, tipo === 'preparacao' ? 'notas' : 'estrito')
  if (t.limite && corpo.length > t.limite) avisos.push(`tem ${corpo.length} caracteres e o limite é ${t.limite}`)
  { const a = avisoDeTamanho(corpo, tipo); if (a) avisos.push(a) }

  // Segunda passagem do revisor de factos sobre o texto final: o que continuar sem suporte é apagado, não reescrito.
  let removidas = []
  if (!t.rapido) {
    try {
      const rf2 = await agente('revisorFactos', {
        ...base, json: true, temperatura: 0, maxTokens: 2200, rotulo: 'conferência final',
        sistema: 'És revisor de factos, rigoroso e desconfiado. Para cada afirmação do texto sobre o que a candidata é, fez, sabe fazer, usa ou conseguiu (incluindo para que serve uma competência, tarefas, resultados e adjetivos de nível), indicas o facto que a sustenta: F1, F2... ou "V" se for só o que a vaga pede, ou "NENHUM" se não houver suporte literal. Uma competência listada («certificação em Python») não prova nenhuma utilização concreta («automatizar processos»): isso é "NENHUM". Afirmações sobre a empresa só valem se estiverem no anúncio. Não são afirmações a verificar: frases de candidatura («candidato-me à função X»), de interesse pelas tarefas da função descritas no anúncio, de disponibilidade, de convite para conversar e de fecho. Só interessa o que se diz sobre o que a candidata é, fez, sabe fazer ou conseguiu. Respondes em JSON válido.',
        mensagem: `FACTOS da candidata (numerados):\n${factos.map((x, i) => `F${i + 1}: ${x}`).join('\n')}${naoFala}\n\nAnúncio:\n${textoDaVaga(vaga)}\n\nTexto a rever:\n\"\"\"\n${corpo}\n\"\"\"\n\nDevolve JSON: {"afirmacoes": [{"trecho": "citação exata e curta da frase", "suporte": "F3" | "V" | "NENHUM"}]}.`,
      })
      // Só se apagam afirmações sobre a candidata (nunca candidatura, interesse, disponibilidade ou fecho), no máximo duas.
      const protegida = /candidat|interessa|interest|dispon|available|conversa|entrevista|interview|cumprimentos|kind regards/i
      removidas = (rf2.saida.afirmacoes || []).filter((x) => /^nenhum$/i.test(String(x.suporte).trim()) && !protegida.test(String(x.trecho))).map((x) => x.trecho)
      if (removidas.length > 2) { avisos.push(`Confirma estas frases, sem suporte claro nos factos: ${removidas.map((x) => `«${x}»`).join(' ')}`); removidas = [] }
      if (removidas.length) {
        const novo = removerFrases(corpo, removidas)
        if (palavras(novo) >= 60) corpo = novo
        else removidas = []
      }
    } catch (e) { if (e?.name === 'AbortError') throw e }
  }
  if (removidas.length) avisos.push(`Apaguei ${removidas.length === 1 ? 'uma frase' : `${removidas.length} frases`} sem suporte nos factos do perfil: ${removidas.map((x) => `«${x}»`).join(' ')}`)

  return {
    texto: montarDocumento({ corpo, tipo, lingua: lg, vaga, perfil, contacto: extras.contacto }),
    corpo, lingua: lg, avisos, briefing, problemasFactos: rf.saida.problemas || [], notaEstilo: re.saida.nota ?? null,
  }
}

/* ---------------- carta de apresentação ---------------- */

/**
 * A carta é montada por código. As frases sobre a candidata saem diretamente dos factos do perfil, com frases fixas, por isso
 * não podem inventar tarefas nem resultados. O modelo escreve só o que vem do anúncio: a razão do interesse e as tarefas da vaga
 * a que cada facto responde. Isto dá uma carta curta e verdadeira; o tom vem da frase de interesse.
 */
async function gerarCarta({ vaga, perfil, lg, completos, extras, onEvento, signal, briefing: briefingFeito }) {
  const base = { onEvento, signal }
  const en = lg === 'en'
  const anuncio = textoDaVaga(vaga)
  const entidades = [vaga.empresa, vaga.role, vaga.cidade, perfil?.nome].filter(Boolean)
  const regras = REGRAS_ESTILO[lg].map((x) => `- ${x}`).join('\n')
  const comp = perfil?.competencias || {}
  const exp = perfil?.experiencias || {}
  const org = exp.logistica_organizacao ? (en ? ` at ${exp.logistica_organizacao}` : `, na ${exp.logistica_organizacao}`) : ''
  const k = (o, n) => o?.[`${n}_${en ? 'en' : 'pt'}`]

  // Factos que a carta pode usar, com um código para o modelo escolher.
  const competencias = Object.fromEntries(['excel', 'python', 'powerpoint'].map((n) => [n, k(comp, n)]).filter(([, t]) => t))
  const experiencias = Object.fromEntries(['logistica', 'fundraising', 'voluntariado'].map((n) => [n, (k(exp, n) || '').replace('{org}', org)]).filter(([, t]) => t))
  if (!Object.keys(competencias).length && !Object.keys(experiencias).length) throw new Error('O perfil não tem competências nem experiências para a carta.')

  const briefing = briefingFeito || (await agente('analista', {
    ...base, json: true, temperatura: 0.2, maxTokens: 1800,
    sistema: 'És analista de recrutamento. Lês um anúncio de estágio e extrais, só a partir do texto dado, o que a equipa procura. Não inventes nada que não esteja no anúncio; se faltar informação, escreve "não indicado". Respondes sempre em JSON válido.',
    mensagem: `Anúncio:\n${anuncio}\n\nDevolve JSON com estas chaves: "resumo_da_funcao" (2 frases), "competencias_chave" (lista de até 6), "palavras_chave" (lista de até 8), "tom_da_empresa" (1 frase), "o_que_a_equipa_procura" (1 frase), "lacunas_provaveis" (lista do que uma recém-licenciada em Economia pode não ter para esta vaga), "pergunta_a_responder" (a pergunta que o texto tem de responder ao leitor).`,
  })).saida

  const lingua = en ? 'British English' : 'português de Portugal (Acordo Ortográfico de 1990)'
  const listaCod = (o) => Object.entries(o).map(([c, t]) => `${c} = ${t}`).join('; ') || 'none'
  // Em inglês, o pedido inteiro é escrito em inglês: se estiver em português, os modelos respondem em português.
  const pedidoEn = (aviso = '') => agente('estratega', {
    ...base, json: true, temperatura: 0.5, maxTokens: 1200, rotulo: aviso ? 'correção' : undefined,
    sistema: `You help an Economics student write a short, truthful cover letter. You choose what the role asks for and write, in British English, only the parts that come from the advert. You write nothing about the candidate's past: the sentences about her are assembled separately from facts. Tone: formal, polite and human, in the first person. Every value you return must be in British English.\n${regras}`,
    mensagem: `Advert:\n${anuncio}\n\nBriefing:\n${JSON.stringify(briefing)}\n\nSkills available (codes): ${listaCod(competencias)}\nExperiences available (codes): ${listaCod(experiencias)}\n${extras.motivo ? `Real reason about the company given by the admin: ${extras.motivo}\n` : ''}${aviso ? `\nFix this from your previous answer: ${aviso}\n` : ''}
Return JSON with these keys (the values in English, the codes exactly as given):
"tarefa_interesse": a short noun phrase (3 to 8 words) taken from the advert, naming the task or aspect of the role that attracts her most (for example "the analysis of costs and margins"; it starts with an article, has no verb and no people's names).
"razao_interesse": one short clause (8 to 18 words), first person, saying why that task interests her, tied to enjoying working with numbers and deciding with them (for example "I enjoy turning numbers into decisions the team can use"). One clause only, no extra commas, no repeating the task, nothing about her past, no praise of the company, none of "passionate", "dynamic" or "crucial".
"competencias": a list of 1 to 3 skill codes, the most useful for this role.
"tarefa_competencias": a short noun phrase from the advert saying what those skills help to do (for example "budget monitoring and management reports"; no verb).
"experiencia": the code of the most relevant experience for this role (or "" if none fits).`,
  })
  const pedidoPt = (aviso = '') => agente('estratega', {
    ...base, json: true, temperatura: 0.5, maxTokens: 1200, rotulo: aviso ? 'correção' : undefined,
    sistema: `Ajudas uma estudante de Economia a escrever uma carta de apresentação curta e verdadeira. Escolhes o que a vaga pede e escreves, em ${lingua}, só as partes que vêm do anúncio. Não escreves nada sobre o passado da candidata: as frases sobre ela são montadas à parte, a partir de factos. Tom formal, educado e humano, na primeira pessoa.\n${regras}`,
    mensagem: `Anúncio:\n${anuncio}\n\nBriefing:\n${JSON.stringify(briefing)}\n\nCompetências disponíveis (códigos): ${Object.entries(competencias).map(([c, t]) => `${c} = ${t}`).join('; ') || 'nenhuma'}\nExperiências disponíveis (códigos): ${Object.entries(experiencias).map(([c, t]) => `${c} = ${t}`).join('; ') || 'nenhuma'}\n${extras.motivo ? `Motivo real indicado pelo admin sobre a empresa: ${extras.motivo}\n` : ''}${aviso ? `\nCorrige isto na tua resposta anterior: ${aviso}\n` : ''}
Devolve JSON com:
"tarefa_interesse": uma expressão nominal curta (3 a 8 palavras), tirada do anúncio, com a tarefa ou o aspeto da função que mais a atrai (por exemplo «a análise de custos e margens»; começa pelo artigo e não tem verbo nem nomes de pessoas).
"razao_interesse": uma oração curta (8 a 18 palavras), na primeira pessoa, que diga porque essa tarefa lhe interessa, ligada ao gosto de trabalhar com números e decidir com eles (por exemplo «gosto de transformar números em decisões que a equipa possa usar»). Só uma oração, sem vírgulas a mais, sem repetir a tarefa, sem falar do passado dela, sem elogios à empresa, sem «apaixonada», «dinâmico» ou «crucial».
"competencias": lista com 1 a 3 códigos das competências mais úteis para esta vaga.
"tarefa_competencias": uma expressão nominal curta, tirada do anúncio, que diga o que essas competências ajudam a fazer (por exemplo «o acompanhamento orçamental e os relatórios de gestão»; sem verbo).
"experiencia": o código da experiência mais relevante para esta vaga (ou "" se nenhuma servir).`,
  })
  const pedido = en ? pedidoEn : pedidoPt
  let r = (await pedido()).saida

  // Montagem
  const chave = (c, o) => (typeof c === 'string' && c in o ? c : null)
  const limpo = (t) => String(t || '').replace(/\s+/g, ' ').replace(/[.;]+$/, '').trim()
  const corpoDe = (r) => {
    const cs = [...new Set(lista(r.competencias).map((c) => chave(String(c).toLowerCase(), competencias)).filter(Boolean))].slice(0, 3)
    const e = chave(String(r.experiencia || '').toLowerCase(), experiencias)
    const tc = limpo(r.tarefa_competencias)
    const ti = limpo(r.tarefa_interesse).replace(/^(a|o|as|os)\s+/i, (m) => m.toLowerCase())
    const ri = limpo(r.razao_interesse).replace(/^porque\s+/i, '').replace(/^(?!I\b|I')./, (c) => c.toLowerCase())
    const interesse = ti && ri ? (en ? `I am drawn to ${ti} because ${ri}.` : `${/^(as|os)\s/i.test(ti) ? 'Interessam-me' : 'Interessa-me'} ${ti}, porque ${ri}.`) : ''
    const juntar = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} ${en ? 'and' : 'e'} ${xs[xs.length - 1]}` : xs[0])
    const p1 = en
      ? `I am applying for the ${vaga.role} position at ${vaga.empresa}, starting in January 2027, when I finish my Economics degree at Nova SBE. ${interesse}`
      : `Candidato-me à função de ${vaga.role} na ${vaga.empresa}, com início em janeiro de 2027, quando termino a licenciatura em Economia na Nova SBE. ${interesse}`
    const frases = []
    if (cs.length) {
      // Certificações numa frase («Tenho…») e o PowerPoint noutra («Utilizo…»), para a gramática ficar certa.
      const certs = cs.filter((c) => c !== 'powerpoint').map((c) => competencias[c])
      const pp = cs.includes('powerpoint') ? competencias.powerpoint : null
      const base = tc ? (en ? `, a useful base for ${tc}` : `, uma base útil para ${tc}`) : ''
      if (certs.length) frases.push(en ? `I hold ${juntar(certs)}${base}.` : `Tenho ${juntar(certs)}${base}.`)
      if (pp) frases.push(en ? `I use ${pp.replace(/^PowerPoint/, 'PowerPoint')}${certs.length ? '' : base}.` : `Utilizo ${pp}${certs.length ? '' : base}.`)
    }
    if (e) {
      const t = experiencias[e]
      frases.push(`${t[0].toUpperCase()}${t.slice(1)}.`)
    }
    const pideIngles = /ingl|english/i.test(`${vaga.idiomas || ''} ${vaga.requisitos || ''}`) || vaga.lingua === 'EN'
    if (pideIngles) frases.push(en ? 'I speak English at C1 level (Cambridge) and Portuguese as my first language.' : 'Falo português como língua materna e inglês com nível C1 (Cambridge).')
    const d = perfil?.disponibilidade || {}
    const p3 = en
      ? `I am available for a ${d.duracao_en || 'six-month'} internship from ${d.inicio_en || 'January 2027'} and would be glad to talk, in person or online, whenever suits you best.`
      : `Estou disponível para um estágio de ${d.duracao_pt || 'seis meses'} a partir de ${d.inicio_pt || 'janeiro de 2027'} e agradeço a oportunidade de conversar, presencialmente ou online, na altura que for mais conveniente.`
    return [p1, frases.join(' '), p3].filter(Boolean).join('\n\n')
  }
  let corpo = corpoDe(r)
  const linguaErrada = (c) => en && /[áàâãéêíóõúç]|\b(gosto|para|uma|dados|equipa|decisões|análise|avaliação|pesquisa)\b/i.test(c.replace(/Constança/g, ''))
  const defeito = (c) => /Economia-me|[,;][A-ZÁÉÍÓÚ]|porque\s+(me\s+)?interessa|because\s+I\s+am\s+drawn/i.test(c) || !/Interessam?-me|I am drawn to/.test(c)
  for (let tentativa = 0; tentativa < 2 && (defeito(corpo) || linguaErrada(corpo)); tentativa++) {
    r = (await pedido(linguaErrada(corpo) ? 'escreve todas as partes em inglês britânico, sem nenhuma palavra em português' : 'a razão do interesse tem de ser uma única oração gramaticalmente correta')).saida
    corpo = corpoDe(r)
  }

  // Verificação de regras (sem IA) sobre a parte escrita pelo modelo; uma volta de correção.
  let avisos = verificar(corpo, lg, entidades, 'estrito')
  onEvento?.({ agente: 'verificador', estado: avisos.length ? 'avisos' : 'feito', avisos, volta: 0 })
  if (avisos.length) {
    r = (await pedido(avisos.join('; '))).saida
    corpo = corpoDe(r)
  }
  { const antes = corpo; const h = await humanizar({ corpo, lg, apoio: `${anuncio}
${JSON.stringify(competencias)}
${JSON.stringify(experiencias)}`, onEvento, signal }); const hc = corrigir(h.replace(/‑/g, '-'), lg, entidades); if (h !== antes && verificar(hc, lg, entidades, 'estrito').length === 0) corpo = hc }
  corpo = corrigir(corpo.replace(/‑/g, '-'), lg, entidades)
  avisos = verificar(corpo, lg, entidades, 'estrito')
  onEvento?.({ agente: 'verificador', estado: avisos.length ? 'avisos' : 'feito', avisos, volta: 1 })
  { const a = avisoDeTamanho(corpo, 'carta'); if (a) avisos.push(a) }

  return {
    texto: montarDocumento({ corpo, tipo: 'carta', lingua: lg, vaga, perfil, contacto: extras.contacto }),
    corpo, lingua: lg, avisos, briefing, problemasFactos: [], notaEstilo: null,
    mensagemFactos: 'As frases sobre a candidata vêm só dos factos do perfil (montadas por código). O modelo escreveu apenas a razão do interesse e as tarefas da vaga.',
  }
}

/* ---------------- preparação da entrevista ---------------- */

const limpa = (t) => t.replace(/^\s*(?:\d+[.)]\s+)+/, '').replace(/&amp;/g, '&').replace(/[.;]+$/, '').trim()
const lista = (x) => (Array.isArray(x) ? x : x ? [x] : [])
const txt = (x) => (x == null ? '' : typeof x === 'string' ? x : Array.isArray(x) ? x.map(txt).join('; ') : typeof x === 'object' ? Object.values(x).map(txt).join(' ') : String(x))
const NIVEL_CONF = { alta: 'conhecimento sólido', media: 'conhecimento geral', baixa: 'palpite: confirmar' }

/**
 * Guia de entrevista em várias etapas, cada uma com um agente: o investigador explica a empresa e o processo, a estratega liga o
 * currículo à vaga, o preparador escreve apresentação e perguntas, o autor cria um caso prático e o revisor refaz as contas.
 * O texto final é montado por código para ter sempre a mesma estrutura.
 */
async function gerarPreparacao({ vaga, perfil, lg, completos, extras, onEvento, signal, briefing: briefingFeito }) {
  const base = { onEvento, signal }
  const { factos, semFalar } = completos
  const listaFactos = factos.map((x, i) => `F${i + 1}: ${x}`).join('\n')
  const naoFala = semFalar.length ? `\nLínguas que NÃO fala: ${semFalar.join(', ')}.` : ''
  const entidades = [vaga.empresa, vaga.role, vaga.cidade, perfil?.nome].filter(Boolean)
  const anuncio = textoDaVaga(vaga)
  const lingEntrevista = lg === 'pt' ? 'português de Portugal' : 'inglês britânico'
  const regraGeral = 'Escreve em português de Portugal (Acordo Ortográfico de 1990), sem travessões, sem brasileirismos. A candidata é mulher. Respondes em JSON válido.'

  // 1. Analista (reaproveitado se já existir)
  const briefing = briefingFeito || (await agente('analista', {
    ...base, json: true, temperatura: 0.2, maxTokens: 1800,
    sistema: 'És analista de recrutamento. Lês um anúncio de estágio e extrais, só a partir do texto dado, o que a equipa procura. Não inventes nada que não esteja no anúncio; se faltar informação, escreve "não indicado". Respondes sempre em JSON válido.',
    mensagem: `Anúncio:\n${anuncio}\n\nDevolve JSON com estas chaves: "resumo_da_funcao" (2 frases), "competencias_chave" (lista de até 6), "palavras_chave" (lista de até 8), "tom_da_empresa" (1 frase), "o_que_a_equipa_procura" (1 frase), "lacunas_provaveis" (lista do que uma recém-licenciada em Economia pode não ter para esta vaga), "pergunta_a_responder" (a pergunta que o texto tem de responder ao leitor).`,
  })).saida

  // 2. Investigador: a empresa e o processo (conhecimento geral dos modelos, marcado com o grau de confiança)
  const empresa = (await agente('investigador', {
    ...base, json: true, temperatura: 0.2, maxTokens: 3200,
    sistema: `És investigador de empresas para preparação de entrevistas de estágio e de primeiro emprego. Explicas a empresa com o que realmente sabes e, para cada bloco, indicas a confiança ("alta", "media" ou "baixa"). Se não reconheces a empresa com segurança, diz-o com confiança "baixa" e descreve só o que o anúncio permite, sem preencher com palpites (nem sobre sede, escritórios, fundos ou clientes). Para o local usa apenas o do anúncio. Não inventes números, datas, nomes de pessoas, notícias recentes nem casos reais: se não tens a certeza, diz-o e escreve «confirmar no site». O processo de seleção e os casos habituais descreves como tendência para este tipo de empresa e de vaga, não como facto garantido. ${regraGeral}`,
    mensagem: `Empresa: ${vaga.empresa}\nFunção: ${vaga.role}\nLocal: ${[vaga.cidade, vaga.pais].filter(Boolean).join(', ')}\n\nAnúncio:\n${anuncio}\n\nBriefing:\n${JSON.stringify(briefing)}\n\nDevolve JSON com:
"o_que_e" (3 a 4 frases: o que a empresa faz, para quem, como ganha dinheiro, em que mercados),
"posicionamento" (2 frases: onde se situa no setor e em que se distingue),
"cultura_e_valores" (2 frases),
"como_a_equipa_trabalha" (2 frases sobre a área desta função),
"processo_tipico" (lista de 3 a 6 fases habituais, por exemplo triagem do CV, teste online, entrevista com RH, entrevista técnica ou caso, dia de avaliação, cada uma com 1 frase),
"tipos_de_casos" (lista de 3 a 5 objetos {"tipo": "ex.: avaliação por múltiplos, estimativa de mercado, caso de Excel, caso de negócio, teste de raciocínio numérico", "como_e": "1 frase", "o_que_avaliam": "1 frase"}),
"temas_a_estudar" (lista de 5 a 8 conceitos ou temas técnicos que convém rever),
"confianca" ({"empresa": "alta|media|baixa", "processo": "alta|media|baixa"}),
"confirmar_no_site" (lista de 3 a 5 coisas a verificar no site da empresa ou no LinkedIn antes da entrevista).`,
  })).saida

  // 3. Estratega: o que do currículo vai agradar
  const estrategia = (await agente('estratega', {
    ...base, json: true, temperatura: 0.3, maxTokens: 2600,
    sistema: `És estratega de entrevistas. Ligas os FACTOS da candidata ao que a vaga e a empresa valorizam, para preparar a entrevista. Regras absolutas: usa só factos da lista (cita o número F1, F2...); não inventes médias, projetos, estágios, números, tecnologias nem resultados; não digas para que a candidata aplicou uma competência se o facto não o diz. ${regraGeral}`,
    mensagem: `Anúncio:\n${anuncio}\n\nBriefing:\n${JSON.stringify(briefing)}\n\nPerfil da empresa:\n${JSON.stringify({ o_que_e: empresa.o_que_e, cultura: empresa.cultura_e_valores, equipa: empresa.como_a_equipa_trabalha })}\n\nFACTOS verdadeiros da candidata:\n${listaFactos}${naoFala}\n\n${extras.motivo ? `Motivo real indicado pelo admin: ${extras.motivo}\n\n` : ''}Devolve JSON com:
"pontos_fortes" (lista de 4 a 6 objetos {"facto": "F3", "o_que_mostrar": "o que dizer ou destacar", "porque_a_empresa_gosta": "ligação concreta ao anúncio ou à empresa"}, ordenados do que mais pesa para o que menos),
"o_que_destacar_no_cv" (lista de 3 a 5 frases curtas sobre o que pôr primeiro no CV e na conversa),
"fraquezas_e_respostas" (lista de 3 a 4 objetos {"fraqueza": "lacuna real para esta vaga", "como_responder": "resposta honesta, sem inventar, que mostra como compensa"}),
"historias" (lista de 2 a 3 objetos {"facto": "F5", "tema": "ex.: trabalho em equipa, liderança, prazos", "esqueleto": "situação, tarefa, ação e resultado. Escreve apenas o que o facto diz literalmente; tudo o resto (o que fez em concreto, ferramentas, números, resultado) fica como [completar: pergunta a que ela deve responder]. Não inventes nada"}).`,
  })).saida

  // 4. Preparador: apresentação, perguntas e respostas-modelo
  const prep = (await agente('preparador', {
    ...base, json: true, temperatura: 0.5, maxTokens: 4200,
    sistema: `Preparas uma estudante de Economia para uma entrevista de estágio. Escreves em português de Portugal (Acordo Ortográfico de 1990) para ela estudar, mas as falas que ela dirá na entrevista ficam em ${lingEntrevista}. As falas dela (apresentação e respostas) são formais, educadas e soam a uma pessoa real, não a um texto gerado. Regras de estilo:\n${REGRAS_ESTILO[lg].map((x) => `- ${x}`).join('\n')}\nNas contas escreve «menos» por extenso ou usa o sinal −, nunca travessões. Usas só os factos da lista nas respostas dela. Não aumentes o nível de uma competência (se o facto diz «certificação», não escrevas «domínio avançado»). Para tudo o que só ela sabe, deixa [completar: o que escrever]. Nunca inventes tarefas, ações, resultados, números nem sistemas usados: nunca inventes experiências, números, médias, tecnologias nem resultados; onde falte um detalhe que só ela sabe, escreve [completar]. Nas perguntas técnicas dás a resposta correta e completa, com conceitos exatos. Respondes em JSON válido.`,
    mensagem: `Vaga:\n${anuncio}\n\nPontos fortes definidos:\n${JSON.stringify(estrategia.pontos_fortes)}\nHistórias:\n${JSON.stringify(estrategia.historias)}\nFraquezas:\n${JSON.stringify(estrategia.fraquezas_e_respostas)}\nTemas a estudar nesta empresa:\n${JSON.stringify(empresa.temas_a_estudar)}\n\nFACTOS permitidos (nada fora desta lista):\n${listaFactos}${naoFala}\n\nDevolve JSON com:
"apresentacao" (texto falado de 60 segundos, cerca de 140 a 170 palavras, em ${lingEntrevista}: quem é, o curso, dois ou três factos que importam para esta vaga, porque esta função e esta empresa, e a disponibilidade),
"perguntas_motivacao" (lista de 3 objetos {"pergunta", "o_que_avaliam", "resposta_modelo": 4 a 6 frases em ${lingEntrevista}, com [completar] onde faltar um detalhe pessoal}),
"perguntas_comportamentais" (lista de 4 objetos {"pergunta", "o_que_avaliam", "historia_a_usar": facto F# e esqueleto STAR com [completar: ...] em tudo o que o facto não diz. Usa factos diferentes em perguntas diferentes}),
"perguntas_tecnicas" (lista de 5 objetos {"pergunta": pergunta que esta função e esta empresa costumam fazer a quem acabou Economia, "resposta_modelo": resposta correta de 3 a 6 frases, "dica": 1 frase}),
"perguntas_para_fazer" (lista de 5 perguntas inteligentes à equipa, específicas para esta função, sem inventar factos sobre a empresa),
"antes_do_dia" (lista de 6 a 8 tarefas concretas de preparação, com tempo estimado),
"no_dia" (lista de 4 a 5 conselhos práticos para esta entrevista).`,
  })).saida

  // 5. Caso prático: gerado por código (números e contas certos por construção), adaptado à área da vaga.
  const casoFinal = gerarCaso(vaga)
  const caso = { correcoes: [] }

  // 6. Revisor de factos sobre o que se diz da candidata
  const faladoDela = [
    prep.apresentacao,
    ...lista(prep.perguntas_motivacao).map((q) => q.resposta_modelo),
    ...lista(prep.perguntas_comportamentais).map((q) => q.historia_a_usar),
    ...lista(estrategia.pontos_fortes).map((p) => p.o_que_mostrar),
    ...lista(estrategia.historias).map((h) => h.esqueleto),
  ].map(txt).filter(Boolean).join('\n---\n')
  const rf = await agente('revisorFactos', {
    ...base, json: true, temperatura: 0, maxTokens: 2200,
    sistema: 'És revisor de factos, rigoroso e desconfiado. Para cada afirmação sobre o que a candidata é, fez, sabe fazer, usa ou conseguiu, indicas o facto que a sustenta: F1, F2... ou "V" se for só o que a vaga pede, ou "NENHUM" se não houver suporte literal. Uma competência listada não prova uma utilização concreta. Texto marcado com [completar] é espaço por preencher e não é afirmação. Respondes em JSON válido.',
    mensagem: `FACTOS da candidata (numerados):\n${listaFactos}${naoFala}\n\nAnúncio:\n${anuncio}\n\nTexto a rever:\n"""\n${faladoDela}\n"""\n\nDevolve JSON: {"afirmacoes": [{"trecho": "citação curta e exata", "suporte": "F3" | "V" | "NENHUM"}]}.`,
  })
  const semSuporte = lista(rf.saida.afirmacoes).filter((x) => /^nenhum$/i.test(String(x.suporte).trim()))

  // 6b. Humanizador: as falas que ela vai dizer passam pelas regras de estilo (verificador sem IA + editor).
  let falas = { apresentacao: txt(prep.apresentacao), motivacao: lista(prep.perguntas_motivacao).map((q) => txt(q.resposta_modelo)) }
  const avisosFalas = () => verificar([falas.apresentacao, ...falas.motivacao].join('\n\n'), lg, entidades, 'estrito')
  for (let volta = 0; volta < 2; volta++) {
    falas = { apresentacao: corrigir(falas.apresentacao, lg, entidades), motivacao: falas.motivacao.map((x) => corrigir(x, lg, entidades)) }
    const av = avisosFalas()
    onEvento?.({ agente: 'verificador', estado: av.length ? 'avisos' : 'feito', avisos: av, volta })
    if (!av.length) break
    const r = await agente('editor', {
      ...base, json: true, temperatura: 0.4, maxTokens: 3000, rotulo: `falas ${volta + 1}`,
      sistema: `És editor de falas para entrevistas, em ${LINGUA_NOME[lg]}. Reescreves cada texto para soar a uma pessoa formal, educada e concreta, e não a texto gerado por IA. Regras:\n${REGRAS_ESTILO[lg].map((x) => `- ${x}`).join('\n')}\nMantém todos os factos e todos os marcadores [completar: ...] tal como estão; não acrescentes factos, números nem tarefas. A candidata é mulher. Respondes em JSON válido.`,
      mensagem: `FACTOS permitidos:\n${listaFactos}${naoFala}\n\nTextos atuais:\n${JSON.stringify(falas)}\n\nAvisos a corrigir:\n${av.map((a) => `- ${a}`).join('\n')}\n\nDevolve JSON com a mesma estrutura: {"apresentacao": "...", "motivacao": ["...", "...", "..."]} (mesmo número de respostas).`,
    })
    if (typeof r.saida?.apresentacao === 'string' && Array.isArray(r.saida?.motivacao) && r.saida.motivacao.length === falas.motivacao.length) {
      falas = { apresentacao: r.saida.apresentacao, motivacao: r.saida.motivacao.map(txt) }
    }
  }
  prep.apresentacao = falas.apresentacao
  lista(prep.perguntas_motivacao).forEach((q, i) => { q.resposta_modelo = falas.motivacao[i] })

  // 7. Montagem em Markdown, por código
  const L = (a, f) => lista(a).map(f).filter(Boolean).join('\n')
  const bullet = (a) => L(a, (x) => `- ${limpa(txt(x))}`)
  const num = (a) => L(a, (x, i) => `${i + 1}. ${limpa(txt(x))}`)
  const conf = empresa.confianca || {}
  const factoTexto = (ref) => { const m = /F(\d+)/.exec(String(ref || '')); return m ? factos[Number(m[1]) - 1] : null }
  const fase = (f) => (f && typeof f === 'object' ? `${txt(f.fase || f.etapa || Object.values(f)[0])}: ${txt(f.descricao || Object.values(f)[1] || '')}` : f)
  const c = casoFinal
  const partes = [
    `# Preparação da entrevista: ${vaga.role}, ${vaga.empresa}\n\n> Guia de estudo gerado por IA. A parte sobre a empresa e o processo vem de conhecimento geral dos modelos e não substitui o site da empresa: confirma os pontos de «Confirmar antes de ir». Tudo o que diz respeito à candidata vem só do perfil.`,
    `## 1. A empresa em 1 minuto\n\n${txt(empresa.o_que_e)}\n\n**Posicionamento.** ${txt(empresa.posicionamento)}\n\n**Cultura e valores.** ${txt(empresa.cultura_e_valores)}\n\n**A equipa desta função.** ${txt(empresa.como_a_equipa_trabalha)}\n\n_Confiança: ${NIVEL_CONF[String(conf.empresa).toLowerCase()] || 'a confirmar'}._\n\n**Confirmar antes de ir:**\n${bullet(empresa.confirmar_no_site)}`,
    `## 2. O que o teu currículo tem que a empresa vai gostar\n\n${L(estrategia.pontos_fortes, (p, i) => `${i + 1}. **${txt(p.o_que_mostrar)}**${factoTexto(p.facto) ? ` (do perfil: ${factoTexto(p.facto)})` : ''}\n   - Porque conta aqui: ${txt(p.porque_a_empresa_gosta)}`)}\n\n**O que pôr primeiro no CV e na conversa:**\n${bullet(estrategia.o_que_destacar_no_cv)}\n\n**Pontos fracos prováveis e como responder:**\n${L(estrategia.fraquezas_e_respostas, (f) => `- ${txt(f.fraqueza)}\n  - Resposta: ${txt(f.como_responder)}`)}`,
    `## 3. Como costuma ser o processo\n\n${num(lista(empresa.processo_tipico).map(fase))}\n\n_Confiança: ${NIVEL_CONF[String(conf.processo).toLowerCase()] || 'a confirmar'}. Pergunta ao recrutador que fases esperar._\n\n### Casos que costumam aparecer\n\n${L(empresa.tipos_de_casos, (x) => `- **${txt(x.tipo)}.** ${txt(x.como_e)} _Avaliam: ${limpa(txt(x.o_que_avaliam))}._`)}\n\n**Temas a rever:** ${lista(empresa.temas_a_estudar).map((x) => limpa(txt(x))).join('; ')}.`,
    `## 4. Caso prático para treinar\n\n**${txt(c.titulo)}** (${txt(c.tipo)}, cerca de ${txt(c.duracao_minutos)} minutos). _Caso fictício, criado para treino._\n\n**Enunciado**\n\n${txt(c.enunciado)}\n\n**Dados**\n\n${L(c.dados, (d) => `- ${txt(d.item)}: ${txt(d.valor)}`)}\n\n**Perguntas**\n\n${num(c.perguntas)}\n\nTenta responder em voz alta, com o relógio, antes de abrir a solução.\n\n**Estrutura recomendada**\n\n${num(c.estrutura_recomendada)}\n\n**Solução passo a passo**\n\n${num(c.solucao)}\n\n**Conclusão a dizer**\n\n${txt(c.resposta_final)}\n\n**Erros comuns:**\n${bullet(c.erros_comuns)}\n\n**Como te avaliam:** ${lista(c.o_que_avaliam).map((x) => limpa(txt(x))).join('; ')}.\n\n**Variação difícil:** ${txt(c.variacao_dificil)}`,
    `## 5. Apresentação de 60 segundos\n\n${txt(prep.apresentacao)}`,
    `## 6. Perguntas de motivação\n\n${L(prep.perguntas_motivacao, (q, i) => `**${i + 1}. ${txt(q.pergunta)}**\n\n_O que avaliam:_ ${txt(q.o_que_avaliam)}\n\n${txt(q.resposta_modelo)}`)}`,
    `## 7. Perguntas comportamentais\n\n${L(prep.perguntas_comportamentais, (q, i) => `**${i + 1}. ${txt(q.pergunta)}**\n- O que avaliam: ${txt(q.o_que_avaliam)}\n- História a usar: ${txt(q.historia_a_usar)}`)}`,
    `## 8. Perguntas técnicas\n\n${L(prep.perguntas_tecnicas, (q, i) => `**${i + 1}. ${txt(q.pergunta)}**\n\n${txt(q.resposta_modelo)}\n\n_Dica: ${txt(q.dica)}_`)}`,
    `## 9. Perguntas a fazer à equipa\n\n${num(prep.perguntas_para_fazer)}`,
    `## 10. Plano de preparação\n\n**Antes do dia:**\n${bullet(prep.antes_do_dia)}\n\n**No dia:**\n${bullet(prep.no_dia)}`,
  ]
  let corpo = partes.join('\n\n')

  // Nas contas, «–» ou «-» a separar números é um sinal de menos: protege-o antes de limpar travessões.
  corpo = corpo.split('\n').map((l) => (/[=×÷]/.test(l) ? l.replace(/\s[–—-]\s/g, ' − ') : l)).join('\n')
  corpo = corrigir(corpo, 'pt', entidades)
  const avisos = verificar(corpo, 'pt', entidades, 'notas')
  onEvento?.({ agente: 'verificador', estado: avisos.length ? 'avisos' : 'feito', avisos, volta: 0 })
  const problemasFactos = semSuporte.map((x) => ({ trecho: x.trecho, motivo: 'afirmação sobre a candidata sem suporte nos factos do perfil' }))
  semSuporte.forEach((x) => avisos.push(`Rever (sem suporte no perfil): «${x.trecho}»`))
  avisosFalas().forEach((a) => avisos.push(`Nas falas: ${a}`))
  if (lista(caso.correcoes).length) avisos.push(`O revisor corrigiu o caso: ${lista(caso.correcoes).map(txt).join('; ')}`)

  return {
    texto: corpo, corpo, lingua: lg, avisos, briefing, problemasFactos, notaEstilo: null,
    mensagemFactos: problemasFactos.length ? `O revisor de factos apontou ${problemasFactos.length} ${problemasFactos.length === 1 ? 'frase' : 'frases'} sobre a candidata sem suporte no perfil. Estão listadas abaixo: confirma-as ou apaga-as.` : null,
  }
}


/* ---------------- gestão: plano do dia ---------------- */

const ACOES = ['candidatar', 'seguimento', 'preparar-entrevista', 'rever-texto', 'confirmar-vaga', 'marcar-sem-resposta']

/**
 * `dados`: instantâneo do que está em curso (ver Assistente.jsx). Dois agentes: o gestor propõe, o auditor confere
 * o plano contra os dados e corrige ids, prazos e prioridades.
 */
export async function gerarPlano({ dados, onEvento, signal }) {
  const base = { onEvento, signal }
  const esquema = `{"resumo": "2 frases", "prioridades": [{"vagaId": número, "acao": "${ACOES.join('|')}", "porque": "1 frase com o dado que justifica", "minutos": número}], "alertas": ["..."]}`
  const rascunho = (await agente('gestor', {
    ...base, json: true, temperatura: 0.2, maxTokens: 2200,
    sistema: `És o gestor de candidaturas de uma estudante de Economia que procura estágio a começar em janeiro de 2027. Ordenas o trabalho de hoje por urgência (prazos, seguimentos em atraso, entrevistas) e depois por valor (probabilidade × interesse). Máximo de 8 prioridades, cabem em cerca de 3 horas. Usa apenas vagas e datas que estão nos dados. Respondes em JSON válido.`,
    mensagem: `Hoje é ${dados.hoje}.\n\nDados:\n${JSON.stringify(dados.itens)}\n\nTotais: ${JSON.stringify(dados.totais)}\n\nDevolve JSON no formato ${esquema}. "porque" tem de citar o dado (por exemplo "prazo termina em 3 dias", "seguimento em atraso há 4 dias").`,
  })).saida
  const final = (await agente('auditor', {
    ...base, json: true, temperatura: 0.1, maxTokens: 2200,
    sistema: 'És auditor de planos de trabalho. Confirmas cada prioridade contra os dados: o vagaId existe, a ação faz sentido para o estado dessa vaga, o prazo ou atraso citado é verdadeiro, e a ordem respeita a urgência. Corriges o que estiver errado e removes o que não tenha suporte. Respondes em JSON válido.',
    mensagem: `Hoje é ${dados.hoje}.\nDados:\n${JSON.stringify(dados.itens)}\n\nPlano a auditar:\n${JSON.stringify(rascunho)}\n\nDevolve o plano corrigido no formato ${esquema}, mais a chave "correcoes" (lista do que mudaste, vazia se nada).`,
  })).saida
  const ids = new Set(dados.itens.map((i) => i.vagaId))
  final.prioridades = (final.prioridades || []).filter((p) => ids.has(Number(p.vagaId)) && ACOES.includes(p.acao)).map((p) => ({ ...p, vagaId: Number(p.vagaId) }))
  return final
}

