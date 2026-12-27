import { Component } from 'react'
import { registarFalha } from '../falhas'

const CHAVE = 'swipe-vagas:recarregou'

/** Depois de publicar uma versão nova, uma página antiga pede ficheiros que já não existem. Recarregar resolve; uma vez basta. */
export function recarregarSeVersaoAntiga() {
  try {
    if (Date.now() - Number(sessionStorage.getItem(CHAVE) || 0) < 60000) return false
    sessionStorage.setItem(CHAVE, String(Date.now()))
  } catch { return false }
  window.location.reload()
  return true
}

const ficheiroEmFalta = (e) => /dynamically imported module|Importing a module script|module script failed|Failed to fetch|ChunkLoad/i.test(String(e?.message || e))

/** Se um ecrã falhar, mostra o que fazer em vez de uma página em branco. O resto do site continua a funcionar. */
export default class LimiteErro extends Component {
  state = { erro: null }
  static getDerivedStateFromError(erro) { return { erro } }
  componentDidCatch(erro) {
    if (!ficheiroEmFalta(erro)) registarFalha(erro)
    else if (navigator.onLine !== false) recarregarSeVersaoAntiga()
  }
  render() {
    const { erro } = this.state
    if (!erro) return this.props.children
    const falta = ficheiroEmFalta(erro)
    return (
      <div className="pagina" role="alert">
        <div className="vazio">
          <h3>{falta ? 'Este ecrã não chegou a carregar' : 'Este ecrã falhou'}</h3>
          <p>{falta ? 'Pode ser a ligação, ou uma versão nova do site. Recarrega a página.' : 'O que já fizeste está guardado. Recarrega a página; se voltar a acontecer, diz ao Francisco em que ecrã estavas.'}</p>
          <button className="btn primario" onClick={() => window.location.reload()}>Recarregar a página</button>
        </div>
      </div>
    )
  }
}
