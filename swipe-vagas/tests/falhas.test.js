import { describe, expect, it } from 'vitest'
import { resumirFalha } from '../src/lib/falhas'

describe('registo de falhas', () => {
  it('guarda a mensagem e o início da pilha, uma vez por falha', () => {
    const ja = new Set()
    const erro = new Error('x is not a function')
    expect(resumirFalha(erro, ja)).toMatchObject({ mensagem: 'x is not a function' })
    expect(resumirFalha(erro, ja)).toBeNull()
  })
  it('ignora o que não é do site: rede, extensões do browser e erros vazios', () => {
    const ja = new Set()
    const extensao = Object.assign(new Error('boom'), { stack: 'at chrome-extension://abc/x.js:1' })
    for (const e of [new TypeError('Failed to fetch'), new Error('ResizeObserver loop limit exceeded'), extensao, null, undefined, '']) expect(resumirFalha(e, ja)).toBeNull()
    expect(ja.size).toBe(0)
  })
  it('para ao fim de cinco por visita e corta mensagens enormes', () => {
    const ja = new Set()
    const r = Array.from({ length: 8 }, (_, i) => resumirFalha(new Error(`${i}${'a'.repeat(2000)}`), ja))
    expect(r.filter(Boolean)).toHaveLength(5)
    expect(r[0].mensagem.length).toBe(300)
    expect(r[0].pilha.length).toBeLessThanOrEqual(900)
  })
})
