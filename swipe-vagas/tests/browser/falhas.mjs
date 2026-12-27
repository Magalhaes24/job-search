// Provoca as falhas que contam: sem rede, servidor em baixo ou apagado, dois dispositivos, entrada falhada e versão nova.
import { appendFile, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { certo, correr, desligarSite, espera, gravarServidor, lerServidor, ligarSite, limparServidor, servidorTem, site, SITE } from './ajuda.mjs'

const gostar = (n, desde = 0) => `for (let i = 0; i < ${n}; i++) { document.querySelectorAll('.mini-b.like')[${desde} + i].click(); await new Promise((r) => setTimeout(r, 60)) }`

await correr(2, async (telemovel, computador) => {
  console.log('Abrir sem rede')
  const p = await telemovel.novaPagina(`${SITE}/?perfil=chancha#/explorar`)
  certo(await p.ateEstado('Sincronizado'), 'liga-se ao servidor')
  await p.js(gostar(8))
  let dec = await servidorTem('chancha/decisoes', (d) => Object.keys(d).length === 8)
  certo(Object.keys(dec).length === 8, 'oito decisões chegam ao servidor', Object.keys(dec).length)
  certo(await p.ate("(await navigator.serviceWorker.getRegistration())?.active?.state === 'activated'", 15000), 'a app fica guardada no dispositivo')
  await desligarSite()
  await p.rede(false)
  await p.recarregar()
  certo(await p.ate("document.querySelectorAll('.mini-b.like').length > 10"), 'abre com o site em baixo e sem rede')
  const vazios = []
  for (const ecra of ['descobrir', 'gostei', 'candidaturas', 'historico', 'analise', 'explorar', 'progresso', 'conta']) {
    await p.js(`location.hash = '#/${ecra}'`)
    if (!(await p.ate("document.querySelector('main h1') && !document.querySelector('[role=alert]')", 5000))) vazios.push(ecra)
  }
  certo(!vazios.length, 'os oito ecrãs abrem sem rede', vazios)
  await p.js("location.hash = '#/explorar'")
  await p.ate("document.querySelectorAll('.mini-b.like').length > 10")
  await p.js(gostar(2, 12))
  certo(await p.ateEstado('Sem ligação'), 'diz que está sem ligação', await p.estado())
  await ligarSite()
  await p.rede(true)
  dec = await servidorTem('chancha/decisoes', (d) => Object.keys(d).length === 10, 25000)
  certo(Object.keys(dec).length === 10, 'o que se decidiu sem rede segue quando ela volta', Object.keys(dec).length)
  certo(await p.ateEstado('Sincronizado', 20000), 'volta a «Sincronizado»', await p.estado())

  console.log('Dois dispositivos')
  const id = Object.keys(dec)[0]
  const c = await computador.novaPagina(`${SITE}/?perfil=chancha#/explorar/${id}`)
  certo(await c.ate("[...document.querySelectorAll('.folha button')].some((b) => /Já enviei/.test(b.textContent))"), 'o computador vê a vaga')
  await c.ateEstado('Sincronizado')
  await c.js("[...document.querySelectorAll('.folha button')].find((b) => /Já enviei/.test(b.textContent)).click()")
  const cand = (await servidorTem('chancha/candidaturas', (x) => x[id]?.estado === 'enviada'))[id]
  const velha = cand.ts - 60000
  await gravarServidor(`chancha/candidaturas/${id}`, ['nota', 'ts', 'campos.nota', 'campos.`_ts`'], { nota: 'escrita sem rede', ts: velha, campos: { nota: velha, _ts: velha } })
  certo(await c.ate(`JSON.parse(localStorage.getItem('swipe-vagas:v1:chancha')).candidaturas[${id}].nota === 'escrita sem rede'`), 'uma nota atrasada aparece')
  const final = (await servidorTem('chancha/candidaturas', (x) => x[id]?.estado === 'enviada' && x[id]?.nota))[id]
  certo(final.estado === 'enviada' && final.nota === 'escrita sem rede', 'e não apaga a fase', final)

  console.log('Mudar de app a meio de uma nota')
  await c.ate("document.querySelector('.folha textarea')")
  const guardada = await c.js(`
    const a = document.querySelector('.folha textarea')
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(a, 'nota a meio')
    a.dispatchEvent(new Event('input', { bubbles: true }))
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
    document.dispatchEvent(new Event('visibilitychange'))
    delete document.visibilityState
    return localStorage.getItem('swipe-vagas:v1:chancha').includes('nota a meio')`)
  certo(guardada, 'a nota fica guardada na hora')

  console.log('Dois perfis no mesmo browser')
  const t = await computador.novaPagina(`${SITE}/?perfil=teste#/explorar`)
  await t.ateEstado('Sincronizado')
  await t.ate("document.querySelectorAll('.mini-b.like').length > 10")
  await t.js(gostar(1))
  await c.js("history.back(); location.hash = '#/explorar'")
  await c.ate("document.querySelectorAll('.mini-b.like').length > 20")
  await c.js(gostar(1, 20))
  const [dt, dc] = await Promise.all([servidorTem('teste/decisoes', (d) => Object.keys(d).length === 1), servidorTem('chancha/decisoes', (d) => Object.keys(d).length === 11)])
  certo(Object.keys(dt).length === 1 && Object.keys(dc).length === 11, 'gravam os dois, cada um no seu sítio', [Object.keys(dt).length, Object.keys(dc).length])

  console.log('Servidor apagado')
  await limparServidor()
  const reposto = await servidorTem('chancha/decisoes', (d) => Object.keys(d).length === 11, 40000)
  certo(Object.keys(reposto).length === 11, 'os dispositivos repõem as decisões', Object.keys(reposto).length)
  certo(Object.keys((await c.local('chancha')).decisoes).length === 11, 'e não perdem a sua cópia')

  console.log('Apagar os dados de teste com outro dispositivo a usar o site')
  const t2 = await telemovel.novaPagina(`${SITE}/?perfil=teste#/explorar`)
  await t2.ateEstado('Sincronizado')
  await t2.ate("document.querySelectorAll('.mini-b.like').length > 30")
  await t.js("location.hash = '#/progresso'")
  await t.ate("[...document.querySelectorAll('main button')].some((b) => /Apagar/.test(b.textContent))")
  await t.js("[...document.querySelectorAll('main button')].find((b) => /Apagar/.test(b.textContent)).click()")
  await t.ate("document.querySelector('[role=dialog], [role=alertdialog]')")
  await Promise.all([
    t.js("[...document.querySelectorAll('[role=dialog] button, [role=alertdialog] button')].find((b) => b.textContent.trim() === 'Apagar').click()"),
    t2.js(gostar(25, 1).replace('60)', '15)')),
  ])
  let ids
  for (let i = 0; i < 40; i++) {
    const [st, lt, lt2] = await Promise.all([lerServidor('teste/decisoes'), t.local('teste'), t2.local('teste')])
    ids = [st, lt.decisoes, lt2.decisoes].map((x) => Object.keys(x).sort().join())
    if (i > 5 && ids[0] === ids[1] && ids[0] === ids[2]) break
    await espera(400)
  }
  certo(ids[0] === ids[1] && ids[0] === ids[2], 'os três ficam com o mesmo', ids.map((x) => x.split(',').filter(Boolean).length))

  console.log('Apagar os dados de teste e decidir logo a seguir')
  const maus = [] // depende do instante exato: repete-se
  for (let volta = 0; volta < 6; volta++) {
    await t2.js(`
      location.hash = '#/progresso'
      const botao = async (onde, texto) => { for (let i = 0; i < 80; i++) { const b = [...document.querySelectorAll(onde)].find((x) => texto.test(x.textContent.trim())); if (b) return b; await new Promise((r) => setTimeout(r, 50)) } }
      ;(await botao('main button', /^Apagar dados/)).click()
      ;(await botao('[role=dialog] button, [role=alertdialog] button', /^Apagar$/)).click()
      location.hash = '#/explorar'
      await botao('.mini-b.like', /^/)
      ${gostar(12, 1).replace('60)', '10)')}`)
    let tres
    for (let i = 0; i < 20; i++) {
      tres = (await Promise.all([lerServidor('teste/decisoes'), t.local('teste').then((x) => x.decisoes), t2.local('teste').then((x) => x.decisoes)])).map((x) => Object.keys(x).length)
      if (tres.every((n) => n === 12)) break
      await espera(300)
    }
    if (!tres.every((n) => n === 12)) maus.push(tres)
  }
  certo(!maus.length, 'em seis voltas, ficam só as doze novas nos três sítios', maus)

  console.log('Entrada falhada')
  const novo = await computador.novaPagina(`${SITE}/?perfil=teste&modo=admin#/painel`, { bloqueado: ['*9099*'] })
  certo(await novo.ate("document.querySelector('main h1')"), 'abre mesmo sem conseguir entrar')
  await novo.bloquear([])
  certo(await novo.ateEstado('Sincronizado', 20000), 'entra sozinha quando a entrada volta a funcionar', await novo.estado())

  console.log('Versão nova')
  const faixa = "/versão nova/.test(document.querySelector('.faixa-versao')?.textContent || '')"
  const procurar = () => p.js('(await navigator.serviceWorker.getRegistration()).update()')
  await appendFile(join(site, 'sw.js'), '\n// só isto mudou\n')
  await procurar()
  await espera(2500)
  certo(!(await p.js(`return ${faixa}`)), 'não avisa quem já tem a versão publicada')
  // Como numa publicação a sério: mudam os nomes de todos os ficheiros, e as referências de uns aos outros.
  const assets = await readdir(join(site, 'assets'))
  const novoNome = (f) => f.replace(/(\.\w+)$/, 'N$1')
  const trocar = (texto) => assets.reduce((x, f) => x.replaceAll(f, novoNome(f)), texto)
  await Promise.all([
    ...assets.map(async (f) => writeFile(join(site, 'assets', novoNome(f)), /\.(js|css)$/.test(f) ? trocar(await readFile(join(site, 'assets', f), 'utf8')) : await readFile(join(site, 'assets', f)))),
    ...['index.html', 'sw.js'].map(async (f) => writeFile(join(site, f), trocar(await readFile(join(site, f), 'utf8')))),
  ])
  await procurar()
  certo(await p.ate(faixa), 'avisa que há uma versão nova')
  if (process.env.IMAGENS) { await p.ecra(`${process.env.IMAGENS}/versao-tel.png`); await p.ecra(`${process.env.IMAGENS}/versao-pc.png`, 1280, 800) }
  await p.js("setTimeout(() => document.querySelector('.faixa-versao button').click(), 0)")
  certo(await p.ate(`/N\\.js$/.test(document.querySelector('script[src*="assets/index-"]')?.src) && document.querySelector('main h1') && !(${faixa})`), '«Atualizar» abre-a, e o aviso desaparece', await p.js("return [document.querySelector('script[src*=\"assets/index-\"]')?.src, document.querySelector('main')?.innerText.slice(0, 80), document.querySelector('.faixa-versao')?.textContent]"))
  await p.js("location.hash = '#/analise'")
  certo(await p.ate("/^Análise/.test(document.querySelector('main h1')?.textContent || '')"), 'e os outros ecrãs abrem na versão nova')

  certo(!telemovel.erros.length && !computador.erros.length, 'nenhum erro de JavaScript', [...telemovel.erros, ...computador.erros].slice(0, 3))
})
