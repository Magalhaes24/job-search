import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { connect, createServer as createTcp } from 'node:net'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join, normalize } from 'node:path'
import { build } from 'vite'

// Peças comuns aos testes no browser: o site compilado, o Firestore visto de fora e o próprio browser.

const PORTA = Number(process.env.PORTA_TESTE || 4175)
export const SITE = `http://localhost:${PORTA}`
const PROJETO = process.env.VITE_EMULADOR || 'demo-vagas' // cada teste em paralelo usa o seu
const BASE = `http://127.0.0.1:8080/v1/projects/${PROJETO}/databases/(default)/documents`
export const espera = (ms) => new Promise((r) => setTimeout(r, ms))
const pasta = await mkdtemp(join(tmpdir(), 'vagas-teste-'))
export const site = join(pasta, 'site')

// ---- servidor do site, que se pode desligar
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }
let servidor
export const ligarSite = () => new Promise((r) => {
  servidor = createServer(async (q, s) => {
    const p = normalize(new URL(q.url, SITE).pathname).replace(/^[\\/]+/, '') || 'index.html'
    const f = await readFile(join(site, p)).catch(() => null)
    s.writeHead(f ? 200 : 404, { 'content-type': TIPOS[extname(p)] || 'application/octet-stream', 'cache-control': 'no-cache' }).end(f || '')
  }).listen(PORTA, () => r())
})
export const desligarSite = () => new Promise((r) => { servidor.close(() => r()); servidor.closeAllConnections() })

// ---- Firestore visto de fora: «outro dispositivo»
const enc = (v) => (typeof v === 'number' ? { integerValue: String(v) } : typeof v === 'boolean' ? { booleanValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : v && typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } } : { stringValue: String(v) })
const dec = (v) => ('integerValue' in v ? Number(v.integerValue) : v.arrayValue ? (v.arrayValue.values || []).map(dec) : v.mapValue ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)])) : Object.values(v)[0])
const rest = (m, p, b) => fetch(`${BASE}/${p}`, { method: m, headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: b && JSON.stringify(b) }).then((r) => r.json())
export const lerServidor = async (col) => {
  const docs = []
  for (let pagina = ''; ;) {
    const r = await rest('GET', `users/${col}?pageSize=300${pagina && `&pageToken=${encodeURIComponent(pagina)}`}`)
    docs.push(...(r.documents || []))
    if (!(pagina = r.nextPageToken)) break
  }
  return Object.fromEntries(docs.map((d) => [d.name.split('/').pop(), Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, dec(v)]))]))
}
export const gravarServidor = (p, campos, dados) => rest('PATCH', `users/${p}?${campos.map((c) => `updateMask.fieldPaths=${encodeURIComponent(c)}`).join('&')}`, { fields: enc(dados).mapValue.fields })

// ---- intermediário entre o site e o Firestore local
// `calar(ms)` deixa as ligações abertas mas sem resposta para sempre, como num túnel ou quando o telemóvel troca de rede.
// As que se abrirem durante esses `ms` ficam iguais; as seguintes já funcionam. Com `duram`, fecham-se ao fim desse tempo,
// como faz o sistema: aqui o browser só abre seis ligações (HTTP/1.1) e, esgotadas, nada passa. O Firestore verdadeiro usa HTTP/2.
let abertas = []
let mudoAte = 0
let duracao = 0
const emudecer = (a) => { if (duracao) setTimeout(() => a.destroy(), duracao).unref() }
const intermediario = await new Promise((r) => {
  const t = createTcp((a) => {
    if (Date.now() < mudoAte) { emudecer(a); a.resume().on('error', () => {}); return }
    const b = connect(8080, '127.0.0.1')
    a.pipe(b)
    b.pipe(a)
    abertas.push([a, b])
    a.on('error', () => b.destroy()).on('close', () => b.destroy())
    b.on('error', () => a.destroy()).on('close', () => a.destroy())
  }).listen(0, '127.0.0.1', () => r(t))
})
process.env.VITE_EMULADOR_PORTA = String(intermediario.address().port)
export const calar = (ms = 0, duram = 0) => {
  mudoAte = Date.now() + ms
  duracao = duram
  const vivas = abertas.filter(([a]) => !a.destroyed)
  abertas = []
  for (const [a, b] of vivas) { emudecer(a); a.unpipe(b); b.unpipe(a); a.resume(); b.resume() }
  return vivas.length
}

// ---- browser
const exe = [process.env.NAVEGADOR, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && existsSync(p))
if (!exe) throw new Error('Não encontrei o Edge nem o Chrome. Indica o caminho na variável NAVEGADOR.')
export const abrirBrowser = async (nome) => {
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${join(pasta, nome)}`, '--no-first-run', '--no-default-browser-check', '--window-size=390,844', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] })
  process.on('exit', () => proc.kill())
  const ws = await new Promise((r, falha) => { let t = ''; proc.stderr.on('data', (d) => { t += d; const m = /ws:\/\/\S+/.exec(t); if (m) r(m[0]) }); proc.on('exit', () => falha(new Error('o browser fechou'))) })
  const liga = new WebSocket(ws)
  await new Promise((r) => { liga.onopen = r })
  let n = 0
  const aEspera = new Map()
  const erros = []
  const registo = process.env.REGISTO ? [] : null
  liga.onmessage = ({ data }) => {
    const m = JSON.parse(data)
    if (m.id) { const [r, f] = aEspera.get(m.id) || []; aEspera.delete(m.id); m.error ? f?.(new Error(m.error.message)) : r?.(m.result) }
    else if (m.method === 'Runtime.consoleAPICalled' && registo) registo.push(m.params.args.map((a) => a.value ?? a.description ?? '').join(' '))
    else if (m.method === 'Runtime.exceptionThrown') erros.push(m.params.exceptionDetails.exception?.description?.slice(0, 400) || m.params.exceptionDetails.text)
  }
  const cdp = (method, params = {}, sessionId) => new Promise((r, f) => { const id = ++n; aEspera.set(id, [r, f]); liga.send(JSON.stringify({ id, method, params, sessionId })) })
  const novaPagina = async (endereco, { antes, bloqueado } = {}) => {
    const { targetId } = await cdp('Target.createTarget', { url: 'about:blank' })
    const { sessionId: s } = await cdp('Target.attachToTarget', { targetId, flatten: true })
    await Promise.all(['Page.enable', 'Runtime.enable', 'Network.enable'].map((m) => cdp(m, {}, s)))
    const js = async (expressao) => {
      const r = await cdp('Runtime.evaluate', { expression: `(async()=>{${expressao}})()`, awaitPromise: true, returnByValue: true }, s)
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)
      return r.result.value
    }
    const ate = async (expressao, ms = 15000) => { const fim = Date.now() + ms; for (;;) { const v = await js(`return !!(${expressao})`).catch(() => null); if (v) return v; if (Date.now() > fim) return null; await espera(150) } }
    const pagina = {
      js, ate,
      ir: (u) => cdp('Page.navigate', { url: u }, s),
      recarregar: () => cdp('Page.reload', {}, s),
      rede: (ligada) => cdp('Network.emulateNetworkConditions', { offline: !ligada, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }, s),
      bloquear: (urls) => cdp('Network.setBlockedURLs', { urls }, s),
      tecla: async (key) => { for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key, code: key }, s) },
      mostrar: (v) => js(`Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => '${v}' }); document.dispatchEvent(new Event('visibilitychange'))`),
      estado: () => js("return document.querySelector('.ligacao')?.textContent"),
      ateEstado: (t, ms) => ate(`document.querySelector('.ligacao')?.textContent === '${t}'`, ms),
      local: (u) => js(`return JSON.parse(localStorage.getItem('swipe-vagas:v1:${u}'))`),
      tamanho: (width, height) => cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 }, s),
      ecra: async (ficheiro, largura = 390, altura = 844) => {
        await cdp('Emulation.setDeviceMetricsOverride', { width: largura, height: altura, deviceScaleFactor: 1, mobile: largura < 700 }, s)
        await espera(500)
        await writeFile(ficheiro, (await cdp('Page.captureScreenshot', { format: 'png' }, s)).data, 'base64')
        await cdp('Emulation.clearDeviceMetricsOverride', {}, s)
      },
      fechar: () => cdp('Target.closeTarget', { targetId }),
    }
    if (antes) await cdp('Page.addScriptToEvaluateOnNewDocument', { source: antes }, s)
    if (bloqueado) await pagina.bloquear(bloqueado)
    await pagina.ir(endereco)
    return pagina
  }
  return { novaPagina, erros, registo, fechar: () => new Promise((r) => { proc.on('exit', r); cdp('Browser.close').catch(() => {}); setTimeout(() => { proc.kill(); r() }, 4000) }) }
}

// As contas do Firebase local são comuns a todos os testes: apaga-se só a que se vai criar de novo.
export const apagarConta = async (email) => {
  const conta = (acao, corpo) => fetch(`http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-vagas/accounts:${acao}`, { method: 'POST', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify(corpo) }).then((r) => r.json())
  const { users = [] } = await conta('lookup', { email: [email] })
  for (const u of users) await conta('delete', { localId: u.localId })
}
export const limparServidor = () => fetch(BASE.replace('/v1/', '/emulator/v1/'), { method: 'DELETE' })
export const servidorTem = async (col, teste, ms = 15000) => { const fim = Date.now() + ms; for (;;) { const r = await lerServidor(col); if (teste(r) || Date.now() > fim) return r; await espera(250) } }

let falhou = 0
export const certo = (ok, texto, extra) => { if (!ok) falhou++; console.log(`${ok ? '  ok    ' : '  FALHA '} ${texto}${ok || extra === undefined ? '' : `: ${JSON.stringify(extra)}`}`) }

/** Compila, limpa o servidor local, corre os casos com `n` browsers e arruma tudo no fim. */
export async function correr(n, casos) {
  await Promise.all([build({ mode: 'emulador', logLevel: 'error', build: { outDir: site, emptyOutDir: true } }), limparServidor()])
  await ligarSite()
  const browsers = await Promise.all(Array.from({ length: n }, (_, i) => abrirBrowser(`browser${i}`)))
  try { await casos(...browsers) } catch (e) { certo(false, `o teste parou: ${e.stack}`) } finally {
    await Promise.all(browsers.map((b) => b.fechar()))
    await desligarSite().catch(() => {})
    await rm(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {})
  }
  console.log(falhou ? `\n${falhou} por corrigir` : '\nTudo certo')
  process.exit(falhou ? 1 : 0)
}
