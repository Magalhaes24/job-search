import { motion } from 'framer-motion'
import Icon from '../components/Icons'
import { Seccao } from '../components/Pecas'
import { useStore } from '../store'
import { ligacaoDe } from '../lib/ligacao'
import { ADMIN, ADMIN_EMAIL, ADMIN_PRECISA_LOGIN, EM_TESTE, PERFIL, USER_EMAIL, sairAdmin } from '../firebase'

// Cada conta é uma combinação de perfil (de quem são os dados) e modo (o que se vê).
const CONTAS = [
  { k: 'chancha', nome: 'Chancha', papel: 'Candidata', texto: 'Decide as vagas, acompanha as candidaturas e vê as estatísticas.', q: 'perfil=chancha', perfil: 'chancha', admin: false },
  { k: 'admin', nome: 'Francisco', papel: 'Admin', texto: 'Gere as candidaturas por ela, cria vagas, prepara textos e importa Excel. Pede a palavra-passe de admin.', q: 'perfil=chancha&modo=admin', perfil: 'chancha', admin: true },
  { k: 'teste', nome: 'Perfil de teste', papel: 'Candidata, dados de teste', texto: 'Para experimentar sem tocar nos dados da Chancha.', q: 'perfil=teste', perfil: 'teste', admin: false },
  { k: 'teste-admin', nome: 'Admin em teste', papel: 'Admin, dados de teste', texto: 'Experimenta o painel de admin sobre os dados de teste. Não pede palavra-passe.', q: 'perfil=teste&modo=admin', perfil: 'teste', admin: true },
]

const atual = (c) => c.perfil === PERFIL && c.admin === ADMIN
const iniciais = (n) => n.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()

export default function Conta() {
  const { estado } = useStore()
  const eu = CONTAS.find(atual)
  const email = ADMIN_PRECISA_LOGIN ? ADMIN_EMAIL : USER_EMAIL

  const mudar = (c) => {
    try { localStorage.setItem('swipe-vagas:conta', c.k) } catch { /* ok */ }
    window.location.assign(`${window.location.pathname}?${c.q}`)
  }
  const sair = async () => {
    try { await sairAdmin() } catch { /* ok */ }
    window.location.assign(`${window.location.pathname}?perfil=chancha`)
  }

  return (
    <div className="pagina conta">
      <header className="topo-vista"><div><h1>Conta</h1><p className="sub">Com que conta estás a usar o site, e como mudar para outra.</p></div></header>

      <motion.div className="conta-atual" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 36 }}>
        <span className={`conta-avatar ${ADMIN ? 'admin' : ''}`} aria-hidden="true">{iniciais(eu?.nome || 'Conta')}</span>
        <div>
          <p className="etq">Conta atual</p>
          <h2>{eu?.nome}</h2>
          <p className="sub">{eu?.papel}</p>
          {email && <p className="sub conta-email">{email}</p>}
          <p className={`conta-estado ${ligacaoDe(estado).classe}`}>{ligacaoDe(estado).longo}</p>
        </div>
      </motion.div>
      {EM_TESTE && <p className="aviso">Estás num perfil de teste: nada do que fizeres aqui chega aos dados da Chancha.</p>}

      <Seccao titulo="Mudar de conta" sub="A página recarrega com a conta escolhida. O que já fizeste fica guardado.">
        <ul className="conta-lista">
          {CONTAS.map((c) => {
            const ativa = atual(c)
            return (
              <li key={c.k}>
                <button onClick={() => !ativa && mudar(c)} disabled={ativa} aria-current={ativa ? 'true' : undefined}>
                  <span className={`conta-avatar pequeno ${c.admin ? 'admin' : ''}`} aria-hidden="true">{iniciais(c.nome)}</span>
                  <span className="conta-txt"><b>{c.nome}</b><small>{c.papel}</small><small>{c.texto}</small></span>
                  {ativa ? <span className="tag" style={{ '--c': 'var(--verde)' }}><b />Atual</span> : <Icon nome="chevron" tam={18} />}
                </button>
              </li>
            )
          })}
        </ul>
      </Seccao>

      {ADMIN_PRECISA_LOGIN && (
        <Seccao titulo="Sessão de admin">
          <p className="nota-peq">Terminar a sessão pede a palavra-passe de admin da próxima vez que entrares como Francisco.</p>
          <div className="def-acoes"><button className="btn" onClick={sair}>Terminar sessão e voltar à Chancha</button></div>
        </Seccao>
      )}
    </div>
  )
}
