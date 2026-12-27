// Guarda uma cópia do Firestore (vagas, decisões, candidaturas, textos, eventos, conquistas, perfil) em copias/. Só lê do servidor.
// Uso: node scripts/copia-seguranca.mjs                   cópia à mão, em copias/. Nunca é apagada.
//      node scripts/copia-seguranca.mjs --automatica      a do Agendador, em copias/automaticas/. Ficam as 14 mais recentes.
//      ... --aceitar-perdas                               grava mesmo que faltem muitos registos em relação à cópia anterior
// Se falhar, sai com erro, não grava nada e não apaga nada. A automática deixa também uma linha em registo.txt e um aviso no Windows.
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { ligar, raiz } from './_ligar.mjs'
import { AUTOMATICAS, carimbo, contar, guardarCopia, lerTudo, limparAutomaticas, pastaDasCopias, problemas, ultimaBoa } from './_copia.mjs'

const opcoes = process.argv.slice(2)
const estranha = opcoes.find((o) => !['--automatica', '--aceitar-perdas'].includes(o))
if (estranha) { console.error(`Não conheço a opção ${estranha}.`); process.exit(1) }
const automatica = opcoes.includes('--automatica')
const local = !!process.env.FIRESTORE_EMULATOR_HOST
const pasta = pastaDasCopias(local)

const TENTATIVAS = !automatica ? 1 : local ? 2 : 3
const ESPERA = local ? 0 : 60_000 // ao acordar, o computador pode demorar a ter rede
const SEM_REDE = new Set(['auth/network-request-failed', 'unavailable', 'deadline-exceeded'])
const prazo = (ms) => new Promise((_, falhar) => setTimeout(() => falhar(Object.assign(new Error('O servidor não respondeu a tempo.'), { code: 'deadline-exceeded' })), ms).unref())

let ligacao
async function ler() {
  for (let vez = 1; ; vez++) {
    try {
      return await Promise.race([(async () => { ligacao ??= await ligar(); return lerTudo(ligacao) })(), prazo(90_000)])
    } catch (e) {
      if (!SEM_REDE.has(e.code) || vez >= TENTATIVAS) throw SEM_REDE.has(e.code) ? new Error(`Sem ligação ao Firestore (${e.code}).`) : e
      await new Promise((r) => setTimeout(r, ESPERA))
    }
  }
}

async function copiar() {
  const c = await ler()
  const antes = ultimaBoa(pasta)
  const maus = problemas(c, opcoes.includes('--aceitar-perdas') ? null : antes?.copia)
  if (maus.length) throw new Error(`O servidor tem muito menos do que na última cópia boa (${antes ? relative(pasta, antes.ficheiro) : 'nenhuma'}): ${maus.join('; ')}. Se foi de propósito, corre outra vez com --aceitar-perdas. Se não foi, vê «Repor uma cópia» no README.`)
  const nome = carimbo(c.feitaEm)
  if (!automatica) {
    const f = guardarCopia(pasta, `firestore-${nome}.json`, c)
    copyFileSync(join(raiz, 'src/data/vagas.json'), join(pasta, `vagas-base-${nome}.json`))
    return `${relative(raiz, f)}  ${contar(c)}`
  }
  const f = guardarCopia(join(pasta, AUTOMATICAS), `firestore-auto-${nome}.json`, c)
  // Só depois de a cópia nova estar no disco e conferida é que saem as antigas.
  const apagadas = limparAutomaticas(pasta)
  return `${relative(raiz, f)}  ${contar(c)}${apagadas.length ? `  (cópias antigas apagadas: ${apagadas.length})` : ''}`
}

/** Uma linha por cada vez que a automática correu, para se ver sem abrir o Agendador. Ficam as últimas 200. */
function registar(linha) {
  const f = join(pasta, AUTOMATICAS, 'registo.txt')
  mkdirSync(join(pasta, AUTOMATICAS), { recursive: true })
  const antes = existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean) : []
  writeFileSync(f, [...antes, `${new Date().toLocaleString('pt-PT')}  ${linha}`].slice(-200).join('\n') + '\n', 'utf8')
}

/** Aviso do Windows. O texto vai por variável de ambiente, para nada nele ser lido como comando. */
function avisar(texto) {
  if (local || process.platform !== 'win32') return
  const comando = `$ErrorActionPreference='Stop'
[void][Windows.UI.Notifications.ToastNotificationManager,Windows.UI.Notifications,ContentType=WindowsRuntime]
$x=[Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent('ToastText02')
$t=$x.GetElementsByTagName('text')
[void]$t.Item(0).AppendChild($x.CreateTextNode('Cópia de segurança das vagas'))
[void]$t.Item(1).AppendChild($x.CreateTextNode($env:AVISO))
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe').Show([Windows.UI.Notifications.ToastNotification]::new($x))`
  spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(comando, 'utf16le').toString('base64')], { env: { ...process.env, AVISO: texto }, windowsHide: true, timeout: 20_000 })
}

try {
  const feito = await copiar()
  if (automatica) registar(`OK    ${feito}`)
  console.log(feito)
  process.exit(0)
} catch (e) {
  console.error(`Cópia NÃO feita. ${e.message}`)
  if (automatica) {
    try { registar(`ERRO  ${e.message}`) } catch { /* sem disco: fica o aviso */ }
    avisar(`Hoje não ficou feita. ${e.message}`)
  }
  process.exit(1)
}
