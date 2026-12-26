// Dossiê de candidatura: os dados que cada formulário pede, escritos uma só vez.
// Fica no Firestore (users/<conta>/config/dossie) e serve três coisas: copiar campo a campo no site,
// alimentar o preenchimento automático dos portais e escrever as cartas sem inventar factos.
// Nunca guarda palavras-passe.

// Os valores NUNCA ficam neste ficheiro: o que está no código vai para a internet com o site, à vista de todos.
// Só a estrutura vive aqui. Os dados estão em dados-privados/dossie.json (fora do git e do site) e importam-se no ecrã do Dossiê.
export const DOSSIE_VAZIO = {
  pessoal: { nomeProprio: '', apelidos: '', nomeCompleto: '', tratamento: '', genero: '', dataNascimento: '', nacionalidade: '', email: '', telemovel: '', telemovelSemPrefixo: '', linkedin: '' },
  morada: { linha1: '', codigoPostal: '', cidade: '', distrito: '', pais: '' },
  educacao: [{ escola: '', grau: '', curso: '', inicio: '', fim: '', fimMes: '', nota: '', escalaNota: '', notaTexto: '', areasInteresse: '' }],
  experiencia: [{ cargo: '', empresa: '', local: '', inicio: '', fim: '', atual: false, descricao: '' }],
  voluntariado: [],
  linguas: [{ lingua: '', nivel: '', nota: '' }],
  competencias: [],
  respostas: { autorizacaoTrabalhoUE: '', precisaVisto: '', disponibilidade: '', expectativaSalarial: '', comoSoubeDaVaga: '' },
  diversidade: {},
  portais: [],
}

/** Um ficheiro serve de dossiê se tiver, pelo menos, os dados pessoais com um nome. Devolve a razão se não servir. */
export function problemaDoDossie(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return 'O ficheiro não tem um dossiê.'
  if (!d.pessoal || typeof d.pessoal !== 'object') return 'Falta a secção «pessoal».'
  if (!d.pessoal.nomeProprio) return 'Falta o nome próprio em «pessoal».'
  for (const k of ['educacao', 'experiencia', 'linguas', 'competencias', 'portais', 'voluntariado']) if (d[k] != null && !Array.isArray(d[k])) return `«${k}» tem de ser uma lista.`
  return null
}

const PESSOAL = { nomeProprio: 'Nome próprio', apelidos: 'Apelidos', nomeCompleto: 'Nome completo', tratamento: 'Tratamento', genero: 'Género', dataNascimento: 'Data de nascimento', nacionalidade: 'Nacionalidade', email: 'Email', telemovel: 'Telemóvel', telemovelSemPrefixo: 'Telemóvel (sem prefixo)', linkedin: 'LinkedIn' }
const MORADA = { linha1: 'Morada', codigoPostal: 'Código postal', cidade: 'Cidade', distrito: 'Distrito', pais: 'País' }
const RESPOSTAS = {
  autorizacaoTrabalhoUE: 'Autorização para trabalhar na UE', autorizacaoTrabalhoPT: 'Autorização para trabalhar em Portugal', precisaVisto: 'Precisa de visto', precisaPatrocinio: 'Precisa de patrocínio de visto',
  disponibilidade: 'Disponibilidade', expectativaSalarial: 'Expectativa salarial', comoSoubeDaVaga: 'Como soube da vaga', maiorDe18: 'Maior de 18 anos', trabalhouNaEmpresa: 'Já trabalhou na empresa',
  familiaresEmPolitica: 'Familiares em cargos políticos', clausulaNaoConcorrencia: 'Cláusula de não concorrência', adaptacoesRazoaveis: 'Adaptações no processo', triagemComIA: 'Triagem com IA',
  veterana: 'Serviço militar', viagensPaisesSancionados: 'Viagens a países sancionados', visaEUA: 'Visto dos EUA',
}
const DIVERSIDADE = { genero: 'Género', etnia: 'Etnia', deficiencia: 'Deficiência', orientacaoSexual: 'Orientação sexual', transgenero: 'Transgénero' }
// Um campo que não esteja nas listas mostra o próprio nome, com espaços: «algumCampo» fica «Algum campo».
const L = (k) => { const c = k.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase(); return c.charAt(0).toUpperCase() + c.slice(1) }

/** Campos planos para o ecrã do dossiê: [secção, rótulo, valor]. Cada um tem botão de copiar. */
export function camposDoDossie(d) {
  const f = []
  const p = d.pessoal || {}
  const m = d.morada || {}
  const add = (sec, rot, val) => { if (val !== undefined && val !== null && String(val) !== '') f.push([sec, rot, String(val)]) }
  Object.entries(PESSOAL).forEach(([k, rot]) => add('Pessoal', rot, p[k]))
  Object.entries(MORADA).forEach(([k, rot]) => add('Morada', rot, m[k]))
  ;(d.educacao || []).forEach((e, i) => {
    add(`Educação ${i + 1}`, 'Escola', e.escola); add(`Educação ${i + 1}`, 'Grau', e.grau); add(`Educação ${i + 1}`, 'Curso', e.curso)
    add(`Educação ${i + 1}`, 'Período', [e.inicio, e.fim].filter(Boolean).join(' a ')); add(`Educação ${i + 1}`, 'Nota', e.notaTexto || e.nota)
  })
  ;(d.experiencia || []).forEach((e, i) => {
    const s = `Experiência ${i + 1}`
    add(s, 'Cargo', e.cargo); add(s, 'Empresa', e.empresa); add(s, 'Local', e.local)
    add(s, 'Período', `${e.inicio} a ${e.atual ? 'atual' : e.fim}`); add(s, 'Descrição', e.descricao)
  })
  ;(d.linguas || []).forEach((l) => add('Línguas', l.lingua, `${l.nivel}${l.nota ? ` (${l.nota})` : ''}`))
  add('Competências', 'Lista', (d.competencias || []).join('; '))
  Object.entries(d.respostas || {}).forEach(([k, v]) => add('Respostas padrão', RESPOSTAS[k] || L(k), v))
  Object.entries(d.diversidade || {}).forEach(([k, v]) => add('Diversidade', DIVERSIDADE[k] || L(k), v))
  return f
}

/** O que falta preencher antes de começar uma candidatura. */
export function lacunasDoDossie(d) {
  const falta = []
  const p = d.pessoal || {}
  ;['nomeProprio', 'apelidos', 'dataNascimento', 'email', 'telemovel'].forEach((k) => { if (!p[k]) falta.push(PESSOAL[k].toLowerCase()) })
  ;['linha1', 'codigoPostal', 'cidade'].forEach((k) => { if (!(d.morada || {})[k]) falta.push(MORADA[k].toLowerCase()) })
  if (!(d.experiencia || []).length) falta.push('experiência')
  ;(d.experiencia || []).forEach((e, i) => { if (!e.inicio || (!e.fim && !e.atual)) falta.push(`experiência ${i + 1}: datas`) })
  if (!(d.linguas || []).length) falta.push('línguas')
  return falta
}
