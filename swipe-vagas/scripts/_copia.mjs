// Regras das cópias de segurança, partilhadas por copia-seguranca.mjs e repor-copia.mjs.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { apagao, horaSeguinte, iguais, substituir } from '../src/lib/sincronizar.js'
import { raiz } from './_ligar.mjs'

// O Firestore não deixa listar coleções com a conta da Chancha: uma coleção nova no site tem de se acrescentar aqui.
// Ficam de fora `falhas` (erros do site) e `config/dossie`, que só o admin lê (ver firestore.rules).
const DELA = ['decisoes', 'candidaturas', 'textos', 'eventos', 'conquistas']
export const CAMINHO = { vagas: ['vagas'], ...Object.fromEntries([...DELA, 'config'].map((n) => [n, ['users', 'chancha', n]])) }
export const COLECOES = Object.keys(CAMINHO)

/** Os dados do Firebase local nunca se misturam com as cópias verdadeiras. */
export const pastaDasCopias = (emulador) => (emulador ? resolve(process.env.COPIAS_PASTA || join(raiz, 'tmp/copias-emulador')) : join(raiz, 'copias'))
export const AUTOMATICAS = 'automaticas'

const NOME = /^firestore-(?:auto-)?(\d{4}-\d\d-\d\d-\d\d-\d\d(?:-\d\d)?)\.json$/
const NOME_AUTOMATICA = /^firestore-auto-\d{4}-\d\d-\d\d-\d\d-\d\d-\d\d\.json$/
/** Hora UTC, para a ordem dos nomes ser sempre a ordem das cópias, mesmo quando muda a hora. */
export const carimbo = (iso = new Date().toISOString()) => iso.slice(0, 19).replace(/[:T]/g, '-')

const obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x)

// ---- ler e conferir ----

/**
 * Lê tudo do servidor. As funções «FromServer» são obrigatórias: sem rede, `getDocs` não falha, devolve uma lista vazia, e a
 * cópia ficava em branco com ar de ter corrido bem.
 */
export async function lerTudo({ db, projeto, collection, doc, getDocFromServer, getDocsFromServer }) {
  const c = { feitaEm: new Date().toISOString(), projeto }
  for (const n of COLECOES) {
    if (n === 'config') {
      const perfil = await getDocFromServer(doc(db, ...CAMINHO.config, 'perfil'))
      c.config = perfil.exists() ? { perfil: perfil.data() } : {}
    } else c[n] = Object.fromEntries((await getDocsFromServer(collection(db, ...CAMINHO[n]))).docs.map((d) => [d.id, d.data()]))
  }
  return c
}

/** Caminho do primeiro valor que o JSON não guarda tal como é (datas do Firestore, referências, NaN), ou null. */
export function foraDoJson(x, onde = '') {
  if (x === null || typeof x === 'string' || typeof x === 'boolean' || Number.isFinite(x)) return null
  if (typeof x !== 'object' || !(Array.isArray(x) || Object.getPrototypeOf(x) === Object.prototype)) return onde || '(raiz)'
  for (const [k, v] of Object.entries(x)) {
    const mau = foraDoJson(v, onde ? `${onde}/${k}` : k)
    if (mau) return mau
  }
  return null
}

/** Lança um erro se isto não tiver a forma de uma cópia. */
export function conferirForma(c) {
  if (!obj(c) || Number.isNaN(Date.parse(c.feitaEm))) throw new Error('Não é uma cópia de segurança: falta a data.')
  for (const n of COLECOES) {
    if (!obj(c[n])) throw new Error(`Cópia incompleta: falta «${n}».`)
    const mau = Object.entries(c[n]).find(([, r]) => !obj(r))
    if (mau) throw new Error(`Cópia estragada em ${n}/${mau[0]}.`)
  }
  return c
}

/**
 * O que impede uma cópia de contar como boa. `antes` é a última boa: se de lá para cá uma coleção desapareceu, ou perdeu mais de
 * metade de uma vez (a mesma regra do site), guardar isto fazia a limpeza trocar, dia a dia, as cópias boas por cópias do estrago.
 */
export function problemas(c, antes = null) {
  if (!Object.keys(c.vagas).length) return ['não veio nenhuma vaga']
  if (DELA.every((n) => !Object.keys(c[n]).length)) return ['não veio nenhum dado da Chancha']
  if (!antes) return []
  return COLECOES.flatMap((n) => {
    const tinha = Object.keys(antes[n])
    const faltam = tinha.filter((id) => !(id in c[n])).length
    const agora = Object.keys(c[n]).length
    return (tinha.length && !agora) || apagao(faltam, antes[n]) ? [`${n}: havia ${tinha.length}, faltam ${faltam}`] : []
  })
}

export const contar = (c) => COLECOES.map((n) => `${n}: ${Object.keys(c[n]).length}`).join(' | ')

// ---- ficheiros ----

export const lerCopia = (ficheiro) => {
  let c
  try { c = JSON.parse(readFileSync(ficheiro, 'utf8')) } catch (e) {
    throw new Error(e.code === 'ENOENT' ? `Não encontro ${ficheiro}.` : `Não consigo ler ${ficheiro}: ficheiro estragado ou incompleto.`)
  }
  return conferirForma(c)
}

/** Cópias da pasta, da mais recente para a mais antiga: as feitas à mão e as automáticas. */
export function listarCopias(pasta) {
  const em = (p) => (existsSync(p) ? readdirSync(p, { withFileTypes: true }).filter((f) => f.isFile() && NOME.test(f.name)).map((f) => ({ quando: NOME.exec(f.name)[1], ficheiro: join(p, f.name) })) : [])
  return [...em(pasta), ...em(join(pasta, AUTOMATICAS))].sort((a, b) => (a.quando < b.quando ? 1 : a.quando > b.quando ? -1 : 0))
}

/** A cópia mais recente que se consegue ler, ou null. */
export function ultimaBoa(pasta) {
  for (const { ficheiro } of listarCopias(pasta)) {
    try { return { ficheiro, copia: lerCopia(ficheiro) } } catch { /* estragada: serve a anterior */ }
  }
  return null
}

/**
 * Grava ao lado, volta a ler e só depois dá o nome final. Um disco cheio ou um computador que se desliga a meio não deixam uma
 * cópia partida, e um nome que já exista nunca é substituído.
 */
export function guardarCopia(pasta, nome, c) {
  const mau = foraDoJson(c)
  if (mau) throw new Error(`«${mau}» tem um tipo de valor que esta cópia não sabe guardar.`)
  conferirForma(c)
  mkdirSync(pasta, { recursive: true })
  const final = join(pasta, nome)
  const parcial = `${final}.parcial`
  if (existsSync(final)) throw new Error(`Já existe ${nome}: não o substituo.`)
  try {
    writeFileSync(parcial, JSON.stringify(c), 'utf8')
    if (!iguais(lerCopia(parcial), c)) throw new Error('O que ficou no disco não é igual ao que veio do servidor.')
    renameSync(parcial, final)
  } catch (e) {
    rmSync(parcial, { force: true })
    throw e
  }
  return final
}

/**
 * Apaga as cópias automáticas mais antigas e fica com as `ficar` mais recentes. Só olha para copias/automaticas/ e só para nomes
 * que este automatismo dá: as cópias feitas à mão, em copias/, não estão ao alcance.
 */
export function limparAutomaticas(pasta, ficar = 14) {
  if (!Number.isInteger(ficar) || ficar < 1) throw new Error('Tem de ficar pelo menos uma cópia.')
  const p = join(pasta, AUTOMATICAS)
  const velhas = readdirSync(p, { withFileTypes: true }).filter((f) => f.isFile() && NOME_AUTOMATICA.test(f.name)).map((f) => f.name).sort().reverse().slice(ficar)
  velhas.forEach((n) => rmSync(join(p, n)))
  return velhas
}

// ---- repor ----

/**
 * Uma cópia do Firebase local nunca vai para os dados verdadeiros. Ao contrário pode ser: é assim que se ensaia uma reposição.
 * As cópias anteriores a 27-12-2026 não dizem de que projeto são; foram todas tiradas ao verdadeiro.
 */
export function conferirDestino(copia, { projeto, emulador }) {
  if (!emulador && copia.projeto && copia.projeto !== projeto) throw new Error(`Esta cópia é do projeto ${copia.projeto} e ias gravar em ${projeto}.`)
}

// A hora de um registo não é conteúdo, exceto nos eventos, onde faz parte da identidade.
const conteudo = (n, r) => { if (n === 'eventos') return r; const { ts: _t, campos: _c, ...resto } = r; return resto }
const mesmo = (n, a, b) => iguais(conteudo(n, a), conteudo(n, b))

/** Compara a cópia com o que está no servidor, coleção a coleção. Só diz o que há; não decide nem grava. */
export function comparar(copia, atual, colecoes = COLECOES) {
  return Object.fromEntries(colecoes.map((n) => {
    const r = { faltam: [], diferentes: [], iguais: 0, soNoServidor: Object.keys(atual[n]).filter((id) => !(id in copia[n])) }
    for (const [id, daCopia] of Object.entries(copia[n])) {
      const la = atual[n][id]
      if (!la) r.faltam.push(id)
      else if (mesmo(n, daCopia, la)) r.iguais++
      else {
        const [a, b] = [conteudo(n, daCopia), conteudo(n, la)]
        r.diferentes.push({ id, campos: [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !iguais(a[k], b[k])) })
      }
    }
    return [n, r]
  }))
}

/**
 * O registo a gravar, ou null se for para não mexer. O que falta volta tal e qual. O que está diferente só muda com
 * `trocar`, e leva uma hora nova: com a antiga, os dispositivos achavam a versão deles mais recente e desfaziam a reposição.
 */
export function aGravar(n, daCopia, atual, { trocar = false, agora = Date.now() } = {}) {
  if (!atual) return daCopia
  if (!trocar || mesmo(n, daCopia, atual)) return null
  if (n === 'eventos' || daCopia.ts === undefined) return daCopia
  const ts = horaSeguinte(atual, agora)
  return n === 'candidaturas' ? substituir(daCopia, ts) : { ...daCopia, ts }
}
