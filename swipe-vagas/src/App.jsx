import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { MotionConfig, motion } from 'framer-motion'
import Icon from './components/Icons'
import { Esqueleto, Toasts } from './components/Pecas'
import Folha from './components/Folha'
import LimiteErro from './components/LimiteErro'
import Descobrir from './views/Descobrir'
const Shortlist = lazy(() => import('./views/Shortlist'))
const Historico = lazy(() => import('./views/Historico'))
const Analise = lazy(() => import('./views/Analise'))
const Explorar = lazy(() => import('./views/Explorar'))
const Progresso = lazy(() => import('./views/Progresso'))
const Candidaturas = lazy(() => import('./views/Candidaturas'))
const Painel = lazy(() => import('./admin/Painel'))
const VagasAdmin = lazy(() => import('./admin/VagasAdmin'))
const Textos = lazy(() => import('./admin/Textos'))
const Dados = lazy(() => import('./admin/Dados'))
const Dossie = lazy(() => import('./admin/Dossie'))
const Conta = lazy(() => import('./views/Conta'))
const Assistente = lazy(() => import('./admin/Assistente'))
import { NavCtx, useRota } from './nav'
import { ligacaoDe } from './lib/ligacao'
import { aoHaverVersaoNova } from './lib/versao'
import { useStore } from './store'
import { ADMIN, EM_TESTE } from './firebase'
import { useTema } from './tema'

const ABAS_ADMIN = [
  ['painel', 'Painel', 'grid'],
  ['candidaturas', 'Candidaturas', 'envio'],
  ['assistente', 'Assistente', 'spark'],
  ['textos', 'Textos', 'copy'],
  ['dossie', 'Dossiê', 'user'],
  ['explorar', 'Vagas', 'search', true],
  ['analise', 'Análise', 'chart', true],
  ['dados', 'Dados', 'cloud', true],
  ['conta', 'Conta', 'user', true],
]
// No telemóvel só cabem cinco destinos: os restantes ficam em «Mais».
const ABAS_CHANCHA = [
  ['descobrir', 'Descobrir', 'cards'],
  ['gostei', 'Gostei', 'heart'],
  ['candidaturas', 'Candidaturas', 'envio'],
  ['historico', 'Histórico', 'clock', true],
  ['analise', 'Análise', 'chart'],
  ['explorar', 'Vagas', 'search', true],
  ['progresso', 'Progresso', 'trophy', true],
  ['conta', 'Conta', 'user', true],
]
const ABAS = ADMIN ? ABAS_ADMIN : ABAS_CHANCHA
const CHAVES = ABAS.map(([k]) => k)
const CHAVE = ADMIN ? 'swipe-vagas:aba-admin' : 'swipe-vagas:aba'
const INICIAL = ADMIN ? 'painel' : 'descobrir'

export default function App() {
  const { toasts, dispensarToast, estado, s, vagasPorId } = useStore()
  const { aba, id: focoId, irPara: mudar } = useRota(CHAVES, INICIAL, CHAVE)
  const foco = useMemo(() => (focoId ? { aba, id: focoId } : null), [aba, focoId])
  const [maisAberto, setMaisAberto] = useState(false)
  const [versaoNova, setVersaoNova] = useState(false)
  useEffect(() => aoHaverVersaoNova(() => setVersaoNova(true)), [])
  const antes = useRef(aba)
  const dir = useRef(0)
  if (antes.current !== aba) { dir.current = Math.sign(ABAS.findIndex(([k]) => k === aba) - ABAS.findIndex(([k]) => k === antes.current)); antes.current = aba }
  const nav = useMemo(() => ({ irPara: (a, id = null) => { mudar(a, id); setMaisAberto(false) }, foco }), [mudar, foco])
  const { irPara } = nav
  // Cada ecrã começa no topo, também quando se chega a ele com «Voltar».
  useEffect(() => { window.scrollTo?.(0, 0); document.title = aba === 'explorar' ? 'Todas as vagas' : `${ABAS.find(([k]) => k === aba)?.[1]} · Vagas` }, [aba])
  const { tema, alternar: trocarTema } = useTema()
  const alternar = () => { const h = document.documentElement; h.classList.add('a-trocar'); trocarTema(); setTimeout(() => h.classList.remove('a-trocar'), 450) }
  const nGostos = Object.values(s.decisoes).filter((d) => d.estado === 'like' && vagasPorId[d.id]).length

  const secundarias = ABAS.filter(([, , , sec]) => sec)
  const Vista = { descobrir: Descobrir, gostei: Shortlist, candidaturas: Candidaturas, historico: Historico, analise: Analise, explorar: ADMIN ? VagasAdmin : Explorar, progresso: Progresso, painel: Painel, textos: Textos, dossie: Dossie, dados: Dados, conta: Conta, assistente: Assistente }[aba]

  return (
    <MotionConfig reducedMotion="user">
    <NavCtx.Provider value={nav}>
    <div className={`app ${EM_TESTE || ADMIN ? 'modo-teste' : ''} ${ADMIN ? 'modo-admin' : ''}`}>
      {EM_TESTE && <div className="faixa-teste">Perfil de teste: os dados da Chancha não são tocados</div>}
      {ADMIN && !EM_TESTE && <div className="faixa-admin">Modo admin: estás a mexer nos dados reais da Chancha</div>}
      <nav className="nav" aria-label="Principal">
        <div className="marca"><i><Icon nome="check" tam={16} fino={3} cor="#fff" /></i><span>{ADMIN ? 'Admin' : 'Vagas'}</span>{EM_TESTE && <em className="selo-teste">teste</em>}</div>
        {ABAS.map(([k, nome, ic, sec]) => (
          <button key={k} className={`${aba === k ? 'on' : ''} ${sec ? 'so-desktop' : ''}`} onClick={() => irPara(k)} aria-current={aba === k ? 'page' : undefined}>
            {aba === k && <motion.i layoutId="nav-pilula" className="nav-pilula" transition={{ type: 'spring', stiffness: 480, damping: 38 }} />}
            <Icon nome={ic} tam={22} preencher={false} />
            <span>{nome}</span>
            {k === 'gostei' && nGostos > 0 && <em key={nGostos} className="pop">{nGostos}</em>}
          </button>
        ))}
        {secundarias.length > 0 && (
          <button className={`so-movel ${secundarias.some(([k]) => k === aba) ? 'on' : ''}`} onClick={() => setMaisAberto(true)} aria-haspopup="dialog" aria-label="Mais destinos">
            {secundarias.some(([k]) => k === aba) && <motion.i layoutId="nav-pilula" className="nav-pilula" transition={{ type: 'spring', stiffness: 480, damping: 38 }} />}
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="5.5" cy="12" r="1.2" fill="currentColor" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /><circle cx="18.5" cy="12" r="1.2" fill="currentColor" /></svg>
            <span>Mais</span>
          </button>
        )}
        <div className={`ligacao ${ligacaoDe(estado).classe}`} title={ligacaoDe(estado).longo}>
          <Icon nome="cloud" tam={16} /><span>{ligacaoDe(estado).curto}</span>
        </div>
      </nav>
      <button className="tema-btn" onClick={alternar} aria-label={tema === 'escuro' ? 'Mudar para o modo claro' : 'Mudar para o modo escuro'} title={tema === 'escuro' ? 'Modo claro' : 'Modo escuro'}>
        {tema === 'escuro' ? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" /></svg>
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></svg>
        )}
      </button>
      <main className="conteudo">
        {['offline', 'por enviar', 'sem entrada'].includes(estado) && <div className="faixa-offline" role="status"><Icon nome="cloud" tam={14} /> {ligacaoDe(estado).longo}</div>}
        {versaoNova && <div className="faixa-offline faixa-versao" role="status"><span>Há uma versão nova do site.</span><button className="btn pequeno" onClick={() => window.location.reload()}>Atualizar</button></div>}
        <motion.div key={aba} initial={{ opacity: 0, x: dir.current * 28, y: dir.current ? 0 : 8 }} animate={{ opacity: 1, x: 0, y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 38, opacity: { duration: 0.18 } }}>
          <LimiteErro><Suspense fallback={<Esqueleto />}><Vista irPara={irPara} foco={foco} /></Suspense></LimiteErro>
        </motion.div>
      </main>
      <Folha aberta={maisAberto} onFechar={() => setMaisAberto(false)} titulo="Mais destinos" largura={420}>
        <ul className="mais-lista">
          {secundarias.map(([k, nome, ic]) => (
            <li key={k}><button onClick={() => irPara(k)} aria-current={aba === k ? 'page' : undefined}><Icon nome={ic} tam={22} preencher={false} /><span>{nome}</span><Icon nome="chevron" tam={16} /></button></li>
          ))}
        </ul>
      </Folha>
      <Toasts toasts={toasts} fechar={dispensarToast} />
    </div>
    </NavCtx.Provider>
    </MotionConfig>
  )
}
