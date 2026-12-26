import { describe, expect, it } from 'vitest'
import { diasAte, diaChave, estaAberta, isoLocal, prazoLegivel, somarDias } from '../src/lib/format'
import { contem, simples, vagaContem } from '../src/lib/procura'
import { decisaoAnterior, juntar, porEnviar } from '../src/lib/sincronizar'
import { FAMILIAS, familiaDe, recomendar } from '../src/lib/model'
import { FILTROS_INICIAIS, aplicarFiltros, filtrosAtivos, filtrosValidos, paisesDe } from '../src/lib/filtros'
import { nivelArea, nivelLocal } from '../src/lib/prioridades'
import { calcStats } from '../src/lib/gamify'
import { proximosPassos } from '../src/lib/passos'

const pt = (d) => `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`
const daqui = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return pt(d) }

describe('prazos', () => {
  it('conta dias de calendário a qualquer hora do dia', () => {
    for (const h of [0, 9, 23]) {
      const agora = new Date(2026, 11, 26, h, 59)
      expect(diasAte('26-12-2026', agora)).toBe(0)
      expect(diasAte('27-12-2026', agora)).toBe(1)
      expect(diasAte('25-12-2026', agora)).toBe(-1)
    }
  })
  it('escreve hoje, amanhã e passado', () => {
    expect(prazoLegivel(daqui(0))).toBe('Termina hoje')
    expect(prazoLegivel(daqui(1))).toBe('Termina amanhã')
    expect(prazoLegivel(daqui(5))).toBe('Termina em 5 dias')
    expect(prazoLegivel(daqui(-1))).toMatch(/^Prazo terminou a/)
    expect(prazoLegivel('Não indicado')).toBe('Sem prazo indicado')
  })
  it('uma vaga só está aberta se estiver ativa e o prazo não tiver passado', () => {
    expect(estaAberta({ ativa: 1, deadline: 'Não indicado' })).toBe(true)
    expect(estaAberta({ ativa: 1, deadline: daqui(0) })).toBe(true)
    expect(estaAberta({ ativa: 1, deadline: daqui(-1) })).toBe(false)
    expect(estaAberta({ ativa: 0, deadline: daqui(9) })).toBe(false)
  })
  it('usa a data local e não a de Greenwich', () => {
    const meiaNoite = new Date(2026, 6, 10, 0, 15)
    expect(isoLocal(meiaNoite)).toBe('2026-07-10')
    expect(diaChave(meiaNoite.getTime())).toBe('2026-07-10')
    expect(somarDias('2026-12-28', 8)).toBe('2027-01-05')
  })
})

describe('pesquisa', () => {
  it('ignora acentos, maiúsculas e ordem das palavras', () => {
    expect(simples('Gestão')).toBe('gestao')
    expect(contem('Gestão de Ativos em Lisboa', 'lisboa gestao')).toBe(true)
    expect(contem('Gestão', 'porto')).toBe(false)
    expect(contem('qualquer', '  ')).toBe(true)
  })
  it('encontra pelo número e pelo país', () => {
    const v = { id: 270, empresa: 'X', role: 'Analista', cidade: 'Lisboa', pais: 'Portugal', area: 'Banca' }
    expect(vagaContem(v, '#270')).toBe(true)
    expect(vagaContem(v, 'portugal')).toBe(true)
  })
})

describe('sincronização', () => {
  const l = { 1: { id: 1, ts: 5, estado: 'like' } }
  it('devolve o mesmo objeto quando nada muda, mesmo com os campos noutra ordem', () => {
    expect(juntar(l, { 1: { estado: 'like', ts: 5, id: 1 } })).toBe(l)
  })
  it('fica com o mais recente, e em empate com o do servidor', () => {
    expect(juntar(l, { 1: { id: 1, ts: 4, estado: 'pass' } })).toBe(l)
    expect(juntar(l, { 1: { id: 1, ts: 6, estado: 'pass' } })[1].estado).toBe('pass')
    expect(juntar(l, { 1: { id: 1, ts: 5, estado: 'pass' } })[1].estado).toBe('pass')
  })
  it('tira o que foi apagado noutro sítio, mas nunca o que ainda não foi enviado', () => {
    expect(juntar(l, {}, { confirmadas: { 1: 1 }, doServidor: true })).toEqual({})
    expect(juntar(l, {}, { confirmadas: {}, doServidor: true })).toBe(l)
    expect(juntar(l, {}, { confirmadas: { 1: 1 }, doServidor: false })).toBe(l)
  })
  it('reenvia só o que falta ou é mais recente aqui', () => {
    const local = { 1: { id: 1, ts: 5 }, 2: { id: 2, ts: 9 }, 3: { id: 3, ts: 1 } }
    expect(porEnviar(local, { 1: { ts: 5 }, 2: { ts: 8 } }).map((d) => d.id)).toEqual([2, 3])
  })
  it('desfazer repõe a decisão que havia, com a estrela', () => {
    expect(decisaoAnterior(7, { estado: 'like', star: true }, 1)).toEqual({ id: 7, estado: 'like', star: true, ts: 1 })
    expect(decisaoAnterior(7, null, 1).estado).toBe('none')
  })
})

describe('áreas, filtros e ordem', () => {
  it('reconhece finanças com e sem acento', () => {
    expect(nivelArea({ area: 'Finanças', role: '' })).toBe(1)
    expect(nivelArea({ area: 'Financas', role: '' })).toBe(1)
    expect(nivelLocal({ cidade: 'Belém', pais: 'Portugal' })).toBe(0)
  })
  it('põe cada área numa família que existe', () => {
    const casos = { 'Private equity': 'Private equity e VC', 'M&A': 'Banca de investimento e M&A', 'Gestão de ativos': 'Mercados e gestão de ativos', Auditoria: 'Consultoria e auditoria', Finanças: 'Finanças e contabilidade', Risco: 'Banca, risco e compliance' }
    for (const [area, fam] of Object.entries(casos)) expect(familiaDe(area)).toBe(fam)
    expect(FAMILIAS.map(([n]) => n)).toContain(familiaDe(''))
  })
  it('repõe filtros guardados que já não existem', () => {
    const f = filtrosValidos({ familia: 'Banca e risco', ordem: 'antiga' })
    expect(f.familia).toBe('todas')
    expect(f.ordem).toBe('rank')
    expect(filtrosAtivos(FILTROS_INICIAIS)).toBe(0)
  })
  it('esconde vagas com o prazo passado e aguenta vagas sem país', () => {
    const base = { ativa: 1, empresa: 'A', role: 'B', cidade: 'Lisboa', area: 'Banca', rank: 1, prob: 0.1, fit: 3 }
    const vs = [{ ...base, id: 1, pais: 'Portugal', deadline: daqui(-2) }, { ...base, id: 2, deadline: daqui(3) }]
    expect(aplicarFiltros(vs, { ...FILTROS_INICIAIS }).map((v) => v.id)).toEqual([2])
    expect(paisesDe(vs)).toEqual(['Portugal'])
  })
  it('recomenda primeiro as abertas e, entre elas, as prioridades', () => {
    const b = { ativa: 1, prob: 0.2, fit: 4, deadline: '' }
    const r = recomendar([{ ...b, id: 1 }, { ...b, id: 2, star: true, prob: 0.01 }, { ...b, id: 3, ativa: 0, star: true }])
    expect(r.map((x) => x.v.id)).toEqual([2, 1, 3])
  })
})

describe('pontos e próximos passos', () => {
  it('cada vaga conta uma vez por dia e só se ficou decidida', () => {
    const ts = Date.now()
    const st = { decisoes: { 1: { id: 1, estado: 'like' }, 2: { id: 2, estado: 'none' } }, candidaturas: {}, conquistas: {}, textos: {}, eventos: [{ tipo: 'like', id: 1, ts }, { tipo: 'mudou', id: 1, ts: ts + 1 }, { tipo: 'like', id: 2, ts: ts + 2 }] }
    expect(calcStats(st, {}).decisoesHoje).toBe(1)
  })
  it('mostra cada vaga uma só vez, com o mais urgente', () => {
    const hoje = isoLocal(new Date())
    const c = { id: 1, estado: 'entrevista', dataEnvio: '2026-01-01', dataEntrevista: hoje, seguimento: '2026-01-09' }
    const r = proximosPassos([{ v: { id: 1, ativa: 1 }, c, estado: 'entrevista' }], hoje)
    expect(r).toHaveLength(1)
    expect(r[0].texto).toBe('Entrevista hoje')
  })
})

describe('vagas escritas à mão', () => {
  it('aceita prazos e ligações escritos de várias maneiras', async () => {
    const { normalizarPrazo } = await import('../src/lib/format')
    const { completarVaga } = await import('../src/lib/vaga')
    expect(normalizarPrazo('31/1/2027')).toBe('31-01-2027')
    expect(normalizarPrazo('2027-01-31')).toBe('31-01-2027')
    expect(normalizarPrazo('Rolling')).toBe('Rolling')
    const v = completarVaga({ id: 9, empresa: 'A', role: 'B', deadline: '5.2.2027', link: 'www.empresa.pt/vaga' })
    expect([v.deadline, v.link, v.pais]).toEqual(['05-02-2027', 'https://www.empresa.pt/vaga', ''])
    expect(completarVaga({ id: 9, empresa: 'A', role: 'B', link: 'https://x.pt/a' }).link).toBe('https://x.pt/a')
    expect(completarVaga({ id: 9, empresa: 'A', role: 'B' }).deadline).toBe('Não indicado')
  })
})

describe('dossiê', () => {
  it('a carta recusa escrever sem dossiê, e o código não traz dados de ninguém', async () => {
    const { escreverCarta } = await import('../src/lib/carta')
    const { DOSSIE_VAZIO, problemaDoDossie } = await import('../src/lib/dossie')
    expect(() => escreverCarta({ role: 'X', empresa: 'Y' })).toThrow(/dossiê/)
    expect(problemaDoDossie(DOSSIE_VAZIO)).toMatch(/nome/)
    expect(problemaDoDossie({ pessoal: { nomeProprio: 'A' }, linguas: {} })).toMatch(/lista/)
    expect(problemaDoDossie({ pessoal: { nomeProprio: 'A' } })).toBe(null)
    expect(JSON.stringify(DOSSIE_VAZIO)).not.toMatch(/@|\d{4}/)
  })
})

describe('desfazer depressa', () => {
  it('a gravação que ainda vinha a caminho não ressuscita o que se apagou, mas uma nova entra', async () => {
    const { eEco, juntar, porEnviar } = await import('../src/lib/sincronizar')
    const apagados = { 'candidaturas/45': 1000 }
    const chega = (r) => Object.fromEntries(Object.entries(r).filter(([id, d]) => !eEco(apagados, `candidaturas/${id}`, d)))
    const eco = chega({ 45: { id: 45, ts: 990 }, 46: { id: 46, ts: 990 } })
    expect(Object.keys(eco)).toEqual(['46'])
    const local = juntar({}, eco, { doServidor: true })
    expect(porEnviar(local, eco)).toEqual([])
    expect(Object.keys(chega({ 45: { id: 45, ts: 1200 } }))).toEqual(['45'])
  })
})

describe('ler um CSV', () => {
  it('acerta nos acentos em UTF-8 e no formato antigo do Excel', async () => {
    const { lerExcel } = await import('../src/lib/excel')
    const linhas = 'ID,Empresa,Role,País,Cidade,Deadline\n313,Crédito Ágil,Função,Portugal,Setúbal,31/01/2027\n'
    const utf8 = { name: 'a.csv', arrayBuffer: async () => new TextEncoder().encode(linhas).buffer }
    const ansi = { name: 'b.csv', arrayBuffer: async () => Uint8Array.from([...linhas].map((c) => c.charCodeAt(0))).buffer }
    for (const f of [utf8, ansi]) {
      const { vagas } = await lerExcel(f)
      expect(vagas[0]).toMatchObject({ id: 313, empresa: 'Crédito Ágil', role: 'Função', pais: 'Portugal', cidade: 'Setúbal' })
      expect(vagas[0].deadline).toMatch(/31.0?1.2027/)
    }
  })
})

describe('campos sem informação', () => {
  it('só mostra o que se sabe', async () => {
    const { sabido } = await import('../src/lib/format')
    expect(['Não indicado', 'Não indicado (provável presencial)', 'A combinar', 'Por confirmar', '', null].map(sabido)).toEqual(['', '', '', '', '', ''])
    expect(sabido('Estágio (duração não indicada)')).toBe('Estágio')
    expect(sabido('2027 (mês por confirmar)')).toBe('2027 (mês por confirmar)')
    expect(sabido('Jan 2027')).toBe('Jan 2027')
  })
})

describe('dados estragados no browser', () => {
  const vazio = { decisoes: {}, candidaturas: {}, eventos: [], confirmadas: {} }
  it('aproveita o que está bem e ignora o resto', async () => {
    const { estadoValido } = await import('../src/lib/sincronizar')
    expect(estadoValido(null, vazio)).toEqual(vazio)
    expect(estadoValido('x', vazio)).toEqual(vazio)
    expect(estadoValido({ decisoes: null, candidaturas: [], eventos: {} }, vazio)).toEqual(vazio)
    const bom = { decisoes: { 1: { acao: 'like' }, 2: null }, candidaturas: { 1: { estado: 'enviada' } }, eventos: [{ id: 'a' }, null], confirmadas: { 'decisoes/1': 5 }, outra: 1 }
    expect(estadoValido(bom, vazio)).toEqual({ decisoes: { 1: { acao: 'like' } }, candidaturas: { 1: { estado: 'enviada' } }, eventos: [{ id: 'a' }], confirmadas: { 'decisoes/1': 5 } })
  })
})

describe('eventos desfeitos noutro sítio', () => {
  it('saem daqui, e os que ainda não chegaram ao servidor ficam', async () => {
    const { chaveEvento, juntarEventos } = await import('../src/lib/sincronizar')
    const a = { ts: 1, id: 7, tipo: 'like' }, b = { ts: 2, id: 7, tipo: 'candidatou' }, c = { ts: 3, id: 8, tipo: 'pass' }
    const conf = { [chaveEvento(a)]: 1, [chaveEvento(b)]: 1 }
    const srv = { [chaveEvento(a)]: a }
    expect(juntarEventos([a, b, c], srv, { confirmadas: conf, doServidor: true })).toEqual([a, c])
    // a cache pode estar incompleta: não tira nada
    const locais = [a, b, c]
    expect(juntarEventos(locais, srv, { confirmadas: conf, doServidor: false })).toBe(locais)
    // chega um novo e fica por ordem
    expect(juntarEventos([c], { [chaveEvento(a)]: a, [chaveEvento(c)]: c }, { doServidor: true })).toEqual([a, c])
  })
})

describe('reenviar o que falta', () => {
  it('não repete o que já seguiu, e deixa passar uma alteração mais nova', async () => {
    const { porEnviar } = await import('../src/lib/sincronizar')
    const local = { 1: { id: 1, ts: 5 }, 2: { id: 2, ts: 5 }, 3: { id: 3, ts: 5 }, 4: { id: 4, ts: 9 } }
    const remoto = { 1: { id: 1, ts: 5 }, 2: { id: 2, ts: 1 } }
    expect(porEnviar(local, remoto).map((d) => d.id)).toEqual([2, 3, 4])
    const enviados = { 'decisoes/2': 5, 'decisoes/3': 5, 'decisoes/4': 5, 'candidaturas/1': 5 }
    expect(porEnviar(local, remoto, { nome: 'decisoes', enviados }).map((d) => d.id)).toEqual([4])
  })
})
