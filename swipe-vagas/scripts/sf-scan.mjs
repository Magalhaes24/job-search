// Lista todas as vagas de portais SuccessFactors (CGD, BPI, Novo Banco, Galp...) com título, local e data.
// Uso: node scripts/sf-scan.mjs <base-url> [filtro-regex]
const base = (process.argv[2] || '').replace(/\/$/, '')
const filtro = process.argv[3] ? new RegExp(process.argv[3], 'i') : null
if (!base) { console.error('Indica o endereço base do portal.'); process.exit(1) }
const limpar = (t) => t.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim()
const vistos = new Map()
for (let ini = 0; ini < 400; ini += 25) {
  const r = await fetch(`${base}/search/?q=&sortColumn=referencedate&sortDirection=desc&startrow=${ini}`, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(30000) })
  if (!r.ok) break
  const h = await r.text()
  const antes = vistos.size
  for (const linha of h.split(/<tr[^>]*class="data-row/).slice(1)) {
    const m = /href="([^"]*\/job\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(linha)
    if (!m) continue
    const local = /class="jobLocation[^"]*"[^>]*>([\s\S]*?)<\/span>/.exec(linha)
    const data = /class="jobDate[^"]*"[^>]*>([\s\S]*?)<\/span>/.exec(linha)
    const url = m[1].startsWith('http') ? m[1] : base + m[1]
    if (!vistos.has(url)) vistos.set(url, { titulo: limpar(m[2]), local: local ? limpar(local[1]) : '', data: data ? limpar(data[1]) : '', url })
  }
  if (vistos.size === antes) break
}
const lista = [...vistos.values()].filter((v) => !filtro || filtro.test(`${v.titulo} ${v.local}`))
console.log(`${base}: ${vistos.size} vagas (${lista.length} no filtro)`)
lista.forEach((v) => console.log(`${v.titulo} | ${v.local} | ${v.data} | ${v.url}`))
