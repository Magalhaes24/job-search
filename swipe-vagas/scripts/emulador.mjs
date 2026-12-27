// Arranca o Firebase local de testes, que não chega aos dados verdadeiros.
//   node scripts/emulador.mjs auth,firestore                     fica aberto até Ctrl+C
//   node scripts/emulador.mjs firestore tests/algum-teste.mjs    corre o teste e fecha
//
// No Windows, o `java` do PATH costuma ser um atalho da Oracle que abre o Java verdadeiro noutro processo. O Firebase fechava
// o atalho, o outro ficava com a porta 8080 e a vez seguinte falhava com «port taken». Com a pasta do Java à frente, não há atalho.
import { spawn, spawnSync } from 'node:child_process'
import { delimiter, join } from 'node:path'

const [servicos, teste] = process.argv.slice(2)
const java = /java\.home = (.+)/.exec(spawnSync('java', ['-XshowSettings:properties', '-version'], { encoding: 'utf8' }).stderr || '')?.[1].trim()
if (!java) {
  console.error('Falta o Java, de que o Firebase local precisa.')
  process.exit(1)
}
process.env.PATH = join(java, 'bin') + delimiter + process.env.PATH

const comando = `firebase emulators:${teste ? 'exec' : 'start'} --only ${servicos} --project demo-vagas${teste ? ` "node ${teste}"` : ''}`
process.on('SIGINT', () => {}) // o Ctrl+C também chega ao Firebase, que precisa de tempo para fechar tudo
spawn(comando, { shell: true, stdio: 'inherit' }).on('exit', (codigo) => process.exit(codigo ?? 1))
