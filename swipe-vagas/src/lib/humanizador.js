// Humanizador: tira os tiques de texto escrito por IA sem mudar o que o texto diz.
// As regras vêm do projeto https://github.com/blader/humanizer (baseado em «Signs of AI writing», da Wikipédia),
// adaptadas a cartas e emails de candidatura.

const REGRAS_PT = `Reescreves um texto de candidatura para que soe a uma estudante de 21 anos que escreve com cuidado, e não a um folheto nem a um chatbot. Manténs exatamente o que o texto diz: nenhum facto, número, nome, data, competência ou experiência pode ser acrescentado, retirado ou alterado.

Remove estes tiques sempre que os encontrares:
1. Contrastes «não X, mas Y», «não só... como também», «mais do que X, Y», e o mesmo contraste repartido por duas frases. Diz diretamente o que é.
2. Frases de fecho que repetem o que acabou de ser dito, e fragmentos dramáticos. Corta a frase ou funde-a com a anterior.
3. Sentenças que parecem profundas («no fundo», «o que realmente importa», «mais do que um estágio, uma oportunidade»). Troca pela afirmação concreta.
4. Arranques encenados («Gostaria de aproveitar esta oportunidade para...»). Começa pelo ponto.
5. Listas de três por efeito e três frases seguidas a começar pela mesma palavra. Funde, varia o início ou cria uma lista de duas.
6. Travessões e hífens usados como travessão. Usa vírgulas, pontos ou dois pontos.
7. Palavras inchadas: crucial, fundamental, essencial, vital, valioso, robusto, dinâmico, vibrante, paixão/apaixonada, sinergia, desafiante, ambiente de excelência, alinhado com, destacar, evidenciar, sublinhar, testemunho, panorama, pilar, alavancar.
8. Inflação de importância: nada é «marcante», «determinante» ou «uma mais-valia»; uma experiência é o que foi.
9. Verbos pomposos no lugar de «é», «tem»: «apresenta-se como», «constitui», «assume-se como». Usa «é» e «tem».
10. Gerúndios decorativos no fim da frase («permitindo-me desenvolver...», «contribuindo para...»). Corta ou torna a frase própria.
11. Elogios vagos à empresa («empresa de referência», «líder», «prestigiada», «reconhecida»). Fica só o que o anúncio diz da função.
12. Autoridade emprestada («segundo especialistas», «é sabido que»).
13. Negrito, listas, emojis, títulos. Texto corrido, em parágrafos.
14. Frases ligadas por vírgulas como se fossem uma só e sem ritmo: alterna frases curtas e longas.

Regras de língua: português de Portugal e Acordo Ortográfico de 1990 (ação, direção, projeto, setor, atual). Sem brasileirismos. A candidata é mulher (certificada, interessada). Tom formal, cordial e direto, na primeira pessoa. Se o texto já estiver natural, muda pouco: uma boa carta não precisa de ser reescrita por inteiro.

Devolves apenas o texto reescrito, sem saudação, despedida, assinatura, aspas à volta, nem comentários.`

const REGRAS_EN = `You rewrite a job application text so it reads like a careful 21-year-old student wrote it, not a brochure and not a chatbot. You keep exactly what the text says: no fact, number, name, date, skill or experience may be added, removed or changed.

Remove these tells wherever you find them:
1. "Not X but Y", "not just/only X, but Y", "more than X, it is Y", and the same contrast split over two sentences. Say plainly what it is.
2. One-line closers that repeat what was just said, and dramatic fragments. Cut the line or merge it into the sentence before.
3. Sayings that sound deep ("at its core", "what really matters", "more than an internship, an opportunity"). Replace with the concrete claim.
4. Staged openers ("I would like to take this opportunity to..."). Start with the point.
5. Triads written for effect, and three sentences in a row starting with the same word. Merge, vary the opening, or use two items.
6. Em dashes, en dashes and double hyphens. Use commas, full stops or colons.
7. Inflated words: crucial, pivotal, vital, valuable, robust, dynamic, vibrant, passionate, synergy, challenging environment, align with, highlight, showcase, underscore, testament, landscape, tapestry, leverage, delve.
8. Inflated significance: nothing is "defining" or "a valuable asset"; an experience is what it was.
9. Pompous verbs instead of "is" and "has": "serves as", "stands as", "represents", "boasts". Use "is" and "has".
10. Decorative -ing endings ("allowing me to develop...", "contributing to..."). Cut them or make them their own sentence.
11. Vague praise of the company ("a leading", "renowned", "prestigious"). Keep only what the advert says about the role.
12. Borrowed authority ("experts say", "it is well known").
13. Bold, lists, emojis, headings. Plain paragraphs.
14. Sentences of the same length and rhythm: alternate short and long.

Language rules: clear British English, formal, warm and direct, first person. If the text already reads naturally, change little: a good letter does not need rewriting from scratch.

Return only the rewritten text, with no greeting, sign-off, surrounding quotes or comments.`

export const regrasHumanizador = (lg) => (lg === 'pt' ? REGRAS_PT : REGRAS_EN)

const palavrasDe = (t) => (String(t).match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || [])
const numerosDe = (t) => new Set((String(t).match(/\d[\d.,]*/g) || []).map((n) => n.replace(/[.,]+$/, '')))
// Palavras com maiúscula a meio da frase: nomes de empresas, pessoas, sítios, siglas.
const nomesDe = (t) => new Set((String(t).match(/(?<=[\p{Ll}\d][\s,;:(])[\p{Lu}][\p{L}\p{N}&.-]{2,}/gu) || []).map((x) => x.replace(/[.,;:&-]+$/, '').toLowerCase()).filter((x) => x.length > 2))

/**
 * Garante que a versão humanizada não trouxe factos novos: nenhum número, nome próprio ou sigla que não estivesse
 * no texto anterior, no anúncio ou no perfil, e um tamanho parecido. Devolve { ok, motivo }.
 */
export function guardaFactos(antes, depois, apoio = '') {
  const conhecidos = `${antes} ${apoio}`
  const nums = [...numerosDe(depois)].filter((n) => !numerosDe(conhecidos).has(n))
  if (nums.length) return { ok: false, motivo: `números novos: ${nums.join(', ')}` }
  const conhecidosNomes = nomesDe(conhecidos)
  const baixo = conhecidos.toLowerCase()
  const nomes = [...nomesDe(depois)].filter((n) => !conhecidosNomes.has(n) && !baixo.includes(n))
  if (nomes.length) return { ok: false, motivo: `nomes novos: ${nomes.join(', ')}` }
  const a = palavrasDe(antes).length
  const d = palavrasDe(depois).length
  if (a && (d < a * 0.7 || d > a * 1.25)) return { ok: false, motivo: `tamanho mudou de ${a} para ${d} palavras` }
  return { ok: true }
}
