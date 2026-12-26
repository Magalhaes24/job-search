// Lista vagas recentes da Michael Page Portugal (finanças, banca, private equity) pelos títulos.
// Uso: node scripts/mp-scan.mjs
const TEMAS = ['junior', 'trainee', 'graduate', 'analyst', 'financial-analyst', 'private-equity', 'venture-capital', 'investment', 'treasury', 'internal-control', 'audit', 'risk', 'compliance', 'banking-and-financial-services', 'fp-a', 'controller', 'assistant', 'estagio', 'recent-graduate', 'asset-management', 'corporate-finance', 'm-a', 'wealth-management', 'insurance', 'fund']
const vistas = new Map()
await Promise.all(TEMAS.map(async (t) => {
  try {
    const r = await fetch(`https://www.michaelpage.pt/jobs/${t}`, { signal: AbortSignal.timeout(25000), headers: { 'user-agent': 'Mozilla/5.0' } })
    if (!r.ok) return
    const h = await r.text()
    for (const m of h.matchAll(/href="(\/job-detail\/([^"\/]+)\/ref\/jn-(\d{2})(\d{4})-(\d+))[^"]*"/g)) {
      if (!vistas.has(m[5])) vistas.set(m[5], { slug: m[2], url: `https://www.michaelpage.pt${m[1]}`, mes: m[3], ano: m[4] })
    }
  } catch { /* ignora */ }
}))
const recentes = [...vistas.values()].filter((v) => v.ano === '2026' && Number(v.mes) >= 9)
console.log(`Total: ${vistas.size}; desde setembro de 2026: ${recentes.length}`)
recentes.sort((a, b) => Number(b.mes) - Number(a.mes)).forEach((v) => console.log(`${v.mes}/${v.ano} | ${v.slug} | ${v.url}`))
