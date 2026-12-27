// Percorre todos os ecrãs, do site e do admin, em seis larguras: nada pode sair para o lado nem ficar esmagado.
import { readFile } from 'node:fs/promises'
import { certo, correr, espera, gravarServidor, SITE } from './ajuda.mjs'

const LARGURAS = [[360, 740], [390, 844], [768, 1024], [1024, 768], [1280, 800], [1920, 1080]]
const FASES = ['em-preparacao', 'enviada', 'em-analise', 'teste', 'entrevista', 'final', 'oferta', 'aceite', 'recusada', 'retirada', 'sem-resposta']

// Texto com oito letras ou mais num espaço onde não cabem três é texto que não se lê.
const VER = `
  const maus = []
  if (/Não consegui/.test(document.querySelector('.toast')?.textContent || '')) maus.push('aviso: ' + document.querySelector('.toast').textContent)
  if (document.documentElement.scrollWidth > innerWidth + 1) maus.push('sai para o lado: ' + document.documentElement.scrollWidth)
  if (document.querySelector('[role=alert] h3')) maus.push('ecrã de erro')
  for (const e of document.querySelectorAll(':is(main, .folha) :is(h1, h2, h3, b, span, small, p, a, button, label, td, th, li, em, strong)')) {
    const texto = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join('').trim()
    if (texto.length < 8 || e.closest('[aria-hidden=true], .so-leitor, svg')) continue
    const r = e.getBoundingClientRect(); const c = getComputedStyle(e)
    if (c.visibility === 'hidden' || c.display === 'none' || !e.getClientRects().length || +c.opacity === 0 || c.clipPath !== 'none' || c.clip !== 'auto') continue
    if (r.width < 36) maus.push('esmagado (' + Math.round(r.width) + ' px): ' + texto.slice(0, 40) + ' <' + e.tagName.toLowerCase() + ' ' + e.className + '> em ' + e.parentElement.className)
  }
  for (const e of document.querySelectorAll(':is(main, .folha) :is(button.btn, a.btn)')) if (e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 2) maus.push('cortado no botão: ' + e.textContent.trim().slice(0, 40))
  // O cartão do baralho tem altura fixa: o que não couber fica cortado sem se notar.
  for (const c of document.querySelectorAll('.deck-carta.topo .carta-vaga')) {
    const fundo = c.getBoundingClientRect().bottom
    for (const e of c.children) if (e.getClientRects().length && e.getBoundingClientRect().bottom > fundo + 1) maus.push('cortado no cartão: ' + e.className)
  }
  return [...new Set(maus)].slice(0, 6)`

const dia = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

await correr(4, async (...bs) => {
  const vagas = JSON.parse(await readFile(new URL('../../src/data/vagas.json', import.meta.url), 'utf8'))
  const agora = Date.now()
  const comprida = vagas.filter((v) => !v.removida).sort((a, b) => (b.area + b.empresa + b.role).length - (a.area + a.empresa + a.role).length)
  await Promise.all(comprida.slice(0, 40).map((v, i) => gravarServidor(`teste/decisoes/${v.id}`, ['id', 'estado', 'star', 'ts'], { id: v.id, estado: i % 4 === 3 ? 'pass' : 'like', star: i % 5 === 0, ts: agora - i * 2e8 })))
  await Promise.all(FASES.map((estado, i) => {
    const c = { id: comprida[i].id, estado, maxEtapa: estado, dataEnvio: dia(-17), seguimento: dia(-9), ...(estado === 'em-preparacao' && { abriuEm: agora - 2e8 }), contacto: 'recrutamento.internacional@empresa-com-nome-comprido.example', nota: 'Uma nota com algum tamanho, para ver como quebra a linha no telemóvel.', historico: [{ estado, ts: agora - i * 9e6, por: 'chancha' }], ts: agora }
    return gravarServidor(`teste/candidaturas/${c.id}`, Object.keys(c), c)
  }))
  // Caladas há muito tempo, para o grupo «sem resposta».
  await Promise.all([0, 1, 2, 3, 4].map((i) => {
    const c = { id: comprida[20 + i].id, estado: i % 2 ? 'enviada' : 'em-analise', dataEnvio: dia(-69 + i), seguimento: dia(-61 + i), ts: agora }
    return gravarServidor(`teste/candidaturas/${c.id}`, Object.keys(c), c)
  }))
  const percorrer = async (b, nome, endereco, ecras) => {
    const p = await b.novaPagina(endereco)
    await p.ateEstado('Sincronizado')
    await espera(600)
    const maus = {}
    for (const ecra of ecras) {
      await p.js(`location.hash = '#/${ecra}'`)
      const abriu = await p.ate(`document.querySelector('nav [aria-current=page], .nav .on') && location.hash.startsWith('#/${ecra.split('/')[0]}') && document.querySelector('main h1')`, 5000)
      if (!abriu) { maus[ecra] = ['não abriu']; continue }
      if (ecra === 'descobrir') { await p.js("[...document.querySelectorAll('[role=dialog] button')].find((b) => /Começar/.test(b.textContent))?.click()"); await espera(500) }
      if (ecra.includes('/') && !(await p.ate("document.querySelector('.folha')", 4000))) maus[ecra] = ['a ficha não abriu']
      for (const [l, a] of LARGURAS) {
        await p.tamanho(l, a)
        await espera(220)
        const r = await p.js(VER)
        if (r.length) maus[`${ecra} a ${l}`] = r
        if (process.env.IMAGENS && (l === 390 || l === 1280)) await p.ecra(`${process.env.IMAGENS}/ecra-${nome}-${ecra.replace('/', '-')}-${l}.png`, l, a)
      }
      if (ecra.includes('/')) await p.js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")
    }
    certo(!Object.keys(maus).length, `${nome}: ${ecras.length} ecrãs em ${LARGURAS.length} larguras`, maus)
  }
  const ficha = `explorar/${comprida[4].id}`
  const site = `${SITE}/?perfil=teste`
  const admin = `${site}&modo=admin`
  // Quatro browsers, cada um com parte dos ecrãs: em série demorava o dobro.
  await Promise.all([
    percorrer(bs[0], 'site', site, ['descobrir', 'gostei', 'candidaturas', 'historico', ficha]),
    percorrer(bs[1], 'site', site, ['analise', 'explorar', 'progresso', 'conta']),
    percorrer(bs[2], 'admin', admin, ['painel', 'candidaturas', 'assistente', 'textos', 'dossie']),
    percorrer(bs[3], 'admin', admin, ['explorar', 'analise', 'dados', 'conta']),
  ])
  const erros = bs.flatMap((b) => b.erros)
  certo(!erros.length, 'nenhum erro de JavaScript', erros.slice(0, 3))
})
