import { describe, expect, it } from 'vitest'
import { alterar, chaveEvento, eventosPorEnviar, fundir, horaSeguinte, juntar, juntarEventos, porEnviar, substituir } from '../src/lib/sincronizar'

const AGORA = 1_800_000_000_000

describe('relógios diferentes', () => {
  it('uma decisão nova ganha à anterior, mesmo que o outro dispositivo tenha o relógio adiantado', () => {
    const outro = { 1: { id: 1, estado: 'pass', star: false, ts: AGORA + 600_000 } }
    const nova = { id: 1, estado: 'like', star: false, ts: horaSeguinte(outro[1], AGORA) }
    expect(juntar(outro, { 1: nova })[1].estado).toBe('like')
    expect(porEnviar(outro, { 1: nova })).toEqual([])
  })
  it('com os relógios certos, usa a hora real', () => {
    expect(horaSeguinte({ ts: AGORA - 5 }, AGORA)).toBe(AGORA)
    expect(horaSeguinte(undefined, AGORA)).toBe(AGORA)
  })
})

describe('dois dispositivos a mexer na mesma candidatura', () => {
  const base = { id: 7, estado: 'enviada', dataEnvio: '2026-12-20', nota: 'antiga', ts: 100 }
  const noServidor = (doc, patch) => ({ ...doc, ...patch, campos: { ...doc.campos, ...patch.campos } }) // o que faz setDoc com merge

  it('a nota escrita sem rede não apaga a fase mudada entretanto, chegue por que ordem chegar', () => {
    const tel = alterar(base, { nota: 'ligar à Rita' }, 200)
    const pc = alterar(base, { estado: 'entrevista', maxEtapa: 'entrevista' }, 300)
    for (const doc of [noServidor(noServidor(base, tel.patch), pc.patch), noServidor(noServidor(base, pc.patch), tel.patch)]) {
      for (const local of [tel.dados, pc.dados]) {
        const r = juntar({ 7: local }, { 7: doc }, { fundir })[7]
        expect([r.estado, r.nota, r.dataEnvio]).toEqual(['entrevista', 'ligar à Rita', '2026-12-20'])
      }
    }
  })
  it('só envia o que mudou', () => {
    const { patch } = alterar(base, { nota: 'nova', estado: 'enviada' }, 200)
    expect(Object.keys(patch).sort()).toEqual(['campos', 'id', 'nota', 'ts'])
    const depois = alterar(alterar(base, { estado: 'teste' }, 150).dados, { nota: 'outra' }, 200).patch
    expect(depois.campos).toEqual({ nota: 200, _ts: 200 }) // não leva a hora antiga da fase: atrasava a do servidor
  })
  it('no mesmo campo, fica a alteração mais recente', () => {
    const a = alterar(base, { nota: 'primeira' }, 200).dados
    const b = alterar(base, { nota: 'segunda' }, 300).dados
    expect(juntar({ 7: a }, { 7: b }, { fundir })[7].nota).toBe('segunda')
    expect(juntar({ 7: b }, { 7: a }, { fundir })[7].nota).toBe('segunda')
  })
  it('os dois lados chegam ao mesmo resultado e param de enviar', () => {
    let a = { 7: alterar(base, { nota: 'A' }, 200).dados }
    let b = { 7: alterar(base, { estado: 'teste' }, 210).dados }
    let servidor = a
    let envios = 0
    for (let i = 0; i < 6; i++) {
      for (const lado of ['a', 'b']) {
        const local = juntar(lado === 'a' ? a : b, servidor, { fundir })
        if (lado === 'a') a = local; else b = local
        const falta = porEnviar(local, servidor)
        if (falta.length) { envios++; servidor = { 7: falta[0] } }
      }
    }
    expect(envios).toBeLessThanOrEqual(2)
    expect(a[7]).toEqual(b[7])
    expect([a[7].estado, a[7].nota]).toEqual(['teste', 'A'])
  })
  it('campos retirados ao desfazer não voltam', () => {
    const enviada = alterar(base, { seguimento: '2026-12-28' }, 200).dados
    const { seguimento: _s, dataEnvio: _d, ...sem } = enviada
    const reposta = substituir({ ...sem, estado: 'por-enviar' }, 300)
    const r = juntar({ 7: enviada }, { 7: reposta }, { fundir })[7]
    expect('seguimento' in r || 'dataEnvio' in r).toBe(false)
  })
  it('uma alteração feita por um script (sem horas por campo) também vale', () => {
    const local = alterar(base, { estado: 'em-analise' }, 200).dados
    const script = { ...local, estado: 'entrevista', ts: 400 }
    expect(juntar({ 7: local }, { 7: script }, { fundir })[7].estado).toBe('entrevista')
  })
  it('um registo antigo, sem horas por campo, não apaga o que não conhece', () => {
    const local = { id: 7, estado: 'teste', ts: 300 }
    const r = juntar({ 7: local }, { 7: { id: 7, estado: 'enviada', nota: 'importante', ts: 200 } }, { fundir })[7]
    expect([r.estado, r.nota]).toEqual(['teste', 'importante'])
  })
  it('sem nada novo, devolve o mesmo objeto', () => {
    const local = { 7: alterar(base, { nota: 'x' }, 200).dados }
    expect(juntar(local, { 7: structuredClone(local[7]) }, { fundir })).toBe(local)
  })
})

describe('dados apagados no servidor', () => {
  const registos = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, { id: i + 1, estado: 'like', ts: 10 }]))
  const confirmadas = Object.fromEntries(Object.keys(registos).map((k) => [k, 1]))
  const opcoes = { confirmadas, doServidor: true, repor: true }
  it('se desaparecer quase tudo, fica a cópia deste dispositivo e volta a seguir', () => {
    expect(juntar(registos, {}, opcoes)).toBe(registos)
    expect(porEnviar(registos, {})).toHaveLength(20)
    const eventos = Object.values(registos).map((r) => ({ ts: r.ts, id: r.id, tipo: 'like' }))
    const vistos = Object.fromEntries(eventos.map((e) => [chaveEvento(e), 1]))
    expect(juntarEventos(eventos, {}, { ...opcoes, confirmadas: vistos })).toBe(eventos)
  })
  it('se desaparecerem uns poucos, foram apagados de propósito noutro dispositivo', () => {
    const { 1: _a, 2: _b, ...resto } = registos
    expect(Object.keys(juntar(registos, resto, opcoes))).toHaveLength(18)
  })
})

describe('eventos que o servidor recusou', () => {
  const ev = (ts, id, tipo = 'like') => ({ ts, id, tipo })
  it('voltam a seguir na visita seguinte, uma vez, e os antigos com outro nome não se repetem', () => {
    const locais = [ev(1, 10), ev(2, 11), ev(3, 12)]
    const remoto = { '1_10_like': ev(1, 10), '2-11': ev(2, 11) }
    expect(eventosPorEnviar(locais, remoto)).toEqual([ev(3, 12)])
    expect(eventosPorEnviar(locais, remoto, { enviados: { 'eventos/3_12_like': 3 } })).toEqual([])
  })
})
