// Toques ao acaso em todos os ecrãs, com a rede a cair e a voltar. No fim, o dispositivo e o servidor têm de ter o mesmo.
// SEMENTE=123 repete uma volta; SEGUNDOS=60 prolonga-a.
import { calar, certo, correr, espera, lerServidor, SITE } from './ajuda.mjs'

const SEGUNDOS = Number(process.env.SEGUNDOS || 25)
const SEMENTE = Number(process.env.SEMENTE || Date.now() % 100000)

// Corre dentro da página. Não sai do site nem muda de perfil (ecrã Conta), não descarrega ficheiros e não abre janelas.
const DENTRO = `
  window.open = () => null
  document.addEventListener('click', (e) => { const a = e.target.closest?.('a[href]'); if (a && !a.getAttribute('href').startsWith('#')) e.preventDefault() }, true)
  HTMLInputElement.prototype.showPicker = () => {}
  let s = ${SEMENTE}
  const acaso = (n) => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s % n }
  const feito = []
  const visivel = (e) => { const r = e.getBoundingClientRect(); return r.width > 3 && r.height > 3 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[inert]') }
  const FORA = /descarregar|exportar|excel|escolher ficheiro|cópia|tudo \\(vagas|só as vagas|gerar|imprimir|pdf|terminar sessão|atualizar$|versão|perfil|modo admin|abrir o/i
  window.macaco = async (n) => {
    for (let i = 0; i < n; i++) {
      const camadas = [...document.querySelectorAll('[role=dialog]')]
      const onde = camadas.length && acaso(10) < 8 ? camadas[camadas.length - 1] : document
      const alvos = [...onde.querySelectorAll('button, summary, input, textarea, select, a[href^="#"], [role=button]')].filter((e) => !e.disabled && e.type !== 'file' && visivel(e) && !(location.hash.startsWith('#/conta') && e.closest('main')) && !FORA.test(e.innerText || e.ariaLabel || ''))
      const sorte = acaso(20)
      if (sorte === 0) { if (navigation.currentEntry.index > 0) { history.back(); feito.push('voltar') } }
      else if (sorte === 1) { const h = ['descobrir','gostei','candidaturas','historico','analise','explorar','progresso','conta','painel','textos','dossie','dados','explorar/' + (1 + acaso(330))][acaso(13)]; location.hash = '#/' + h; feito.push(h) }
      else if (alvos.length) {
        const e = alvos[acaso(alvos.length)]
        feito.push((e.innerText || e.ariaLabel || e.placeholder || e.tagName).slice(0, 40).replace(/\\n/g, ' '))
        if (e.matches('textarea, input:not([type=checkbox]):not([type=radio]):not([type=range])')) {
          const v = e.type === 'date' ? '2027-0' + (1 + acaso(9)) + '-1' + acaso(10) : ['', 'árvore «ç»', '😀 <b>x</b>', '2027', 'a'.repeat(300), '%$#(', '0'][acaso(7)]
          Object.getOwnPropertyDescriptor(e.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, 'value').set.call(e, v)
          e.dispatchEvent(new Event('input', { bubbles: true })); if (acaso(2)) e.blur()
        } else if (e.tagName === 'SELECT') { e.selectedIndex = acaso(e.options.length); e.dispatchEvent(new Event('change', { bubbles: true })) }
        else { if (/apag|repor|recome|limpar/i.test(e.innerText)) sessionStorage.apagou = (sessionStorage.apagou || '') + ' | ' + feito.at(-1) + ' @' + Date.now(); e.click() }
      }
      if (feito.length > 400) feito.splice(0, 200)
      await new Promise((r) => setTimeout(r, acaso(4) ? 12 : 90))
      const mau = document.querySelector('[role=alert] h3')?.innerText || (!document.querySelector('main')?.innerText.trim() && 'ecrã vazio') || (document.documentElement.scrollWidth > innerWidth + 1 && 'sai do ecrã para o lado: ' + document.documentElement.scrollWidth)
      if (mau) { let ainda = mau; for (let t = 0; t < 40 && ainda; t++) { await new Promise((r) => setTimeout(r, 100)); ainda = document.querySelector('[role=alert] h3')?.innerText || (!document.querySelector('main')?.innerText.trim() && 'ecrã vazio') || (document.documentElement.scrollWidth > innerWidth + 1 && 'sai do ecrã para o lado') } if (ainda) return { mau: ainda, ecra: location.hash, feito: feito.slice(-12) } }
    }
    return { feito: feito.slice(-12), ecra: location.hash }
  }
`
const ordenar = (x) => (Array.isArray(x) ? x.map(ordenar) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, ordenar(x[k])])) : x)
const igual = (a, b) => JSON.stringify(ordenar(a)) === JSON.stringify(ordenar(b))

await correr(2, async (b1, b2) => {
  console.log(`Semente ${SEMENTE}, ${SEGUNDOS} segundos por perfil`)
  const volta = async (b, nome, endereco) => {
    const p = await b.novaPagina(endereco, { antes: DENTRO, bloqueado: ['*11434*'] })
    await p.ateEstado('Sincronizado')
    const fim = Date.now() + SEGUNDOS * 1000
    let toques = 0
    let mau = null
    for (let i = 1; Date.now() < fim && !mau; i++) {
      if (i % 5 === 0) await p.rede(false)
      if (i % 5 === 1) await p.rede(true)
      if (i % 7 === 0) calar(1500, 15000)
      if (i % 9 === 0) { await p.recarregar(); await p.ate("window.macaco && document.querySelector('main h1')") }
      const r = await p.js('return window.macaco(60)').catch((e) => ({ mau: e.message }))
      toques += 60
      // «Voltar» no primeiro ecrã sai do site, como num telemóvel: volta a entrar.
      const onde = await p.js('return location.href').catch(() => '')
      if (onde.startsWith(SITE) && !onde.startsWith(endereco)) { mau = { mau: `mudou de perfil: ${onde}`, feito: r.feito }; break }
      if (!onde.startsWith(SITE)) { await p.ir(endereco); await p.ate("window.macaco && document.querySelector('main h1')"); continue }
      if (r.mau && !/context|navigated|closed|macaco is not/i.test(r.mau)) mau = r
    }
    await p.rede(true)
    certo(!mau, `${nome}: ${toques} toques sem ecrãs partidos`, mau)
    return p
  }
  // Os dois mexem nos mesmos dados: a Chancha no site e o Francisco no admin.
  const [site, admin] = await Promise.all([volta(b1, 'site', `${SITE}/?perfil=teste`), volta(b2, 'admin', `${SITE}/?perfil=teste&modo=admin`)])
  for (const p of [site, admin]) await p.js("document.activeElement?.blur()")
  certo(await site.ateEstado('Sincronizado', 40000) && await admin.ateEstado('Sincronizado', 40000), 'os dois acabam sincronizados', [await site.estado(), await admin.estado()])
  await espera(2000)
  const COLECOES = ['decisoes', 'candidaturas', 'textos', 'conquistas', 'eventos']
  const comparar = async () => {
    const [a, b, ...srv] = await Promise.all([site.local('teste'), admin.local('teste'), ...COLECOES.map((c) => lerServidor(`teste/${c}`))])
    const mapa = (l, col) => (!l ? {} : col === 'eventos' ? Object.fromEntries(l.eventos.map((e) => [`${e.ts}_${e.id}_${e.tipo}`, e])) : l[col])
    return COLECOES.map((col, n) => {
      const [s, ma, mb] = [srv[n], mapa(a, col), mapa(b, col)]
      const maus = [...new Set([...Object.keys(s), ...Object.keys(ma), ...Object.keys(mb)])].filter((k) => (col === 'eventos' ? !(s[k] && ma[k] && mb[k]) : !(igual(s[k], ma[k]) && igual(s[k], mb[k]))))
      return { col, total: Object.keys(s).length, maus: maus.length, faltaNoServidor: maus.filter((k) => !s[k]).length, faltaNoSite: maus.filter((k) => !ma[k]).length, faltaNoAdmin: maus.filter((k) => !mb[k]).length, exemplo: maus.slice(0, 1).map((k) => [k, s[k], ma[k], mb[k]]) }
    })
  }
  const ate = async (ms) => { const fim = Date.now() + ms; for (;;) { const r = await comparar(); if (r.every((x) => !x.maus) || Date.now() > fim) return r; await espera(500) } }
  const r = await ate(25000)
  const maus = r.filter((x) => x.maus)
  certo(!maus.length, `o servidor e os dois dispositivos têm o mesmo (${r.map((x) => `${x.total} ${x.col}`).join(', ')})`, maus)
  if (maus.length) {
    console.log('  estado:', await site.estado(), '/', await admin.estado(), '· apagou:', await Promise.all([site, admin].map((p) => p.js('return sessionStorage.apagou || null'))))
    console.log('  passa sozinho em mais 20 segundos?', (await ate(20000)).every((x) => !x.maus))
    await Promise.all([site.recarregar(), admin.recarregar()]); await espera(5000)
    console.log('  passa ao recarregar?', (await ate(8000)).every((x) => !x.maus))
  }
  certo(!b1.erros.length && !b2.erros.length, 'nenhum erro de JavaScript', [...new Set([...b1.erros, ...b2.erros])].slice(0, 4))
})
