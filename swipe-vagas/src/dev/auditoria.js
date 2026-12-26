// Só em desenvolvimento: na consola, `await auditarUI()` percorre todos os ecrãs do perfil atual
// e devolve o que falha (largura a mais, alvos pequenos, contraste abaixo de 4,5:1, controlos sem nome).
const esperar = (ms) => new Promise((r) => setTimeout(r, ms))
// Aceita rgb(), rgba() e color(srgb r g b / a), que é como o navegador devolve os color-mix.
const ler = (c) => {
  const m = c.match(/[\d.]+(?:e-?\d+)?/g).map(Number)
  const k = c.startsWith('color(') ? 255 : 1
  return { r: m[0] * k, g: m[1] * k, b: m[2] * k, a: m[3] ?? 1 }
}
const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
const fundoDe = (el) => { for (let e = el; e; e = e.parentElement) { const c = ler(getComputedStyle(e).backgroundColor); if (c.a > 0.5) return c } return { r: 245, g: 245, b: 248, a: 1 } }
const misturar = (a, b) => ({ r: a.r * a.a + b.r * (1 - a.a), g: a.g * a.a + b.g * (1 - a.a), b: a.b * a.a + b.b * (1 - a.a) })

// A transição de ecrã (framer-motion) pode estar a meio; fixa o estado final para medir posições reais.
async function assentar() {
  const el = document.querySelector('.conteudo > div:not(.faixa-offline)')
  if (el) { el.style.setProperty('transform', 'none', 'important'); el.style.setProperty('opacity', '1', 'important') }
  await esperar(80)
}

function auditarEcra() {
  const out = { largura: document.documentElement.scrollWidth - document.documentElement.clientWidth, pequenos: [], semNome: [], contraste: [], recortes: [], margens: null }
  const movel = window.innerWidth < 900
  const minimo = movel ? 44 : 32
  document.querySelectorAll('button, a, input:not([type=range]):not([type=hidden]), select, textarea').forEach((e) => {
    const r = e.getBoundingClientRect()
    if (!r.width || !r.height) return
    const pseudo = getComputedStyle(e, '::after')
    const alargado = pseudo.content !== 'none' && pseudo.position === 'absolute'
    if (!alargado && (r.height < minimo || r.width < minimo) && !e.closest('.fases') ) out.pequenos.push(`${e.className || e.tagName}:${Math.round(r.width)}x${Math.round(r.height)}`)
    const nome = (e.getAttribute('aria-label') || e.textContent || e.title || e.placeholder || '').trim()
    if (!nome && !e.closest('label')) out.semNome.push(e.className || e.tagName)
  })
  const vistos = new Set()
  document.querySelectorAll('p, span, small, b, li, td, th, dt, dd, h1, h2, h3, h4, em, label, summary, strong').forEach((e) => {
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return
    const r = e.getBoundingClientRect()
    if (!r.width || !r.height || getComputedStyle(e).visibility === 'hidden') return
    if (e.closest('.sugestao')) return
    const cs = getComputedStyle(e)
    const fundo = fundoDe(e)
    const fg = misturar(ler(cs.color), fundo)
    const L1 = lum(fg), L2 = lum(fundo)
    const cr = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05)
    const px = parseFloat(cs.fontSize)
    const precisa = px >= 24 || (px >= 18.6 && +cs.fontWeight >= 700) ? 3 : 4.5
    const chave = `${e.className || e.tagName}|${Math.round(cr * 10)}`
    if (cr < precisa && !vistos.has(chave)) { vistos.add(chave); out.contraste.push(`${e.className || e.tagName} "${e.textContent.trim().slice(0, 24)}" ${cr.toFixed(2)}`) }
  })
  // Zonas com rolagem ou corte que escondem conteúdo (os quadros e chips de fase rolam de propósito).
  const permitido = /(^|\s)(kb|kb-fases|carta-vaga|fases|rolagem|rolagem-tab|calor|segmentos-rolar)(\s|$)/
  const W = document.documentElement.clientWidth
  document.querySelectorAll('.conteudo *').forEach((e) => {
    const cs = getComputedStyle(e)
    const r = e.getBoundingClientRect()
    if (!r.width || cs.display === 'none') return
    const rolagem = /(auto|scroll|hidden|clip)/.test(cs.overflowX)
    if (rolagem && e.scrollWidth > e.clientWidth + 2 && !permitido.test(e.className?.toString() || '') && !e.closest('.kb, .kb-fases, .fases, .rolagem, .rolagem-tab, .calor') && cs.textOverflow !== 'ellipsis' && cs.webkitLineClamp === 'none') out.recortes.push(`${e.className || e.tagName} ${e.scrollWidth}>${e.clientWidth}`)
    else if (!rolagem && r.right > W + 1 && !e.closest('.kb, .kb-fases, .fases, .rolagem, .rolagem-tab, .calor, .segmentos')) out.recortes.push(`fora ${e.className || e.tagName} r=${Math.round(r.right)}`)
  })
  const pg = document.querySelector('.conteudo > div, .conteudo > div > div') && document.querySelector('.pagina, .descobrir')
  if (pg) { const r = pg.getBoundingClientRect(); const esq = Math.round(r.left), dir = Math.round(W - r.right); out.margens = `${esq}/${dir}`; if (W < 900 && (esq < 12 || dir < 12 || Math.abs(esq - dir) > 6)) out.recortes.push(`margens ${esq}/${dir}`) }
  out.recortes = [...new Set(out.recortes)].slice(0, 10)
  out.pequenos = [...new Set(out.pequenos)].slice(0, 12)
  out.semNome = [...new Set(out.semNome)].slice(0, 8)
  out.contraste = out.contraste.slice(0, 12)
  return out
}

export async function auditarUI({ esperaMs = 1800, escuro = false } = {}) {
  const raiz = document.documentElement
  const antes = raiz.getAttribute('data-tema')
  if (escuro) raiz.setAttribute('data-tema', 'escuro'); else raiz.removeAttribute('data-tema')
  // sem transições, para medir as cores finais e não as intermédias
  const calar = document.createElement('style')
  calar.textContent = '*, *::before, *::after { transition: none !important; animation: none !important; }'
  document.head.appendChild(calar)
  const res = {}
  const nome = (b) => b.textContent.replace(/\d+$/, '').trim()
  for (const b of [...document.querySelectorAll('.nav button')].filter((x) => x.offsetParent !== null && !x.classList.contains('so-movel'))) {
    b.click()
    await esperar(esperaMs)
    await assentar()
    res[nome(b)] = auditarEcra()
  }
  // No telemóvel os restantes destinos vivem na folha «Mais».
  const mais = document.querySelector('.so-movel')
  if (mais && mais.offsetParent !== null) {
    const nomes = []
    // Espera pelo que tem de acontecer, e não um tempo fixo: num separador em segundo plano as animações demoram mais.
    const ate = async (f, ms = 6000) => { const t = Date.now(); while (!f() && Date.now() - t < ms) await esperar(60) }
    const lista = () => [...document.querySelectorAll('.mais-lista button')]
    mais.click(); await ate(() => lista().length)
    lista().forEach((b) => nomes.push(b.textContent.trim()))
    document.querySelector('.folha-x')?.click(); await ate(() => !lista().length)
    for (const n of nomes) {
      const antesDeIr = window.location.hash
      document.querySelector('.so-movel').click(); await ate(() => lista().length)
      lista().find((b) => b.textContent.trim() === n)?.click()
      await ate(() => window.location.hash !== antesDeIr && !lista().length)
      await esperar(esperaMs)
      await assentar()
      res[n] = auditarEcra()
    }
  }
  calar.remove()
  if (antes) raiz.setAttribute('data-tema', antes); else raiz.removeAttribute('data-tema')
  return res
}

window.auditarUI = auditarUI

window.auditarEcra = auditarEcra
