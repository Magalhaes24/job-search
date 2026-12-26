// Procura vagas de finanças/estágio em Lisboa nas APIs públicas de ATS (Greenhouse, Lever, Ashby, Workable, Recruitee).
// Uso: node scripts/ats-scan.mjs
const TOKENS = [
  'glovo', 'cloudflare', 'stripe', 'bolt', 'wise', 'uber', 'coinbase', 'okx', 'ledger', 'bitpanda', 'sumup', 'paddle', 'zalando', 'mercadolibre', 'blip', 'mindera', 'utrust',
  'sensei', 'outsystems', 'talkdesk', 'unbabel', 'remote', 'aptoide', 'doctolib', 'bitpanda', 'taxfix', 'qonto', 'lendable', 'moonpay', 'nuvei', 'checkout', 'adyen', 'klarna',
  'deel', 'oyster', 'papaya', 'hotjar', 'pipedrive', 'mollie', 'trade-republic', 'traderepublic', 'n26', 'solaris', 'vivid', 'bunq', 'upgrade', 'welltok', 'criticalsoftware',
  'veniam', 'tekever', 'tbwa', 'sword', 'swordhealth', 'feedzai', 'coverflex', 'swile', 'wefox', 'getyourguide', 'hellofresh', 'zendesk', 'datadog', 'gitlab', 'automattic',
]
const FIN = /(financ|finance|fp&a|account|contab|controll|treasur|tesour|invest|analyst|analista|intern|estág|estag|graduate|trainee|junior|júnior|economist|risk|risco|audit|m&a|strategy)/i
const LIS = /(lisbo|lisboa|portugal|cascais|oeiras|sintra|remote - portugal|remote portugal)/i

const get = async (u) => { try { const r = await fetch(u, { signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'Mozilla/5.0' } }); if (!r.ok) return null; return await r.json() } catch { return null } }
const achados = []
await Promise.all(TOKENS.map(async (t) => {
  const g = await get(`https://boards-api.greenhouse.io/v1/boards/${t}/jobs`)
  if (g?.jobs) g.jobs.forEach((j) => achados.push({ ats: 'greenhouse', t, titulo: j.title, local: j.location?.name || '', url: j.absolute_url, data: (j.updated_at || '').slice(0, 10) }))
  const l = await get(`https://api.lever.co/v0/postings/${t}?mode=json`)
  if (Array.isArray(l)) l.forEach((j) => achados.push({ ats: 'lever', t, titulo: j.text, local: j.categories?.location || '', url: j.hostedUrl, data: j.createdAt ? new Date(j.createdAt).toISOString().slice(0, 10) : '' }))
  const a = await get(`https://api.ashbyhq.com/posting-api/job-board/${t}`)
  if (a?.jobs) a.jobs.forEach((j) => achados.push({ ats: 'ashby', t, titulo: j.title, local: j.location || '', url: j.jobUrl, data: (j.publishedAt || '').slice(0, 10) }))
  const r = await get(`https://${t}.recruitee.com/api/offers/`)
  if (r?.offers) r.offers.forEach((j) => achados.push({ ats: 'recruitee', t, titulo: j.title, local: j.location || '', url: j.careers_url, data: (j.created_at || '').slice(0, 10) }))
}))
const porT = {}
achados.forEach((x) => { porT[`${x.ats}:${x.t}`] = (porT[`${x.ats}:${x.t}`] || 0) + 1 })
console.log('Quadros encontrados:', Object.entries(porT).map(([k, n]) => `${k}(${n})`).join(', ') || 'nenhum')
const certas = achados.filter((x) => LIS.test(x.local))
console.log(`\nVagas em Portugal com título de finanças/estágio: ${certas.length}`)
certas.sort((a, b) => b.data.localeCompare(a.data)).forEach((x) => console.log(`${x.t} | ${x.titulo} | ${x.local} | ${x.data} | ${x.url}`))
