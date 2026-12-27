// Da vaga de que se gostou até ao fim do processo: abrir a página, confirmar o envio, seguimento e candidaturas sem resposta.
import { readFile } from 'node:fs/promises'
import { certo, correr, gravarServidor, servidorTem, SITE } from './ajuda.mjs'

const dia = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const botao = (onde, texto) => `[...document.querySelectorAll('${onde}')].find((x) => ${texto}.test(x.textContent.trim()))`
// Podem estar dois avisos no ecrã: carrega no do que se acabou de fazer.
const desfazer = (texto) => `[...document.querySelectorAll('.toast')].find((x) => ${texto}.test(x.textContent)).querySelector('.toast-acao').click()`
const passo = (empresa) => `[...document.querySelectorAll('.passos > li')].find((x) => x.querySelector('b').textContent === ${JSON.stringify(empresa)})`

await correr(2, async (b, b2) => {
  const vagas = JSON.parse(await readFile(new URL('../../src/data/vagas.json', import.meta.url), 'utf8'))
  const unicas = vagas.filter((v) => !v.removida && Number(v.ativa) === 1 && !/^\d/.test(v.deadline) && /^https?:/.test(v.link) && vagas.filter((x) => x.empresa === v.empresa).length === 1)
  const [parada, recente, seguir, ...resto] = unicas
  const caladas = resto.slice(0, 5)
  const gosto = (v, dias) => gravarServidor(`teste/decisoes/${v.id}`, ['id', 'estado', 'star', 'ts'], { id: v.id, estado: 'like', star: false, ts: Date.now() - dias * 864e5 })
  const cand = (v, c) => { const d = { id: v.id, ts: Date.now() - 1e6, ...c }; return gravarServidor(`teste/candidaturas/${v.id}`, Object.keys(d), d) }
  await Promise.all([
    gosto(parada, 48), gosto(recente, 1), gosto(seguir, 20), ...caladas.map((v) => gosto(v, 70)),
    cand(seguir, { estado: 'enviada', dataEnvio: dia(-12), seguimento: dia(-4), contacto: 'Ana Silva, ana@empresa.example' }),
    ...caladas.map((v, i) => cand(v, { estado: i % 2 ? 'enviada' : 'em-analise', dataEnvio: dia(-60 - i), seguimento: dia(-52 - i) })),
  ])
  const servidor = async (v, teste) => (await servidorTem('teste/candidaturas', (x) => teste(x[v.id] || {})))[v.id]

  console.log('Vagas paradas')
  const p = await b.novaPagina(`${SITE}/?perfil=teste#/candidaturas`, { antes: "window.abertas = []; window.open = (u) => { window.abertas.push(u); return null }" })
  await p.ateEstado('Sincronizado')
  certo(await p.ate(`/Por enviar há 48 dias, sem prazo/.test(${passo(parada.empresa)}?.textContent)`), 'uma vaga parada há 48 dias aparece nos próximos passos')
  certo(!(await p.js(`return !!${passo(recente.empresa)}`)), 'uma de que se gostou ontem ainda não')

  console.log('Abrir a página e voltar')
  await p.js(`${passo(parada.empresa)}.querySelector('.passo-info').click()`)
  await p.ate(botao('.folha button', '/^Candidatar-me$/'))
  await p.js(`${botao('.folha button', '/^Candidatar-me$/')}.click()`)
  certo(await p.ate("/Enviaste a candidatura/.test(document.querySelector('.folha .confirma')?.textContent)") && (await p.js('return window.abertas[0]')) === parada.link, 'abre a página da empresa e pergunta se foi enviada')
  certo((await servidor(parada, (c) => c.abriuEm > 0))?.abriuEm > 0, 'a hora fica guardada no servidor')
  await p.js("location.hash = '#/gostei'")
  await p.recarregar()
  certo(await p.ate(`document.querySelector('.por-confirmar')?.textContent.includes(${JSON.stringify(parada.empresa)})`), 'depois de recarregar, a pergunta continua em Gostei')
  await p.js(`${botao('.por-confirmar button', '/^Ainda não$/')}.click()`)
  certo(await p.ate("!document.querySelector('.por-confirmar')"), '«Ainda não» tira a pergunta')
  await p.js("location.hash = '#/candidaturas'")
  certo(await p.ate(`/Por enviar há 48 dias/.test(${passo(parada.empresa)}?.textContent)`), 'e a vaga volta a contar como parada')

  await p.js(`location.hash = '#/explorar/${parada.id}'`)
  await p.ate(botao('.folha button', '/^Candidatar-me$/'))
  await p.js(`${botao('.folha button', '/^Candidatar-me$/')}.click()`)
  await p.js("location.hash = '#/candidaturas'")
  await p.ate(`/Página aberta hoje/.test(${passo(parada.empresa)}?.textContent)`)
  await p.js(`[...${passo(parada.empresa)}.querySelectorAll('button')].find((x) => /^Já foi enviada$/.test(x.textContent)).click()`)
  const enviada = await servidor(parada, (c) => c.estado === 'enviada')
  certo(enviada?.estado === 'enviada' && enviada.dataEnvio === dia(0) && enviada.seguimento === dia(8), '«Já foi enviada» regista o envio e marca o seguimento', enviada)

  console.log('Passar uma vaga que já se tinha aberto')
  await p.js(`location.hash = '#/explorar/${recente.id}'`)
  await p.ate(botao('.folha button', '/^Candidatar-me$/'))
  await p.js(`${botao('.folha button', '/^Candidatar-me$/')}.click()`)
  await servidor(recente, (c) => c.abriuEm > 0)
  await p.js(`${botao('.folha button', '/^Afinal, passo$/')}.click()`)
  await p.js("location.hash = '#/candidaturas'")
  await p.ate("document.querySelector('.kb')")
  certo(await p.ate(`![...document.querySelectorAll('.kb-cartao b, .passos b')].some((x) => x.textContent === ${JSON.stringify(recente.empresa)})`), 'sai do quadro e dos próximos passos')

  console.log('Seguimento')
  await p.js(`${passo(seguir.empresa)}.querySelector('.passo-info').click()`)
  await p.ate(botao('.folha summary', '/^Email de seguimento/'))
  await p.js(`${botao('.folha summary', '/^Email de seguimento/')}.click()`)
  const email = await p.js("return { texto: document.querySelector('.seg-email pre').textContent, href: document.querySelector('.seg-email a').getAttribute('href') }")
  const semNotas = (t) => t.replace(/\s*\([^()]*\)/g, '').trim()
  certo(email.texto.includes(semNotas(seguir.role)) && email.texto.includes(semNotas(seguir.empresa)) && !/\{|undefined/.test(email.texto), 'o email traz a função e a empresa', email.texto)
  certo(email.href.startsWith('mailto:ana@empresa.example?subject=') && decodeURIComponent(email.href).includes(semNotas(seguir.role)), 'e abre já com o contacto e o assunto', email.href)
  if (process.env.IMAGENS) { await p.js("document.querySelector('.seg-email').scrollIntoView({ block: 'center' })"); await p.ecra(`${process.env.IMAGENS}/seguimento-tel.png`); await p.ecra(`${process.env.IMAGENS}/seguimento-pc.png`, 1280, 800) }
  await p.js("document.querySelector('.folha-x').click()")
  await p.ate("!document.querySelector('.folha')")
  await p.js(`[...${passo(seguir.empresa)}.querySelectorAll('button')].find((x) => /^Adiar uma semana$/.test(x.textContent)).click()`)
  certo((await servidor(seguir, (c) => c.seguimento === dia(7)))?.seguimento === dia(7) && await p.ate(`!${passo(seguir.empresa)}`), 'adiar tira-o da lista por uma semana')
  await p.js(desfazer('/adiado para/'))
  certo((await servidor(seguir, (c) => c.seguimento === dia(-4)))?.seguimento === dia(-4) && await p.ate(passo(seguir.empresa)), 'e «Desfazer» volta a pô-lo')
  await p.js(`[...${passo(seguir.empresa)}.querySelectorAll('button')].find((x) => /^Seguimento feito$/.test(x.textContent)).click()`)
  const feito = await servidor(seguir, (c) => c.seguimentoEnviado)
  certo(feito?.seguimentoEnviado && feito.seguimentoEm === dia(0) && await p.ate(`!${passo(seguir.empresa)}`), '«Seguimento feito» fica registado e sai da lista', feito)

  console.log('Sem resposta')
  certo(await p.ate("/^5 candidaturas sem resposta/i.test(document.querySelector('.caladas')?.textContent)"), 'as caladas juntam-se numa linha', await p.js("return document.querySelector('.caladas')?.textContent"))
  const a = await b2.novaPagina(`${SITE}/?perfil=teste&modo=admin#/painel`)
  certo(await a.ate("/^5 candidaturas sem resposta/i.test(document.querySelector('.caladas')?.textContent)"), 'e o admin vê o mesmo no Painel')
  await p.js(`${botao('.caladas button', '/^Encerrar todas$/')}.click()`)
  await p.ate(botao('.confirma-caixa button', '/^Encerrar$/'))
  await p.js(`${botao('.confirma-caixa button', '/^Encerrar$/')}.click()`)
  const estados = (x) => caladas.map((v) => x[v.id]?.estado)
  const fim = estados(await servidorTem('teste/candidaturas', (x) => estados(x).every((e) => e === 'sem-resposta')))
  certo(fim.every((e) => e === 'sem-resposta') && await p.ate("!document.querySelector('.caladas')"), 'encerra as cinco de uma vez', fim)
  await p.js(desfazer('/5 candidaturas encerradas/'))
  const antes = caladas.map((_, i) => (i % 2 ? 'enviada' : 'em-analise'))
  const reposto = estados(await servidorTem('teste/candidaturas', (x) => JSON.stringify(estados(x)) === JSON.stringify(antes)))
  certo(JSON.stringify(reposto) === JSON.stringify(antes) && await p.ate("document.querySelector('.caladas')"), 'e «Desfazer» repõe cada uma na fase em que estava', reposto)
  const eventos = Object.values(await servidorTem('teste/eventos', (x) => !Object.values(x).some((e) => caladas.some((v) => v.id === e.id))))
  certo(!eventos.some((e) => caladas.some((v) => v.id === e.id)), 'sem deixar rasto na atividade')

  certo(!b.erros.length && !b2.erros.length, 'nenhum erro de JavaScript', [...b.erros, ...b2.erros].slice(0, 3))
})
