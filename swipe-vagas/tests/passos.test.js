import { describe, expect, it } from 'vitest'
import { linhasDe, proximosPassos, SILENCIO } from '../src/lib/passos'
import { abrirNoEmail, emailEm, emailSeguimento } from '../src/lib/seguimento'
import { recomendar } from '../src/lib/model'
import { diasPassados, hojeISO, somarDias } from '../src/lib/format'

const v = (mais = {}) => ({ id: 1, empresa: 'A', role: 'B', ativa: 1, deadline: 'Não indicado', ...mais })
const ha = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getTime() }
const dia = (n) => somarDias(hojeISO(), n)
const um = (l) => proximosPassos([{ v: v(l.v), c: l.c, estado: l.c?.estado || 'por-enviar', gostouEm: l.gostouEm }])[0]

describe('vagas de que se gostou e não se enviou', () => {
  it('avisa ao fim de três dias, só se a vaga não tiver prazo e ainda estiver aberta', () => {
    expect(um({ gostouEm: ha(2) })).toBeUndefined()
    expect(um({ gostouEm: ha(48) })).toMatchObject({ tipo: 'parada', texto: 'Por enviar há 48 dias, sem prazo indicado' })
    expect(um({ gostouEm: ha(48), v: { ativa: 0 } })).toBeUndefined()
    expect(um({ gostouEm: ha(48), v: { deadline: '01-01-2099' } })).toBeUndefined()
  })
  it('pergunta pelo envio depois de se abrir a página, e deixa de perguntar quando se responde', () => {
    expect(um({ gostouEm: ha(1), c: { estado: 'por-enviar', abriuEm: ha(1) } })).toMatchObject({ tipo: 'abriu', texto: 'Página aberta ontem. Foi enviada?' })
    expect(um({ gostouEm: ha(1), c: { estado: 'por-enviar', abriuEm: 0 } })).toBeUndefined()
    expect(um({ gostouEm: ha(1), c: { estado: 'enviada', abriuEm: ha(1), dataEnvio: dia(0), seguimento: dia(8) } })).toBeUndefined()
  })
  it('conta dias de calendário, também à meia-noite', () => {
    expect(diasPassados(new Date(2026, 11, 26, 23, 59).getTime(), new Date(2026, 11, 27, 0, 1))).toBe(1)
  })
  it('explica na sugestão que a vaga está à espera', () => {
    expect(recomendar([v({ gostouEm: ha(20) })])[0].razoes).toContain('está na tua lista há 20 dias, sem prazo indicado')
  })
})

describe('seguimentos e silêncios', () => {
  const env = (mais) => ({ estado: 'enviada', dataEnvio: dia(-12), seguimento: dia(-4), ...mais })
  it('primeiro o seguimento; ao fim de seis semanas, propõe encerrar', () => {
    expect(um({ c: env() })).toMatchObject({ tipo: 'seguimento', dias: 4 })
    expect(um({ c: env({ dataEnvio: dia(-SILENCIO), seguimento: dia(-37) }) })).toMatchObject({ tipo: 'silencio', texto: 'Sem resposta há 45 dias' })
    expect(um({ c: env({ estado: 'em-analise', dataEnvio: dia(-69), seguimento: dia(-61) }) }).texto).toBe('Sem novidades há 69 dias')
  })
  it('depois do seguimento espera duas semanas', () => {
    expect(um({ c: env({ dataEnvio: dia(-60), seguimentoEnviado: true, seguimentoEm: dia(0) }) })).toBeUndefined()
    expect(um({ c: env({ dataEnvio: dia(-60), seguimentoEnviado: true, seguimentoEm: dia(-15) }) })).toMatchObject({ tipo: 'silencio' })
  })
  it('esperar mais cala o aviso até à data nova', () => {
    expect(um({ c: env({ dataEnvio: dia(-60), seguimento: dia(14) }) })).toBeUndefined()
    expect(um({ c: env({ dataEnvio: dia(-60), seguimento: dia(0) }) })).toMatchObject({ tipo: 'silencio' })
  })
  it('uma candidatura encerrada, em teste ou sem data não pede nada', () => {
    for (const estado of ['sem-resposta', 'recusada', 'teste', 'oferta']) expect(um({ c: env({ estado, dataEnvio: dia(-60) }) })).toBeUndefined()
    expect(um({ c: { estado: 'enviada' } })).toBeUndefined()
  })
})

describe('vagas em acompanhamento', () => {
  it('um registo por candidatar só conta com o gosto', () => {
    const vagas = { 1: v(), 2: v({ id: 2 }), 3: v({ id: 3 }), 4: v({ id: 4 }) }
    const l = linhasDe({
      decisoes: { 1: { id: 1, estado: 'like', ts: 5 }, 2: { id: 2, estado: 'pass' }, 3: { id: 3, estado: 'pass' } },
      candidaturas: { 1: { id: 1, estado: 'por-enviar', nota: 'x' }, 2: { id: 2, estado: 'por-enviar', abriuEm: 1 }, 3: { id: 3, estado: 'enviada' }, 4: { id: 4, estado: 'em-preparacao' }, 9: { id: 9, estado: 'enviada' } },
    }, vagas)
    expect(l.map((x) => [x.v.id, x.estado, x.gostouEm])).toEqual([[1, 'por-enviar', 5], [3, 'enviada', null], [4, 'em-preparacao', null]])
  })
})

describe('email de seguimento', () => {
  it('escreve na língua da vaga, só com a função e a empresa', () => {
    const e = emailSeguimento(v({ empresa: 'Empresa $& Filhos', role: 'Analista', lingua: 'PT' }))
    expect(e.assunto).toBe('Seguimento da candidatura a Analista')
    expect(e.corpo).toContain('à função de Analista na Empresa $& Filhos e escrevo')
    expect(emailSeguimento(v({ role: 'Intern (Munique), Growth (6 meses)', empresa: '(sem nome)' })).corpo).toContain('for the Intern, Growth position at (sem nome) and')
    expect(emailSeguimento(v({ lingua: 'EN' })).corpo).toMatch(/^Dear Hiring Team,/)
    expect(emailSeguimento(v({ lingua: 'FR' })).corpo).toMatch(/^Dear/)
  })
  it('encontra o email no contacto e escapa o texto', () => {
    expect(emailEm('Ana Silva <ana.silva@banco.example>, RH')).toBe('ana.silva@banco.example')
    expect(emailEm('Ana Silva')).toBe('')
    expect(abrirNoEmail('a@b.pt', { assunto: 'M&A', corpo: 'um\ndois' })).toBe('mailto:a@b.pt?subject=M%26A&body=um%0D%0Adois')
    expect(abrirNoEmail('', { assunto: 'x', corpo: 'y' })).toBe('mailto:?subject=x&body=y')
  })
})
