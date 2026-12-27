import { useEffect, useState } from 'react'
import { MotionConfig, motion, useAnimationControls } from 'framer-motion'
import Icon from '../components/Icons'
import { ADMIN_PRECISA_LOGIN, adminAtual, aoMudarAdmin, entrarAdmin } from '../firebase'

/** Ecrã de entrada do admin. A palavra-passe não está no código: é a que definires na primeira vez. */
export default function Porta({ children }) {
  const [ok, setOk] = useState(!ADMIN_PRECISA_LOGIN)
  const [a, setA] = useState(ADMIN_PRECISA_LOGIN)
  const [pw, setPw] = useState('')
  const [erro, setErro] = useState('')
  const [criar, setCriar] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [ver, setVer] = useState(false)
  const abana = useAnimationControls()

  useEffect(() => {
    if (!ADMIN_PRECISA_LOGIN) return
    let sair = () => {}
    let vivo = true
    adminAtual().then((x) => {
      if (!vivo) return
      setOk(x)
      setA(false)
      sair = aoMudarAdmin(setOk)
    }).catch(() => vivo && setA(false))
    return () => { vivo = false; sair() }
  }, [])

  const submeter = async (e) => {
    e.preventDefault()
    setOcupado(true)
    setErro('')
    const r = await entrarAdmin(pw, criar)
    setOcupado(false)
    if (r === null) setOk(true)
    else if (r === 'nao-existe') { setCriar(true); setErro('Ainda não há conta de admin. Escolhe uma palavra-passe (mín. 6 caracteres) para a criar agora.') }
    else { setErro(r); abana.start({ x: [0, -9, 9, -6, 6, -3, 0], transition: { duration: 0.4 } }) }
  }

  if (ok) return children
  if (a) return <div className="porta"><p>A verificar sessão…</p></div>
  return (
    <MotionConfig reducedMotion="user">
    <div className="porta">
      <motion.div initial={{ opacity: 0, y: 28, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 320, damping: 32 }}>
      <motion.form onSubmit={submeter} animate={abana}>
        <i className="ad-porta-logo"><Icon nome="lock" tam={20} cor="var(--bg)" /></i>
        <h1>Admin</h1>
        <p className="sub">{criar ? 'Criar a conta de admin' : 'Entrar para gerir as candidaturas da Chancha'}</p>
        <div className="ad-pw">
          <input type={ver ? 'text' : 'password'} autoFocus autoComplete={criar ? 'new-password' : 'current-password'} placeholder="Palavra-passe" value={pw} onChange={(e) => setPw(e.target.value)} />
          <button type="button" onClick={() => setVer(!ver)}>{ver ? 'Esconder' : 'Mostrar'}</button>
        </div>
        {erro && <p className="aviso" role="alert">{erro}</p>}
        <button className="btn primario" disabled={!pw || ocupado}>{ocupado ? 'A entrar…' : criar ? 'Criar e entrar' : 'Entrar'}</button>
      </motion.form>
      </motion.div>
    </div>
    </MotionConfig>
  )
}
