// Repõe no Firestore o que está numa cópia de segurança. Sem --gravar só mostra o que ia mudar.
// Uso: node scripts/repor-copia.mjs                                   lista as cópias que há
//      node scripts/repor-copia.mjs ultima                            mostra o que falta no servidor (ou o caminho de uma cópia)
//      node scripts/repor-copia.mjs ultima --so decisoes,textos       só estas coleções
//      node scripts/repor-copia.mjs ultima --trocar                   conta também com os registos que estão diferentes
//      ... --gravar                                                   faz mesmo
// Nunca apaga: o que só existe no servidor fica como está.
import { existsSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { ligar, raiz } from './_ligar.mjs'
import { aGravar, CAMINHO, carimbo, COLECOES, comparar, conferirDestino, contar, guardarCopia, lerCopia, lerTudo, listarCopias, pastaDasCopias, ultimaBoa } from './_copia.mjs'

const sair = (texto, codigo = 1) => { (codigo ? console.error : console.log)(texto); process.exit(codigo) }
const prazo = (ms) => new Promise((_, falhar) => setTimeout(() => falhar(new Error('O servidor não respondeu a tempo.')), ms).unref())
const lista = (ids) => ids.slice(0, 12).join(', ') + (ids.length > 12 ? ` e mais ${ids.length - 12}` : '')

// ---- opções: uma que não se conheça para tudo, em vez de ser ignorada ----
const args = process.argv.slice(2)
let pedido = null
let so = COLECOES
const op = { trocar: false, gravar: false }
for (let i = 0; i < args.length; i++) {
  const a = args[i]
  if (a === '--gravar' || a === '--trocar') op[a.slice(2)] = true
  else if (a === '--so') {
    so = (args[++i] || '').split(',').filter(Boolean)
    const ma = so.find((n) => !COLECOES.includes(n))
    if (ma || !so.length) sair(`--so precisa de nomes desta lista: ${COLECOES.join(', ')}.`)
  } else if (a.startsWith('--')) sair(`Não conheço a opção ${a}.`)
  else if (pedido) sair('Indica só uma cópia. Se o caminho tiver espaços, põe-no entre aspas.')
  else pedido = a
}

const local = !!process.env.FIRESTORE_EMULATOR_HOST
const pasta = pastaDasCopias(local)

if (!pedido) {
  const copias = listarCopias(pasta)
  if (!copias.length) sair(`Não há cópias em ${pasta}.`)
  for (const { ficheiro } of copias) {
    let conteudo
    try { conteudo = contar(lerCopia(ficheiro)) } catch { conteudo = 'ESTRAGADA' }
    console.log(`${relative(raiz, ficheiro)}  ${conteudo}`)
  }
  sair('\nPara ver o que uma delas ia mudar: node scripts/repor-copia.mjs <caminho>', 0)
}

try {
  const ficheiro = pedido === 'ultima' ? ultimaBoa(pasta)?.ficheiro : [resolve(pedido), join(raiz, pedido)].find((f) => existsSync(f)) || resolve(pedido)
  if (!ficheiro) throw new Error(`Não há nenhuma cópia que se consiga ler em ${pasta}.`)
  const copia = lerCopia(ficheiro)
  const l = await Promise.race([ligar(), prazo(60_000)])
  conferirDestino(copia, l)
  const atual = await Promise.race([lerTudo(l), prazo(90_000)])

  console.log(`Cópia:   ${relative(raiz, ficheiro)} (${new Date(copia.feitaEm).toLocaleString('pt-PT')})`)
  console.log(`Destino: ${l.projeto}${l.emulador ? ' (Firebase local)' : ' (DADOS VERDADEIROS)'}\n`)
  const mapa = comparar(copia, atual, so)
  for (const [n, r] of Object.entries(mapa)) {
    console.log(`${n}: ${r.iguais} iguais, ${r.faltam.length} em falta, ${r.diferentes.length} diferentes, ${r.soNoServidor.length} só no servidor`)
    if (r.faltam.length) console.log(`   a criar: ${lista(r.faltam)}`)
    if (r.diferentes.length) {
      console.log(`   ${op.trocar ? 'a trocar pela versão da cópia' : 'diferentes, ficam como estão (--trocar para repor)'}:`)
      r.diferentes.slice(0, 12).forEach((d) => console.log(`     ${d.id}: ${d.campos.join(', ')}`))
      if (r.diferentes.length > 12) console.log(`     e mais ${r.diferentes.length - 12}`)
    }
  }
  const mudancas = Object.entries(mapa).flatMap(([n, r]) => [...r.faltam, ...(op.trocar ? r.diferentes.map((d) => d.id) : [])].map((id) => [n, id]))
  if (!mudancas.length) sair('\nNada a repor.', 0)
  if (!op.gravar) sair(`\n${mudancas.length} registos iam mudar. Nada foi gravado: para gravar, repete o comando com --gravar.`, 0)

  // Fica o retrato de antes, para se poder voltar atrás nos registos trocados. O nome não conta como cópia automática nem como «ultima».
  const retrato = guardarCopia(pasta, `antes-de-repor-${carimbo()}.json`, atual)
  console.log(`\nComo estava antes: ${relative(raiz, retrato)}`)

  // Em transação: volta a ler cada registo no momento de gravar. Uma decisão tomada entretanto não é apagada, e sem rede dá erro
  // em vez de ficar em fila.
  let gravados = 0
  for (let i = 0; i < mudancas.length; i += 200) {
    const parte = mudancas.slice(i, i + 200)
    gravados += await Promise.race([l.runTransaction(l.db, async (t) => {
      const refs = parte.map(([n, id]) => l.doc(l.db, ...CAMINHO[n], id))
      const la = await Promise.all(refs.map((r) => t.get(r)))
      let conta = 0
      parte.forEach(([n, id], k) => {
        const novo = aGravar(n, copia[n][id], la[k].exists() ? la[k].data() : undefined, { trocar: op.trocar })
        if (novo) { t.set(refs[k], novo); conta++ }
      })
      return conta
    }), prazo(90_000)]).catch((e) => { throw new Error(`Parou a meio, com ${gravados} registos gravados (${e.code || e.message}). Podes repetir o mesmo comando: o que já está certo não volta a ser gravado.`) })
  }

  const fim = comparar(copia, await Promise.race([lerTudo(l), prazo(90_000)]), so)
  const falta = Object.values(fim).reduce((s, r) => s + r.faltam.length + (op.trocar ? r.diferentes.length : 0), 0)
  if (falta) throw new Error(`Gravei ${gravados} registos, mas ${falta} ainda não estão como na cópia. Repete o comando sem --gravar para ver quais.`)
  sair(`${gravados} registos repostos e confirmados no servidor.`, 0)
} catch (e) {
  sair(`Reposição NÃO feita ou incompleta. ${e.message}`)
}
