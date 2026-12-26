import { describe, it, expect } from 'vitest'
import vagas from '../src/data/vagas.json'
import { aprender, afinidade, ordenarPorGosto, explicar } from '../src/lib/preferencias'
import { nivelPrioridade, nivelLocal } from '../src/lib/prioridades'

const dec = (ids, estado) => Object.fromEntries(ids.map((id) => [id, { id, estado, star: false }]))
const ativas = vagas.filter((v) => v.ativa === 1)

describe('preferências aprendidas', () => {
  it('sem swipes ordena por prioridade (Cascais/Lisboa, PE e finanças) e depois pelo rank original', () => {
    const o = ordenarPorGosto(ativas, {}).map((x) => x.v.id)
    expect(o).toEqual([...ativas].sort((a, b) => nivelPrioridade(a) - nivelPrioridade(b) || a.rank - b.rank).map((v) => v.id))
  })

  it('as vagas de Lisboa e Cascais vêm antes das do estrangeiro', () => {
    const o = ordenarPorGosto(ativas, {}).map((x) => x.v)
    const ultimaLisboa = Math.max(...o.map((v, i) => (nivelLocal(v) <= 1 ? i : -1)))
    const primeiraFora = o.findIndex((v) => nivelLocal(v) === 3)
    expect(ultimaLisboa).toBeLessThan(primeiraFora)
  })

  it('poucos swipes quase não mexem na afinidade (suavização)', () => {
    const pe = ativas.filter((v) => v.area === 'Private Equity')
    const m = aprender(ativas, dec([pe[0].id], 'like'))
    expect(Math.abs(afinidade(m, pe[1]).valor)).toBeLessThan(0.15)
  })

  it('gostar de França/PE sobe vagas semelhantes e passar Portugal/banca desce-as', () => {
    const frPE = ativas.filter((v) => v.pais === 'França' && /private equity/i.test(v.area))
    const gosta = frPE.slice(0, Math.min(8, frPE.length - 1)) // fica sempre pelo menos uma por decidir
    const ptBanca = ativas.filter((v) => v.pais === 'Portugal' && v.tipoEmpresa === 'Banca comercial')
    const passa = ptBanca.slice(0, Math.min(8, ptBanca.length - 1))
    expect(gosta.length).toBeGreaterThan(3)
    expect(passa.length).toBeGreaterThan(2)
    const d = { ...dec(gosta.map((v) => v.id), 'like'), ...dec(passa.map((v) => v.id), 'pass') }
    const m = aprender(ativas, d)
    const porDecidir = ativas.filter((v) => !d[v.id])
    const fr = porDecidir.find((v) => v.pais === 'França' && /private equity/i.test(v.area))
    const pt = porDecidir.find((v) => v.pais === 'Portugal' && v.tipoEmpresa === 'Banca comercial')
    const a = afinidade(m, fr), b = afinidade(m, pt)
    expect(a.valor).toBeGreaterThan(0.2)
    expect(b.valor).toBeLessThan(-0.2)
    // A posição exata depende das vagas ativas no momento; o que tem de valer é o sentido do efeito no score.
    const ordem = ordenarPorGosto(porDecidir, d, m)
    const neutra = ordenarPorGosto(porDecidir, {})
    const score = (lista, id) => lista.find((o) => o.v.id === id).score
    expect(score(ordem, fr.id)).toBeGreaterThan(score(neutra, fr.id))
    expect(score(ordem, pt.id)).toBeLessThan(score(neutra, pt.id))
    expect(explicar(m, a)).toMatch(/^Mais acima na fila: gostaste de/)
    expect(explicar(m, b)).toMatch(/^Mais abaixo na fila: gostaste de/)
  })

  it('"sem decisão" não conta como sinal', () => {
    const d = dec(ativas.slice(0, 10).map((v) => v.id), 'none')
    expect(aprender(ativas, d).n).toBe(0)
  })
})
