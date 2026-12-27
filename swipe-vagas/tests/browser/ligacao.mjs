// Uma ligação que morre sem avisar (o telemóvel passa de Wi-Fi para dados): quanto tempo ficam as decisões por enviar?
import { calar, certo, correr, espera, gravarServidor, lerServidor, servidorTem, SITE } from './ajuda.mjs'

const LIMITE = Number(process.env.LIMITE || 30) * 1000

await correr(1, async (b) => {
  const p = await b.novaPagina(`${SITE}/?perfil=chancha#/explorar`)
  await p.ateEstado('Sincronizado')
  await p.ate("document.querySelectorAll('.mini-b.like').length > 30")
  const gostar = (i) => p.js(`document.querySelectorAll('.mini-b.like')[${i}].click()`)
  await gostar(0)
  await servidorTem('chancha/decisoes', (d) => Object.keys(d).length === 1)
  calar(4000)
  let t0 = Date.now()
  for (const i of [3, 5, 7]) { await gostar(i); await espera(400) }
  const d = await servidorTem('chancha/decisoes', (x) => Object.keys(x).length === 4, LIMITE)
  certo(Object.keys(d).length === 4, `quatro segundos sem resposta: as decisões chegam ao fim de ${((Date.now() - t0) / 1000).toFixed(1)} s`, [Object.keys(d).length, await p.estado()])
  certo(await p.ateEstado('Sincronizado', LIMITE), `e o site volta a dizer «Sincronizado» aos ${((Date.now() - t0) / 1000).toFixed(1)} s`, await p.estado())

  // O telemóvel suspende o site e a ligação morre entretanto. Ao voltar, tem de se ver logo o que mudou noutro dispositivo.
  await p.mostrar('hidden')
  await espera(10500)
  calar()
  await gravarServidor('chancha/decisoes/300', ['id', 'estado', 'star', 'ts'], { id: 300, estado: 'like', star: 0, ts: Date.now() })
  t0 = Date.now()
  await p.mostrar('visible')
  const viu = await p.ate("JSON.parse(localStorage.getItem('swipe-vagas:v1:chancha')).decisoes[300]", LIMITE)
  certo(viu, `de volta ao site, o que vem de fora chega em ${((Date.now() - t0) / 1000).toFixed(1)} s`, await p.estado())

  // Desfazer um «Já enviei» apaga a candidatura: esse pedido também não pode ficar preso.
  const botao = (onde, texto) => `[...document.querySelectorAll('${onde}')].find((x) => ${texto}.test(x.textContent.trim()))`
  await p.js("location.hash = '#/explorar/313'")
  await p.ate(botao('.folha button', /^Gosto$/))
  await p.js(`${botao('.folha button', /^Gosto$/)}.click()`)
  await p.ate(botao('.folha button', /^Já enviei$/))
  await p.js(`${botao('.folha button', /^Já enviei$/)}.click()`)
  await servidorTem('chancha/candidaturas', (x) => x[313]?.estado === 'enviada')
  await p.ateEstado('Sincronizado')
  await p.ate(botao('.toast button', /Desfazer/))
  calar(4000)
  t0 = Date.now()
  await p.js(`${botao('.toast button', /Desfazer/)}.click()`)
  const sem = await servidorTem('chancha/candidaturas', (x) => !x[313], LIMITE)
  certo(!sem[313], `apagar num túnel: o pedido chega ao fim de ${((Date.now() - t0) / 1000).toFixed(1)} s`, await p.estado())
  await p.ateEstado('Sincronizado', LIMITE)

  // A rede volta, mas os primeiros segundos ainda não respondem. Sem nada por enviar, tem de se ligar na mesma.
  await p.rede(false)
  await espera(1500)
  calar(4000)
  t0 = Date.now()
  await p.rede(true)
  certo(await p.ateEstado('Sincronizado', 40000), `a rede volta fraca: «Sincronizado» ao fim de ${((Date.now() - t0) / 1000).toFixed(1)} s`, await p.estado())
  certo(!b.erros.length, 'nenhum erro de JavaScript', b.erros.slice(0, 3))
})
