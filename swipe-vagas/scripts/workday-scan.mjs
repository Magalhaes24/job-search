// Procura vagas de finanças e estágios em Portugal nas APIs públicas do Workday.
// Uso: node scripts/workday-scan.mjs "texto" [tenant:host:site ...]
const texto = process.argv[2] || 'finance'
const extra = process.argv.slice(3).map((a) => a.split(':'))
const ALVOS = [
  ['accenture', 'wd103', 'AccentureCareers'], ['euronext', 'hrhub.wd3', 'Euronext_Career_Page'], ['ardian', 'wd103', 'ArdianCareers'], ['mastercard', 'wd1', 'CorporateCareers'],
  ...extra,
]
const FIN = /(financ|finance|fp&a|account|contab|controll|treasur|tesour|invest|analyst|analista|intern|estág|estag|graduate|trainee|junior|júnior|risk|risco|audit|m&a|strategy|compliance|economi)/i
const resultados = []
for (const [tenant, host, site] of ALVOS) {
  await new Promise((r) => setTimeout(r, 2500))
  await (async () => {
  const base = host.includes('.') && !host.startsWith('wd') ? `https://${host}.myworkdayjobs.com` : `https://${tenant}.${host}.myworkdayjobs.com`
  try {
    const r = await fetch(`${base}/wday/cxs/${tenant}/${site}/jobs`, { method: 'POST', signal: AbortSignal.timeout(20000), headers: { 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0' }, body: JSON.stringify({ appliedFacets: {}, limit: 20, offset: 0, searchText: texto }) })
    if (!r.ok) { console.log(`- ${tenant}/${site}: HTTP ${r.status}`); return }
    const d = await r.json()
    const lista = (d.jobPostings || []).map((j) => ({ tenant, site, titulo: j.title, local: j.locationsText, quando: j.postedOn, url: `${base}/en-US/${site}${j.externalPath}` }))
    console.log(`- ${tenant}/${site}: ${d.total ?? lista.length} resultados`)
    resultados.push(...lista)
  } catch (e) { console.log(`- ${tenant}/${site}: ${e.message}`) }
  })()
}
const certas = resultados.filter((x) => /portugal|lisb|lisboa|porto|oeiras|cascais|sintra/i.test(x.local || '') && FIN.test(x.titulo))
console.log(`\nEm Portugal com título de finanças ou estágio: ${certas.length}`)
certas.forEach((x) => console.log(`${x.tenant} | ${x.titulo} | ${x.local} | ${x.quando} | ${x.url}`))
