import { useState } from 'react'
import Icon from './Icons'
import { Seccao } from './Pecas'
import { useConfirmar } from './Confirmar'
import { useStore } from '../store'
import { ADMIN } from '../firebase'
import { hojeISO, somarDias } from '../lib/format'
import { dataDiaMes } from '../lib/passos'

const MOSTRAR = 8 // com uma ou duas a mais, mostra-as em vez de um botão
const GRUPO = 4 // a partir daqui, as candidaturas sem resposta juntam-se numa linha só

/** Muda uma ou mais candidaturas e mostra um só aviso, que desfaz tudo. */
export function useMudarCandidaturas() {
  const { s, atualizarCandidatura, reporCandidatura, retirarEvento, toast } = useStore()
  return (ids, patch, texto) => {
    const antes = ids.map((id) => [id, s.candidaturas[id] || null])
    const evs = ids.map((id) => atualizarCandidatura(id, patch, { calado: true }))
    if (texto) toast(texto, 'normal', { nome: 'Desfazer', fazer: () => { antes.forEach(([id, c]) => reporCandidatura(id, c)); evs.forEach(retirarEvento) } })
  }
}

/** O que se pode responder a cada passo sem abrir a vaga. */
function Acoes({ p }) {
  const { atualizarCandidatura } = useStore()
  const mudar = useMudarCandidaturas()
  const { v } = p
  if (p.tipo === 'abriu') {
    return (
      <div className="passo-acoes">
        <button className="btn pequeno primario" onClick={() => (ADMIN ? mudar([v.id], { estado: 'enviada' }, `${v.empresa}: marcada como enviada.`) : atualizarCandidatura(v.id, { estado: 'enviada' }))}>Já foi enviada</button>
        <button className="btn pequeno" onClick={() => mudar([v.id], { abriuEm: 0 })}>Ainda não</button>
      </div>
    )
  }
  if (p.tipo === 'seguimento' && p.dias >= 0) {
    const nova = somarDias(hojeISO(), 7)
    return (
      <div className="passo-acoes">
        <button className="btn pequeno" onClick={() => mudar([v.id], { seguimentoEnviado: true }, `${v.empresa}: seguimento marcado como enviado.`)}>Seguimento feito</button>
        <button className="btn pequeno leve" onClick={() => mudar([v.id], { seguimento: nova }, `${v.empresa}: seguimento adiado para ${dataDiaMes(nova)}.`)}>Adiar uma semana</button>
      </div>
    )
  }
  if (p.tipo === 'silencio') {
    const nova = somarDias(hojeISO(), 14)
    return (
      <div className="passo-acoes">
        <button className="btn pequeno" onClick={() => mudar([v.id], { estado: 'sem-resposta' }, `${v.empresa}: encerrada, sem resposta.`)}>Encerrar</button>
        <button className="btn pequeno leve" onClick={() => mudar([v.id], { seguimento: nova }, `${v.empresa}: volta a aparecer aqui a ${dataDiaMes(nova)}.`)}>Esperar mais</button>
      </div>
    )
  }
  return null
}

const Linha = ({ p, onAbrir }) => (
  <li>
    <button className="passo-info" onClick={() => onAbrir(p.v.id)}>
      <i className={`ponto-p ${p.tom}`} />
      <span><b>{p.v.empresa}</b><small>{p.v.role}</small></span>
      <em>{p.texto}</em>
      <Icon nome="chevron" tam={16} />
    </button>
    <Acoes p={p} />
  </li>
)

/** Candidaturas caladas há muito tempo: uma linha que se abre, para não taparem o que ainda se pode fazer. */
export function SemResposta({ passos, onAbrir }) {
  const [aberto, setAberto] = useState(false)
  const confirmar = useConfirmar()
  const mudar = useMudarCandidaturas()
  const n = passos.length
  const conta = n === 1 ? 'uma candidatura' : `${n} candidaturas`
  const encerrar = async () => {
    const ok = await confirmar({ titulo: `Encerrar ${conta}?`, texto: 'Ficam em «Encerradas», como sem resposta. Se uma empresa responder, abre a vaga e muda a fase.', acao: 'Encerrar' })
    if (ok) mudar(passos.map((p) => p.v.id), { estado: 'sem-resposta' }, n === 1 ? `${passos[0].v.empresa}: encerrada, sem resposta.` : `${n} candidaturas encerradas, sem resposta.`)
  }
  return (
    <div className="caladas">
      <div className="caladas-topo">
        <div>
          <b>{conta} sem resposta</b>
          <small>{n === 1 ? 'Foi' : 'A mais recente foi'} enviada há {Math.min(...passos.map((p) => p.dias))} dias. Encerra {n === 1 ? 'se já não contas com ela' : 'as que já não esperas'}.</small>
        </div>
        <div className="passo-acoes">
          <button className="btn pequeno" onClick={encerrar}>{n === 1 ? 'Encerrar' : 'Encerrar todas'}</button>
          <button className="btn pequeno leve" onClick={() => setAberto(!aberto)} aria-expanded={aberto}>{aberto ? 'Esconder' : 'Ver uma a uma'}</button>
        </div>
      </div>
      {aberto && <ul className="passos">{passos.map((p) => <Linha key={p.k} p={p} onAbrir={onAbrir} />)}</ul>}
    </div>
  )
}

export default function ProximosPassos({ passos, onAbrir }) {
  const [todos, setTodos] = useState(false)
  if (!passos.length) return null
  const caladas = passos.filter((p) => p.tipo === 'silencio')
  const juntar = caladas.length >= GRUPO
  const lista = juntar ? passos.filter((p) => p.tipo !== 'silencio') : passos
  const visiveis = todos || lista.length <= MOSTRAR + 2 ? lista : lista.slice(0, MOSTRAR)
  return (
    <Seccao titulo="Próximos passos" sub="O que merece atenção primeiro">
      {lista.length > 0 && <ul className="passos">{visiveis.map((p) => <Linha key={p.k} p={p} onAbrir={onAbrir} />)}</ul>}
      {lista.length > visiveis.length && <button className="btn pequeno passos-mais" onClick={() => setTodos(true)}>Mostrar mais {lista.length - visiveis.length}</button>}
      {juntar && <SemResposta passos={caladas} onAbrir={onAbrir} />}
    </Seccao>
  )
}
