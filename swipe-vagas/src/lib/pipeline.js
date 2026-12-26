import { hojeISO } from './format'

/**
 * Fases de uma candidatura. `ordem` serve para o funil: uma candidatura que chegou à
 * entrevista conta também como «candidatura feita» e «em análise».
 * As fases sem `ordem` são finais e negativas (guardam a fase máxima atingida em `maxEtapa`).
 */
export const ETAPAS = [
  { k: 'por-enviar', nome: 'Por candidatar', curto: 'Por candidatar', ordem: 0, cor: 'var(--cinza)', enviada: false, ajuda: 'Gostaste da vaga e ainda não foi enviada.' },
  { k: 'em-preparacao', nome: 'Em preparação', curto: 'Em preparação', ordem: 1, cor: 'var(--ambar)', enviada: false, ajuda: 'Carta e CV a ser preparados antes de enviar.' },
  { k: 'enviada', nome: 'Candidatura feita', curto: 'Feita', ordem: 2, cor: 'var(--azul)', enviada: true, ajuda: 'Enviada. Agora é esperar e fazer o seguimento.' },
  { k: 'em-analise', nome: 'Em análise', curto: 'Em análise', ordem: 3, cor: 'var(--azul)', enviada: true, ajuda: 'A empresa confirmou a receção ou pediu mais informação.' },
  { k: 'teste', nome: 'Teste ou desafio', curto: 'Teste', ordem: 4, cor: 'var(--azul)', enviada: true, ajuda: 'Teste online, case study ou vídeo-entrevista.' },
  { k: 'entrevista', nome: 'Aceite para entrevista', curto: 'Entrevista', ordem: 5, cor: 'var(--verde)', enviada: true, ajuda: 'Convite para entrevista recebido.' },
  { k: 'final', nome: 'Entrevista final', curto: 'Final', ordem: 6, cor: 'var(--verde)', enviada: true, ajuda: 'Última ronda ou assessment centre.' },
  { k: 'oferta', nome: 'Oferta recebida', curto: 'Oferta', ordem: 7, cor: 'var(--verde)', enviada: true, ajuda: 'Recebeste uma proposta.' },
  { k: 'aceite', nome: 'Oferta aceite', curto: 'Aceite', ordem: 8, cor: 'var(--verde)', enviada: true, ajuda: 'Aceitaste. Resolvido.' },
  { k: 'recusada', nome: 'Recusada', curto: 'Recusada', ordem: null, cor: 'var(--vermelho)', enviada: true, ajuda: 'A empresa disse que não.' },
  { k: 'sem-resposta', nome: 'Sem resposta', curto: 'Sem resposta', ordem: null, cor: 'var(--cinza)', enviada: true, ajuda: 'Passou muito tempo e não houve resposta.' },
  { k: 'retirada', nome: 'Desisti', curto: 'Desisti', ordem: null, cor: 'var(--cinza)', enviada: true, ajuda: 'Retiraste a candidatura.' },
]

export const ETAPA = Object.fromEntries(ETAPAS.map((e) => [e.k, e]))
export const ATIVAS = ['enviada', 'em-analise', 'teste', 'entrevista', 'final', 'oferta']
export const FINAIS_NEG = ['recusada', 'sem-resposta', 'retirada']

export const etapaDe = (c) => ETAPA[c?.estado] || ETAPA['por-enviar']
/** A candidatura já saiu? (Em preparação ainda não conta.) */
export const foiEnviada = (c) => !!c && etapaDe(c).enviada
export const emCurso = (c) => !!c && ATIVAS.includes(c.estado)

/** Fase mais avançada que a candidatura alguma vez atingiu (para o funil). */
export function maxOrdem(c) {
  if (!c) return -1
  const atual = etapaDe(c).ordem
  const m = c.maxEtapa != null ? ETAPA[c.maxEtapa]?.ordem ?? -1 : -1
  return Math.max(atual ?? -1, m, FINAIS_NEG.includes(c.estado) ? 2 : -1)
}

/** Aplica uma mudança de fase, mantendo histórico e a fase máxima. */
export function aplicarEtapa(antes, estado, por = 'chancha') {
  const ts = Date.now()
  const ord = ETAPA[estado]?.ordem
  const prev = maxOrdem(antes)
  const novo = ord != null && ord > prev ? ord : prev
  const patch = {
    estado,
    maxEtapa: ETAPAS.find((e) => e.ordem === novo)?.k ?? estado,
    historico: [...(antes?.historico || []), { estado, ts, por }],
  }
  if (ETAPA[estado]?.enviada && !antes?.dataEnvio) patch.dataEnvio = hojeISO()
  return patch
}

/** Funil sobre as candidaturas enviadas. */
export function funil(candidaturas) {
  const env = candidaturas.filter(foiEnviada)
  const alcancou = (o) => env.filter((c) => maxOrdem(c) >= o).length
  const responderam = env.filter((c) => maxOrdem(c) >= 3 || c.estado === 'recusada').length
  return [
    { k: 'enviadas', nome: 'Candidaturas feitas', n: env.length },
    { k: 'resposta', nome: 'Com resposta', n: responderam },
    { k: 'entrevista', nome: 'Entrevistas', n: alcancou(5) },
    { k: 'oferta', nome: 'Ofertas', n: alcancou(7) },
    { k: 'aceite', nome: 'Aceites', n: alcancou(8) },
  ]
}

export const diasDesde = (iso) => {
  if (!iso) return null
  const d = new Date(iso + 'T00:00:00')
  const h = new Date()
  h.setHours(0, 0, 0, 0)
  return Math.round((h.getTime() - d.getTime()) / 86400000)
}
