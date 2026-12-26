/** Texto sem acentos e em minúsculas, para comparar «gestao» com «Gestão». */
export const simples = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Todas as palavras procuradas aparecem no texto, por qualquer ordem e com ou sem acentos. */
export function contem(texto, procura) {
  const palavras = simples(procura).split(/\s+/).filter(Boolean)
  if (!palavras.length) return true
  const t = simples(texto)
  return palavras.every((p) => t.includes(p))
}

/** Uma vaga corresponde à pesquisa por empresa, função, cidade, país, área, tipo de empresa ou número. */
export const vagaContem = (v, procura) => contem(`#${v.id} ${v.empresa} ${v.role} ${v.cidade} ${v.pais} ${v.area} ${v.tipoEmpresa}`, procura)
