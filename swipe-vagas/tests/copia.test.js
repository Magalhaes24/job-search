import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { aGravar, comparar, conferirDestino, conferirForma, foraDoJson, guardarCopia, lerCopia, limparAutomaticas, listarCopias, problemas, ultimaBoa } from '../scripts/_copia.mjs'
import { fundir, juntar, porEnviar } from '../src/lib/sincronizar'

const AGORA = 1_800_000_000_000
const varios = (n, f = (id) => ({ id, estado: 'like', star: false, ts: 100 + id })) => Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, f(i + 1)]))
const copia = (x = {}) => ({ feitaEm: '2026-12-27T12:00:00.000Z', projeto: 'demo-vagas', vagas: varios(30), decisoes: varios(20), candidaturas: varios(8), textos: varios(3), eventos: varios(20), conquistas: varios(3), config: { perfil: { nome: 'Teste' } }, ...x })

let pasta
beforeEach(() => { pasta = mkdtempSync(join(tmpdir(), 'copias-')) })
afterEach(() => rmSync(pasta, { recursive: true, force: true }))

describe('o que conta como uma cópia boa', () => {
  it('recusa uma cópia vazia, mesmo sem outra para comparar', () => {
    expect(problemas(copia({ vagas: {} }))).toHaveLength(1)
    expect(problemas(copia({ decisoes: {}, candidaturas: {}, textos: {}, eventos: {}, conquistas: {} }))).toHaveLength(1)
    expect(problemas(copia())).toEqual([])
  })
  it('recusa quando uma coleção desaparece ou perde mais de metade de uma vez', () => {
    expect(problemas(copia({ decisoes: varios(9) }), copia())[0]).toContain('decisoes: havia 20, faltam 11')
    expect(problemas(copia({ textos: {} }), copia())[0]).toContain('textos')
    expect(problemas(copia({ config: {} }), copia())[0]).toContain('config')
  })
  it('conta os registos que faltam, e não só o total', () => {
    const outros = Object.fromEntries(Object.entries(varios(20)).map(([id, r]) => [`x${id}`, r]))
    expect(problemas(copia({ decisoes: outros }), copia())).toHaveLength(1)
  })
  it('aceita o uso normal: registos novos e umas poucas remoções', () => {
    expect(problemas(copia({ decisoes: varios(40), candidaturas: varios(5) }), copia())).toEqual([])
  })
  it('recusa valores que o JSON estragava em silêncio', () => {
    class Data { constructor() { this.seconds = 1 } }
    expect(foraDoJson(copia())).toBeNull()
    expect(foraDoJson(copia({ textos: { 1: { a: [1, { quando: new Data() }] } } }))).toBe('textos/1/a/1/quando')
    expect(foraDoJson({ n: NaN })).toBe('n')
  })
  it('recusa ficheiros sem a forma de uma cópia', () => {
    const { eventos: _e, ...semEventos } = copia()
    expect(() => conferirForma(semEventos)).toThrow('eventos')
    expect(() => conferirForma([])).toThrow()
    expect(() => conferirForma(copia({ decisoes: { 1: 'x' } }))).toThrow('decisoes/1')
  })
})

describe('ficheiros', () => {
  it('nunca escreve por cima de uma cópia e não deixa restos quando falha', () => {
    const f = guardarCopia(pasta, 'firestore-2026-12-27-12-00-00.json', copia())
    expect(() => guardarCopia(pasta, 'firestore-2026-12-27-12-00-00.json', copia({ vagas: varios(1) }))).toThrow('Já existe')
    expect(Object.keys(lerCopia(f).vagas)).toHaveLength(30)
    expect(() => guardarCopia(pasta, 'firestore-2026-12-27-13-00-00.json', copia({ vagas: { 1: { x: undefined } } }))).toThrow()
    expect(readdirSync(pasta)).toEqual(['firestore-2026-12-27-12-00-00.json'])
  })
  it('a última boa salta as estragadas', () => {
    guardarCopia(pasta, 'firestore-2026-12-26-15-42.json', copia())
    guardarCopia(join(pasta, 'automaticas'), 'firestore-auto-2026-12-27-12-00-00.json', copia())
    writeFileSync(join(pasta, 'automaticas/firestore-auto-2026-12-28-12-00-00.json'), '{"feitaEm":"2026-12-28')
    expect(listarCopias(pasta)).toHaveLength(3)
    expect(ultimaBoa(pasta).ficheiro).toContain('auto-2026-12-27')
  })
  it('a limpeza só apaga cópias automáticas, da mais antiga para a mais recente', () => {
    const auto = join(pasta, 'automaticas')
    mkdirSync(auto)
    const dias = Array.from({ length: 16 }, (_, i) => `firestore-auto-2026-12-${String(i + 1).padStart(2, '0')}-21-00-00.json`)
    // Do mais recente para o mais antigo: a ordem vem do nome e não da data do ficheiro, que o OneDrive pode mudar.
    ;[...dias].reverse().forEach((n) => writeFileSync(join(auto, n), '{}'))
    const alheios = ['firestore-2026-01-01-10-00.json', 'nota.txt', 'firestore-auto-2026-01-01-21-00-00 (1).json', 'registo.txt']
    alheios.forEach((n) => writeFileSync(join(auto, n), '{}'))
    mkdirSync(join(auto, 'firestore-auto-2026-01-02-21-00-00.json'))
    writeFileSync(join(pasta, 'firestore-2026-01-01-10-00.json'), '{}')
    writeFileSync(join(pasta, 'firestore-auto-2026-01-01-21-00-00.json'), '{}')

    expect(limparAutomaticas(pasta, 14).sort()).toEqual(dias.slice(0, 2))
    for (const n of [...alheios, ...dias.slice(2), 'firestore-auto-2026-01-02-21-00-00.json']) expect(existsSync(join(auto, n)), n).toBe(true)
    expect(readdirSync(pasta).sort()).toEqual(['automaticas', 'firestore-2026-01-01-10-00.json', 'firestore-auto-2026-01-01-21-00-00.json'])
    expect(() => limparAutomaticas(pasta, 0)).toThrow()
  })
})

describe('repor', () => {
  it('uma cópia do Firebase local não pode ir para os dados verdadeiros', () => {
    const verdadeiro = { projeto: 'job-search-ce7e0', emulador: false }
    expect(() => conferirDestino(copia(), verdadeiro)).toThrow('demo-vagas')
    expect(() => conferirDestino({ ...copia(), projeto: undefined }, verdadeiro)).not.toThrow()
    expect(() => conferirDestino({ ...copia(), projeto: 'job-search-ce7e0' }, { projeto: 'demo-vagas', emulador: true })).not.toThrow()
  })
  it('separa o que falta, o que está diferente e o que só existe no servidor', () => {
    const atual = copia({ decisoes: { ...varios(19), 2: { id: 2, estado: 'pass', star: false, ts: 900 }, 3: { id: 3, estado: 'like', star: false, ts: 900 }, 77: { id: 77 } } })
    expect(comparar(copia(), atual, ['decisoes'])).toEqual({ decisoes: { faltam: ['20'], diferentes: [{ id: '2', campos: ['estado'] }], iguais: 18, soNoServidor: ['77'] } })
  })
  it('o que falta volta tal e qual, e o que existe só muda com --trocar', () => {
    const d = { id: 1, estado: 'like', star: true, ts: 100 }
    const nova = { id: 1, estado: 'pass', star: false, ts: 500 }
    expect(aGravar('decisoes', d, undefined)).toBe(d)
    expect(aGravar('decisoes', d, nova)).toBeNull()
    expect(aGravar('decisoes', d, { ...d, ts: 500 }, { trocar: true })).toBeNull()
    expect(aGravar('vagas', { id: 1, notas: 'a' }, { id: 1, notas: 'b', removida: true }, { trocar: true })).toEqual({ id: 1, notas: 'a' })
  })
  it('os dispositivos aceitam o que foi trocado, em vez de o desfazerem', () => {
    const d = { id: 1, estado: 'like', star: true, ts: 100 }
    const noTelemovel = { id: 1, estado: 'pass', star: false, ts: AGORA + 5000 } // com o relógio adiantado
    const reposta = aGravar('decisoes', d, noTelemovel, { trocar: true, agora: AGORA })
    expect(juntar({ 1: noTelemovel }, { 1: reposta })[1]).toMatchObject({ estado: 'like', star: true })
    expect(porEnviar({ 1: noTelemovel }, { 1: reposta })).toEqual([])

    const antiga = { id: 7, estado: 'enviada', nota: 'antiga', ts: 100 }
    const mexida = { id: 7, estado: 'recusada', nota: 'nova', extra: 1, ts: 300, campos: { _: 100, estado: 300, nota: 300, extra: 300, _ts: 300 } }
    const c = aGravar('candidaturas', antiga, mexida, { trocar: true, agora: AGORA })
    const visto = juntar({ 7: mexida }, { 7: c }, { fundir })[7]
    expect([visto.estado, visto.nota, visto.extra]).toEqual(['enviada', 'antiga', undefined])
  })
})
