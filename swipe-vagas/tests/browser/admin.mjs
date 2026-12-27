// O modo admin a sério: criar a conta, entrar, percorrer os ecrãs, trabalhar com a Chancha ao mesmo tempo e sair.
import { randomUUID } from 'node:crypto'
import { apagarConta, certo, correr, servidorTem, SITE } from './ajuda.mjs'

const SENHA = randomUUID()
await apagarConta('admin@job-search.app')
const escrever = (seletor, texto) => `const e = document.querySelector(${JSON.stringify(seletor)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, ${JSON.stringify(texto)}); e.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => setTimeout(r, 60))`
const carregar = (onde, texto) => `[...document.querySelectorAll(${JSON.stringify(onde)})].find((b) => ${texto}.test(b.textContent.trim())).click()`

await correr(2, async (dele, dela) => {
  console.log('Entrada')
  const a = await dele.novaPagina(`${SITE}/?perfil=chancha&modo=admin`)
  certo(await a.ate("document.querySelector('.porta input')"), 'pede a palavra-passe')
  await a.js(`${escrever('.porta input', SENHA)}; ${carregar('.porta button', /^Entrar$/)}`)
  if (await a.ate("[...document.querySelectorAll('.porta button')].some((b) => /^Criar e entrar$/.test(b.textContent))", 6000)) await a.js(carregar('.porta button', /^Criar e entrar$/))
  certo(await a.ateEstado('Sincronizado', 20000), 'cria a conta na primeira vez e entra', await a.js("return document.querySelector('.porta')?.innerText"))

  console.log('A Chancha e o admin ao mesmo tempo')
  const c = await dela.novaPagina(`${SITE}/?perfil=chancha#/explorar`)
  await c.ateEstado('Sincronizado')
  await c.ate("document.querySelectorAll('.mini-b.like').length > 10")
  await c.js("document.querySelectorAll('.mini-b.like')[2].click()")
  const id = Object.keys(await servidorTem('chancha/decisoes', (d) => Object.keys(d).length === 1))[0]
  certo(await a.ate(`JSON.parse(localStorage.getItem('swipe-vagas:v1:chancha')).decisoes[${id}]`), 'o admin vê a decisão dela')
  await a.js(`location.hash = '#/explorar/${id}'`)
  const jaEnviei = "[...document.querySelectorAll('.folha button')].find((b) => /^Marcar como enviada$/.test(b.textContent))"
  certo(await a.ate(jaEnviei), 'abre a vaga', await a.js("return [...document.querySelectorAll('.folha button')].map((b) => b.textContent).slice(0, 20)"))
  await a.js(`${jaEnviei}?.click()`)
  certo(await c.ate(`JSON.parse(localStorage.getItem('swipe-vagas:v1:chancha')).candidaturas[${id}]?.estado === 'enviada'`), 'ela vê a candidatura que ele marcou')

  console.log('O admin remove a candidatura enquanto ela lhe mexe sem rede')
  await c.js(`location.hash = '#/explorar/${id}'`)
  await c.ate("document.querySelector('.folha textarea')")
  await c.rede(false)
  await c.js("const a = document.querySelector('.folha textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(a, 'escrita sem rede'); a.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => setTimeout(r, 900))")
  await a.js(`${carregar('.folha button', /^Remover do acompanhamento$/)}; await new Promise((r) => setTimeout(r, 400)); ${carregar('[role=dialog] button, [role=alertdialog] button', /^Remover$/)}`)
  const sem = await servidorTem('chancha/candidaturas', (x) => !x[id])
  certo(!sem[id] && !(await a.local('chancha')).candidaturas[id], 'fica removida no servidor e no painel')
  await c.rede(true)
  const volta = (await servidorTem('chancha/candidaturas', (x) => x[id]?.nota && x[id]?.estado, 25000))[id]
  certo(volta?.nota === 'escrita sem rede' && volta?.estado === 'enviada', 'a nota dela não se perde: a candidatura volta inteira', volta)
  certo(await a.ate(`JSON.parse(localStorage.getItem('swipe-vagas:v1:chancha')).candidaturas[${id}]?.nota === 'escrita sem rede'`), 'e o admin vê-a sem recarregar')

  console.log('Falhas do site')
  await c.js("setTimeout(() => { throw new Error('falha de propósito') }, 0)")
  await servidorTem('chancha/falhas', (f) => Object.keys(f).length === 1)
  const partidos = []
  for (const ecra of ['painel', 'candidaturas', 'explorar', 'textos', 'dossie', 'analise', 'conta', 'dados']) {
    await a.js(`location.hash = '#/${ecra}'`)
    if (!(await a.ate(`location.hash.startsWith('#/${ecra}') && document.querySelector('main h1') && !document.querySelector('[role=alert] h3')`, 5000))) partidos.push([ecra, await a.js('return location.hash')])
  }
  certo(!partidos.length, 'todos os ecrãs do admin abrem', partidos)
  certo(await a.ate("/falha de propósito/.test(document.querySelector('.ad-falhas')?.textContent || '')"), 'a falha no telemóvel dela aparece em «Dados»', await a.js("return document.querySelector('main').innerText.slice(-400)"))

  if (process.env.IMAGENS) { await a.js("document.querySelector('.ad-falhas details').open = true; document.querySelector('.ad-falhas').scrollIntoView({ block: 'center' })"); await a.ecra(`${process.env.IMAGENS}/falhas-tel.png`); await a.ecra(`${process.env.IMAGENS}/falhas-pc.png`, 1280, 800) }

  console.log('Sair')
  const a2 = await dele.novaPagina(`${SITE}/?perfil=chancha&modo=admin#/dados`)
  await a2.ate("[...document.querySelectorAll('main button')].some((b) => /Terminar sessão/.test(b.textContent))")
  await a2.js(`setTimeout(() => { ${carregar('main button', /Terminar sessão/)} }, 0)`)
  certo(await a2.ate("document.querySelector('.porta input')"), 'termina a sessão')
  certo(await a.ate("document.querySelector('.porta input')"), 'o outro separador também volta à entrada')
  certo(await c.ateEstado('Sincronizado'), 'e o site dela continua ligado', await c.estado())
  await a2.js(`${escrever('.porta input', 'errada')}; ${carregar('.porta button', /^Entrar$/)}`)
  certo(await a2.ate("/errada/i.test(document.querySelector('.porta [role=alert]')?.textContent || '')"), 'com a palavra-passe errada não entra')

  const erros = [...dele.erros, ...dela.erros].filter((e) => !/falha de propósito/.test(e))
  certo(!erros.length, 'nenhum erro de JavaScript', erros.slice(0, 3))
})
