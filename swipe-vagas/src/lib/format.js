const dois = (n) => String(n).padStart(2, '0')

/** Data aaaa-mm-dd no fuso de quem usa o site. (toISOString dá a data de Greenwich: à noite, no verão, falha um dia.) */
export const isoLocal = (d) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`

export const hojeISO = () => isoLocal(new Date())

export const fmtPct = (p, casas = 1) => {
  if (p == null || Number.isNaN(p)) return '—'
  const v = p * 100
  if (v < 0.1) return '<0,1%'
  return v.toFixed(v >= 10 ? 0 : casas).replace('.', ',') + '%'
}

export const fmtEuro = (n) => (n ? Math.round(n).toLocaleString('pt-PT') + ' €' : '—')

export const fmtNum = (n, casas = 0) =>
  n == null ? '—' : Number(n).toLocaleString('pt-PT', { maximumFractionDigits: casas, minimumFractionDigits: casas })

/** Lê uma data no formato dd-mm-aaaa no início do texto. Devolve Date ou null. */
export function lerPrazo(txt) {
  const m = /^(\d{2})-(\d{2})-(\d{4})/.exec(txt || '')
  if (!m) return null
  return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), 23, 59, 59)
}

/** Aceita 31/01/2027, 31.1.2027 e 2027-01-31 e escreve dd-mm-aaaa. O que não for data fica como está. */
export function normalizarPrazo(txt) {
  const t = String(txt ?? '').trim()
  const a = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(.*)$/.exec(t)
  if (a) return `${dois(+a[1])}-${dois(+a[2])}-${a[3]}${a[4]}`
  const b = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t)
  return b ? `${dois(+b[3])}-${dois(+b[2])}-${b[1]}` : t
}

/** Dias de calendário até ao prazo: 0 é hoje, 1 é amanhã, negativo já passou. Null se não houver data. */
export function diasAte(txt, agora = new Date()) {
  const d = lerPrazo(txt)
  if (!d) return null
  const meiaNoite = (x) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())
  return Math.round((meiaNoite(d) - meiaNoite(agora)) / 86400000)
}

/** O prazo da vaga já passou? Sem data indicada, a resposta é não. */
export const prazoPassou = (v, agora) => {
  const d = diasAte(v?.deadline, agora)
  return d != null && d < 0
}

/** Ainda dá para concorrer: a vaga está ativa e o prazo não passou. É a regra única para todos os ecrãs. */
export const estaAberta = (v, agora) => Number(v?.ativa) === 1 && !prazoPassou(v, agora)

export function prazoLegivel(txt) {
  if (!txt || /indicado/i.test(txt)) return 'Sem prazo indicado'
  const dias = diasAte(txt)
  if (dias == null) return txt
  if (dias < 0) return `Prazo terminou a ${txt.slice(0, 5)}`
  if (dias === 0) return 'Termina hoje'
  if (dias === 1) return 'Termina amanhã'
  return `Termina em ${dias} dias`
}

/** Dias de calendário desde um instante: 0 é hoje, 1 é ontem. */
export const diasPassados = (ts, agora = new Date()) => {
  const meiaNoite = (x) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())
  return Math.round((meiaNoite(agora) - meiaNoite(new Date(ts))) / 86400000)
}

export const dataCurta = (ts) =>
  new Date(ts).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' })

export const horaCurta = (ts) =>
  new Date(ts).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })

export const diaChave = (ts) => isoLocal(new Date(ts))

export const somarDias = (iso, n) => {
  const d = new Date(iso + 'T12:00:00')
  d.setDate(d.getDate() + n)
  return isoLocal(d)
}

export const chanceCor = (c) => (c === 'Boa' ? 'var(--verde)' : c === 'Média' ? 'var(--ambar)' : 'var(--cinza)')

export const dataPT = (iso) => (iso ? iso.split('-').reverse().join('-') : '')

/** Só o que se sabe: «Não indicado», «Por confirmar» ou «A combinar» sozinhos não dizem nada e não se mostram. */
export function sabido(txt) {
  const t = String(txt ?? '').replace(/\s*\([^)]*não indicad[oa][^)]*\)/i, '').trim()
  return !t || /indicad[oa]/i.test(t) || /^(por|a) (confirmar|combinar)$/i.test(t) ? '' : t
}
