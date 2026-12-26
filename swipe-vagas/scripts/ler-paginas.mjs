// Lê páginas de vagas e mostra o texto principal, para confirmar requisitos e se ainda estão abertas.
// Uso: node scripts/ler-paginas.mjs <url> [<url>...]
const urls = process.argv.slice(2)
const limpar = (h) => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<nav[\s\S]*?<\/nav>|<footer[\s\S]*?<\/footer>/gi, ' ').replace(/<[^>]+>/g, '\n')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim()
for (const u of urls) {
  try {
    const r = await fetch(u, { signal: AbortSignal.timeout(25000), headers: { 'user-agent': 'Mozilla/5.0', 'accept-language': 'pt-PT,en;q=0.8' } })
    const t = limpar(await r.text())
    const k = t.search(/Sobre o nosso cliente|About our client/i)
    const i = k >= 0 ? k + 400 : t.search(/(Descrição|Description|About|Sobre|Responsabilidades|Responsibilities|Funções)/i)
    console.log(`\n===== ${u}\nHTTP ${r.status}`)
    console.log(t.slice(Math.max(0, i - 400), Math.max(0, i - 400) + 1500))
  } catch (e) { console.log(`\n===== ${u}\nerro: ${e.message}`) }
}
