// Cópia de segurança e reposição, a correr os comandos verdadeiros contra o Firebase local: npm run testar:copia
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setLogLevel } from 'firebase/firestore'

process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8080' // antes de ligar: daqui não se chega aos dados verdadeiros
process.env.COPIAS_PASTA = mkdtempSync(join(tmpdir(), 'copias-'))
const { ligar, raiz } = await import('../scripts/_ligar.mjs')
const { CAMINHO, COLECOES, lerTudo } = await import('../scripts/_copia.mjs')
const { iguais } = await import('../src/lib/sincronizar.js')
setLogLevel('silent')

const pasta = process.env.COPIAS_PASTA
const auto = join(pasta, 'automaticas')
const l = await ligar()
assert.equal(l.projeto, 'demo-vagas')
const correr = (script, args, env = {}) => new Promise((r) => {
  const p = spawn(process.execPath, [join(raiz, 'scripts', script), ...args], { env: { ...process.env, ...env } })
  let texto = ''
  for (const s of [p.stdout, p.stderr]) s.setEncoding('utf8').on('data', (d) => { texto += d })
  p.on('close', (codigo) => r({ codigo, texto }))
})
const copiar = (...a) => correr('copia-seguranca.mjs', a)
const repor = (...a) => correr('repor-copia.mjs', a)
const copias = () => (existsSync(auto) ? readdirSync(auto).filter((f) => f.endsWith('.json')).sort() : [])
const semHora = (c) => Object.fromEntries(COLECOES.map((n) => [n, c[n]]))
const pausa = () => new Promise((r) => setTimeout(r, 1100)) // os nomes vão ao segundo
const servidor = async () => semHora(await lerTudo(l))
const gravar = (n, id, d) => l.setDoc(l.doc(l.db, ...CAMINHO[n], String(id)), d)
// Direto ao Firebase local, sem regras: a conta da Chancha não pode apagar decisões.
const apagar = async (caminho = '') => {
  const url = `http://${process.env.FIRESTORE_EMULATOR_HOST}/${caminho ? 'v1' : 'emulator/v1'}/projects/demo-vagas/databases/(default)/documents${caminho}`
  assert.ok((await fetch(url, { method: 'DELETE', headers: { Authorization: 'Bearer owner' } })).ok)
}

const casos = []
const caso = (nome, f) => casos.push([nome, f])
let original

caso('servidor vazio: dá erro e não grava nada', async () => {
  await apagar()
  const r = await copiar('--automatica')
  assert.equal(r.codigo, 1)
  assert.match(r.texto, /NÃO feita/)
  assert.deepEqual(copias(), [])
  assert.match(readFileSync(join(auto, 'registo.txt'), 'utf8'), /ERRO/)
})

caso('cópia automática: o ficheiro tem o mesmo que o servidor', async () => {
  await Promise.all(Array.from({ length: 230 }, (_, i) => i + 1).map((id) => gravar('vagas', id, { id, empresa: `Empresa ${id}`, notas: 'ação à vista', ativa: id % 2 === 0, prob: id / 7 })))
  for (let id = 1; id <= 20; id++) {
    await gravar('decisoes', id, { id, estado: id % 3 ? 'like' : 'pass', star: id === 1, ts: 1000 + id })
    await gravar('eventos', `${1000 + id}_${id}_like`, { id, tipo: 'like', ts: 1000 + id, por: 'chancha' })
  }
  for (let id = 1; id <= 8; id++) await gravar('candidaturas', id, { id, estado: 'enviada', historico: [{ etapa: 'enviada', ts: 5 }], ts: 2000, campos: { _: 1000, estado: 2000, _ts: 2000 } })
  await gravar('textos', 1, { id: 1, ficheiros: { 'carta.md': 'Olá,\n«teste»' }, ts: 3000 })
  await gravar('conquistas', 'primeira', { id: 'primeira', ts: 1 })
  await gravar('config', 'perfil', { nome: 'Pessoa de teste' })
  original = await servidor()
  const r = await copiar('--automatica')
  assert.equal(r.codigo, 0, r.texto)
  assert.equal(copias().length, 1)
  const c = JSON.parse(readFileSync(join(auto, copias()[0]), 'utf8'))
  assert.equal(c.projeto, 'demo-vagas')
  assert.ok(iguais(semHora(c), original))
})

// As três tentativas levam meio minuto a desistir: corre ao lado dos outros casos, com a sua pasta.
const semServidor = (async () => {
  const p = mkdtempSync(join(tmpdir(), 'copias-sem-servidor-'))
  mkdirSync(join(p, 'automaticas'))
  writeFileSync(join(p, 'automaticas/firestore-auto-2026-12-01-21-00-00.json'), 'a cópia boa')
  const r = await correr('copia-seguranca.mjs', ['--automatica'], { FIRESTORE_EMULATOR_HOST: '127.0.0.1:9', COPIAS_PASTA: p })
  const ficou = readdirSync(join(p, 'automaticas')).sort()
  const boa = readFileSync(join(p, 'automaticas/firestore-auto-2026-12-01-21-00-00.json'), 'utf8')
  rmSync(p, { recursive: true, force: true })
  return { ...r, ficou, boa }
})()

caso('um valor que o JSON não guarda: dá erro com o nome do campo', async () => {
  await gravar('textos', 2, { id: 2, quando: l.Timestamp.now() })
  await pausa()
  const r = await copiar('--automatica')
  assert.equal(r.codigo, 1)
  assert.match(r.texto, /textos\/2\/quando/)
  assert.equal(copias().length, 1)
  await apagar('/users/chancha/textos/2')
})

caso('base apagada: a cópia recusa, e a reposição mostra sem gravar', async () => {
  await apagar()
  const r = await copiar('--automatica')
  assert.equal(r.codigo, 1)
  assert.equal(copias().length, 1)
  const s = await repor('ultima')
  assert.equal(s.codigo, 0, s.texto)
  assert.match(s.texto, /decisoes: 0 iguais, 20 em falta/)
  assert.match(s.texto, /Nada foi gravado/)
  assert.ok(Object.values(await servidor()).every((x) => !Object.keys(x).length))
})

caso('repor com --gravar: o servidor volta a ter tudo, igual', async () => {
  const r = await repor('ultima', '--gravar')
  assert.equal(r.codigo, 0, r.texto)
  assert.match(r.texto, /281 registos repostos e confirmados/)
  assert.ok(iguais(await servidor(), original))
  assert.match((await repor('ultima', '--gravar')).texto, /Nada a repor/)
})

caso('repor não toca no que mudou nem no que é novo, a não ser com --trocar', async () => {
  await gravar('decisoes', 1, { id: 1, estado: 'pass', star: false, ts: 9000 })
  await gravar('candidaturas', 1, { id: 1, estado: 'recusada', nota: 'nova', historico: [], ts: 9000, campos: { _: 1000, estado: 9000, nota: 9000, _ts: 9000 } })
  await gravar('decisoes', 99, { id: 99, estado: 'like', star: false, ts: 9000 })
  await apagar('/users/chancha/decisoes/5')
  await apagar('/vagas/7')

  assert.equal((await repor('ultima', '--so', 'decisoes', '--gravar')).codigo, 0)
  let s = await servidor()
  assert.ok(iguais(s.decisoes[5], original.decisoes[5]))
  assert.equal(s.vagas[7], undefined, '--so decisoes não mexe nas vagas')
  assert.equal(s.decisoes[1].estado, 'pass')
  assert.equal(s.decisoes[99].estado, 'like')

  const r = await repor('ultima', '--trocar', '--gravar')
  assert.equal(r.codigo, 0, r.texto)
  s = await servidor()
  assert.ok(iguais(s.vagas, original.vagas))
  assert.deepEqual([s.decisoes[1].estado, s.decisoes[1].star], ['like', true])
  assert.ok(s.decisoes[1].ts > 9000)
  assert.deepEqual([s.candidaturas[1].estado, s.candidaturas[1].nota], ['enviada', undefined])
  assert.equal(s.decisoes[99].estado, 'like')
  // O retrato de antes serve para voltar atrás.
  const retrato = readdirSync(pasta).filter((f) => f.startsWith('antes-de-repor-')).sort().at(-1)
  assert.equal((await repor(join(pasta, retrato), '--so', 'decisoes', '--trocar', '--gravar')).codigo, 0)
  assert.equal((await servidor()).decisoes[1].estado, 'pass')
})

caso('perdeu-se mais de metade: só grava com --aceitar-perdas', async () => {
  await Promise.all(Array.from({ length: 13 }, (_, i) => apagar(`/users/chancha/decisoes/${i + 2}`)))
  await pausa()
  const r = await copiar('--automatica')
  assert.equal(r.codigo, 1)
  assert.match(r.texto, /decisoes: havia 20, faltam 13/)
  assert.equal((await copiar('--automatica', '--aceitar-perdas')).codigo, 0)
  await pausa()
  assert.equal((await copiar('--automatica')).codigo, 0, 'a seguir volta ao normal')
})

caso('limpeza: ficam 14 automáticas e as feitas à mão não se tocam', async () => {
  const aMao = await copiar()
  assert.equal(aMao.codigo, 0, aMao.texto)
  const mao = readdirSync(pasta).filter((f) => f !== 'automaticas').sort()
  for (let d = 10; d < 28; d++) writeFileSync(join(auto, `firestore-auto-2020-01-${d}-21-00-00.json`), readFileSync(join(auto, copias().at(-1))))
  await pausa()
  const r = await copiar('--automatica')
  assert.equal(r.codigo, 0, r.texto)
  assert.equal(copias().length, 14)
  assert.ok(!copias().includes('firestore-auto-2020-01-10-21-00-00.json'))
  assert.deepEqual(readdirSync(pasta).filter((f) => f !== 'automaticas').sort(), mao)
})

caso('ficheiros e opções errados: param antes de gravar', async () => {
  const antes = await servidor()
  const partido = join(pasta, 'partido.json')
  writeFileSync(partido, '{"feitaEm":"2026-12-27T1')
  assert.match((await repor(partido, '--gravar')).texto, /estragado ou incompleto/)
  assert.match((await repor('nao-existe.json', '--gravar')).texto, /Não encontro/)
  for (const a of [['ultima', '--gravra'], ['ultima', '--so', 'decisões', '--gravar'], ['ultima', '--so', '--gravar']]) assert.equal((await repor(...a)).codigo, 1)
  assert.ok(iguais(await servidor(), antes))
})

caso('servidor inacessível: dá erro e as cópias ficam como estavam', async () => {
  const r = await semServidor
  assert.equal(r.codigo, 1)
  assert.match(r.texto, /Sem ligação/)
  assert.deepEqual([r.ficou, r.boa], [['firestore-auto-2026-12-01-21-00-00.json', 'registo.txt'], 'a cópia boa'])
})

let falhou = 0
for (const [nome, f] of casos) {
  try { await f(); console.log(`ok     ${nome}`) } catch (e) { falhou++; console.log(`FALHA  ${nome}\n       ${e.message}`) }
}
rmSync(pasta, { recursive: true, force: true })
console.log(`${casos.length - falhou} de ${casos.length} casos certos`)
process.exit(falhou ? 1 : 0)
