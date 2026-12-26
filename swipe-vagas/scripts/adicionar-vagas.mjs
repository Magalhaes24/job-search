// Acrescenta vagas encontradas à mão ao Firestore (vagas, gosto da Chancha e, se enviada, candidatura).
// Uso: node scripts/adicionar-vagas.mjs --gravar
import { readFileSync, writeFileSync } from 'node:fs'
import { build } from 'esbuild'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { tmpdir } from 'node:os'
import { credenciais } from './_ligar.mjs'

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const gravar = process.argv.includes('--gravar')
const saida = join(tmpdir(), `swipe-vaga-${Date.now()}.mjs`)
await build({ stdin: { contents: "export { completarVaga } from './src/lib/vaga.js'", resolveDir: raiz }, bundle: true, platform: 'node', format: 'esm', outfile: saida, logLevel: 'error' })
const { completarVaga } = await import(pathToFileURL(saida).href)

const hoje = new Date().toISOString().slice(0, 10)
const comum = { pais: 'Portugal', lingua: 'EN', ativa: 1, qualidade: 'Direto (página oficial)', tipoLink: 'Direto (site/ATS da empresa)', estado: 'Aberta (prazo não indicado)', fIdioma: 1, fElegibilidade: 1 }
const NOVAS = [
  {
    id: 225, empresa: 'Accenture', role: 'Financial Crime Compliance Associate', area: 'Compliance (KYC/AML)', tipoEmpresa: 'Consultoria / serviços', cidade: 'Lisboa',
    modalidade: 'Presencial/híbrido (confirmar)', inicio: 'Imediato', duracao: 'Contrato (Early Career)',
    descricao: 'KYC Agent em Lisboa: due diligence de clientes bancários, verificação de identidade e de beneficiários efetivos (UBO), avaliação de risco e gestão de processos de KYC/AML, com ferramentas digitais e IA.',
    requisitos: 'Atenção ao detalhe, comunicação clara, raciocínio analítico, aprendizagem rápida. Early Career, sem experiência prévia obrigatória.',
    idiomas: 'Inglês', elegibilidade: 'Early Career, encaixa', dificuldade: 'Média', fit: 2.5, facilidade: 4, match: 75, fPerfil: 0.6, fExperiencia: 0.8,
    link: 'https://accenture.wd103.myworkdayjobs.com/AccentureCareers/job/Lisbon-Exeo-Lumnia/Financial-Crime-Compliance-Associate_R00353630/apply?source=acn_5',
    porque: 'Função operacional de compliance, aberta a recém-licenciadas; menos analítica do que banca de investimento.', notas: 'Candidatura feita pelo Workday da Accenture.',
    salMin: 1000, salMax: 1300, fonteSalario: 'Estimativa de mercado, valor bruto',
  },
  {
    id: 226, empresa: 'Accenture', role: "Data & AI Graduate Programme '27", area: 'Dados e IA (graduate)', tipoEmpresa: 'Consultoria / serviços', cidade: 'Lisboa',
    modalidade: 'Não indicado', inicio: '2027', duracao: 'Programa de graduados',
    descricao: 'Programa de graduados da Accenture em dados e inteligência artificial, em Lisboa, para a turma de 2027.',
    requisitos: 'Por confirmar na oferta (provável perfil quantitativo/técnico).', idiomas: 'Inglês', elegibilidade: 'Graduate 2027, confirmar curso',
    dificuldade: 'Média', fit: 3, facilidade: 3, match: 60, fPerfil: 0.5, fExperiencia: 0.8,
    link: 'https://www.accenture.com/pt-pt/careers/jobdetails?id=R00369211_pt&title=Data+%26+AI+Graduate+Programme+%2727', porque: 'Programa de entrada com formação; o perfil técnico pode ser exigente para Economia.',
    salMin: 1100, salMax: 1500, fonteSalario: 'Estimativa de mercado, valor bruto',
  },
  {
    id: 227, empresa: 'Accenture', role: 'International Payments Quality Senior Analyst', area: 'Operações de pagamentos', tipoEmpresa: 'Consultoria / serviços', cidade: 'Lisboa',
    modalidade: 'Não indicado', inicio: 'Imediato', duracao: 'Contrato (Early Career)',
    descricao: 'Análise de qualidade em operações de pagamentos internacionais, em Lisboa.', requisitos: 'Por confirmar na oferta; marcada como Early Career.', idiomas: 'Inglês',
    elegibilidade: 'Early Career, confirmar', dificuldade: 'Média', fit: 2.5, facilidade: 3.5, match: 65, fPerfil: 0.6, fExperiencia: 0.6,
    link: 'https://www.accenture.com/pt-pt/careers/jobsearch?jk=International%20Payments%20Quality%20Senior%20Analyst', porque: 'Título Senior, ler requisitos antes de avançar.',
    salMin: 1100, salMax: 1500, fonteSalario: 'Estimativa de mercado, valor bruto',
  },
  {
    id: 228, empresa: 'Euronext', role: 'COO Office Intern (Porto)', area: 'Operações / estratégia', tipoEmpresa: 'Bolsa / infraestrutura de mercados', cidade: 'Porto',
    modalidade: 'Não indicado', inicio: 'Imediato', duracao: 'Mínimo 6 meses',
    descricao: 'Estágio no gabinete do COO do grupo: KPIs, otimização de processos, apresentações para a gestão, relatórios mensais e apoio a eventos internos.',
    requisitos: 'Penúltimo ou último ano de business school, Office avançado (Excel, PowerPoint), análise de dados, inglês excelente.', idiomas: 'Inglês',
    elegibilidade: 'Último/penúltimo ano, encaixa', dificuldade: 'Média', fit: 3.5, facilidade: 3.5, match: 80, fPerfil: 0.8, fExperiencia: 0.8,
    link: 'https://hrhub.wd3.myworkdayjobs.com/Euronext_Career_Page/job/Porto/COO-Office-Intern_R28299', porque: 'Pede estudante final de curso com Excel e PowerPoint, que a Chancha tem.',
    salMin: 800, salMax: 1100, fonteSalario: 'Estimativa de mercado, valor bruto', notas: 'Candidatura feita pelo Workday da Euronext.',
  },
].map((v) => completarVaga({ ...comum, ...v }))
const GOSTO = [225, 226, 227, 228]
const ENVIADAS = [225, 228]

console.log(NOVAS.map((v) => `#${v.id} ${v.empresa} | ${v.role} | ${v.cidade} | ${v.veredicto} | ${(v.pEfetiva * 100).toFixed(1)}%`).join('\n'))
if (!gravar) { console.log('Simulação, nada gravado.'); process.exit(0) }

const fonte = readFileSync(join(raiz, 'src/firebase.js'), 'utf8')
const campo = (k) => new RegExp(`${k}:\\s*'([^']+)'`).exec(fonte)?.[1]
const config = Object.fromEntries(['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'].map((k) => [k, campo(k)]))
const m = credenciais('chancha')
const { initializeApp } = await import('firebase/app')
const { getAuth, signInWithEmailAndPassword } = await import('firebase/auth')
const { getFirestore, doc, setDoc } = await import('firebase/firestore')
const app = initializeApp(config)
await signInWithEmailAndPassword(getAuth(app), m[1], m[2])
const db = getFirestore(app)
const ts = Date.now()
const seg = new Date(Date.now() + 8 * 864e5).toISOString().slice(0, 10)
for (const v of NOVAS) await setDoc(doc(db, 'vagas', String(v.id)), v, { merge: true })
for (const id of GOSTO) await setDoc(doc(db, 'users', 'chancha', 'decisoes', String(id)), { id, estado: 'like', star: false, ts }, { merge: true })
for (const id of ENVIADAS) {
  await setDoc(doc(db, 'users', 'chancha', 'candidaturas', String(id)), { id, estado: 'enviada', dataEnvio: hoje, seguimento: seg, ts }, { merge: true })
  await setDoc(doc(db, 'users', 'chancha', 'eventos', `${ts}-${id}`), { tipo: 'candidatou', id, ts, dia: hoje }, { merge: true })
}
// Mantém o ficheiro de vagas do código em dia, para o site abrir também sem rede.
const caminho = join(raiz, 'src/data/vagas.json')
const base = JSON.parse(readFileSync(caminho, 'utf8'))
const ids = new Set(base.map((v) => v.id))
for (const v of NOVAS) if (!ids.has(v.id)) base.push(v)
writeFileSync(caminho, JSON.stringify(base), 'utf8')
console.log('Gravado: vagas, gostos, candidaturas e vagas.json.')
process.exit(0)
