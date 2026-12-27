// Email de seguimento de uma candidatura já enviada. Só diz o que o site sabe: a função, a empresa e que houve candidatura.

export const MODELO_SEGUIMENTO = {
  pt: 'Candidatei-me à função de {role} na {empresa} e escrevo para saber se a candidatura foi recebida e se há novidades sobre o processo.\n\nContinuo muito interessada na função e fico disponível para enviar qualquer informação adicional.',
  en: 'I applied for the {role} position at {empresa} and am writing to check that my application was received and whether there is any news on the process.\n\nI remain very interested in the role and can send any further information you need.',
}
const MOLDURA = {
  pt: { assunto: 'Seguimento da candidatura a {role}', saudacao: 'Exmos. Senhores,', fecho: 'Com os melhores cumprimentos,' },
  en: { assunto: 'Following up on my application for {role}', saudacao: 'Dear Hiring Team,', fecho: 'Kind regards,' },
}

/** Língua em que a vaga pede a candidatura: português ou, para todas as outras, inglês. */
export const linguaDoSeguimento = (v) => (/^pt/i.test(v?.lingua || '') ? 'pt' : 'en')

// Na lista, a função e a empresa trazem notas nossas entre parênteses («(Munique)», «(via …)»), que não são para a empresa ler.
const semNotas = (t) => t.replace(/\s*\([^()]*\)/g, '').trim() || t

export function emailSeguimento(v, lingua = linguaDoSeguimento(v)) {
  // Com função, um nome que tenha «$&» não é tratado como instrução de substituição.
  const por = (t) => t.replace('{role}', () => semNotas(v.role)).replace('{empresa}', () => semNotas(v.empresa))
  const m = MOLDURA[lingua]
  return { assunto: por(m.assunto), corpo: `${m.saudacao}\n\n${por(MODELO_SEGUIMENTO[lingua])}\n\n${m.fecho}\n` }
}

/** Primeiro endereço de email que houver num texto («Ana Silva, ana@empresa.example»), ou nada. */
export const emailEm = (texto) => /[^\s<>,;:()"]+@[^\s<>,;:()"]+\.[a-z]{2,}/i.exec(texto || '')?.[0] || ''

/** Endereço que abre a mensagem já escrita na aplicação de email do dispositivo. */
export const abrirNoEmail = (para, { assunto, corpo }) =>
  `mailto:${encodeURIComponent(para).replace('%40', '@')}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(corpo.replace(/\n/g, '\r\n'))}`
