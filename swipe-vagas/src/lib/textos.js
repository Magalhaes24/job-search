// Ficheiros que o gerador (gerar-candidaturas) cria por vaga, e como se chamam no site.
export const TEXTOS = [
  { k: 'carta', nome: 'Carta', prefixo: '01', ext: 'txt' },
  { k: 'emailCandidatura', nome: 'Email de candidatura', prefixo: '02', ext: 'txt' },
  { k: 'emailSeguimento', nome: 'Seguimento', prefixo: '03', ext: 'txt' },
  { k: 'emailAgradecimento', nome: 'Agradecimento', prefixo: '04', ext: 'txt' },
  { k: 'emailConfirmar', nome: 'Confirmar entrevista', prefixo: '05', ext: 'txt' },
  { k: 'pedidoConversa', nome: 'Pedido de conversa', prefixo: '06', ext: 'txt' },
  { k: 'linkedin', nome: 'LinkedIn', prefixo: '07', ext: 'txt', limite: 300 },
  { k: 'pedidoFeedback', nome: 'Pedido de feedback', prefixo: '08', ext: 'txt' },
  { k: 'preparacao', nome: 'Preparação da entrevista', prefixo: '09', ext: 'md' },
  { k: 'verificacoes', nome: 'Verificações', prefixo: '00', ext: 'md' },
]

const POR_PREFIXO = Object.fromEntries(TEXTOS.map((t) => [t.prefixo, t.k]))

/** «01_carta.txt» -> 'carta'. Devolve null se o nome não for de um ficheiro do gerador. */
export const chaveDoFicheiro = (nome) => POR_PREFIXO[/^(\d{2})_/.exec(nome)?.[1]] ?? null

/** Caminho «saidas/012_empresa_funcao/01_carta.txt» -> 12. */
export const idDoCaminho = (caminho) => {
  const m = /(?:^|[\\/])(\d{1,4})_[^\\/]+[\\/][^\\/]+$/.exec(caminho)
  return m ? Number(m[1]) : null
}

export const temTextos = (t) => Object.values(t?.ficheiros || {}).some(Boolean)
