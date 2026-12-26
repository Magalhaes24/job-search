import { useEffect, useMemo, useRef, useState } from 'react'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import Icon from '../components/Icons'
import { useConfirmar } from '../components/Confirmar'
import { Seccao, Vazio } from '../components/Pecas'
import { db, EM_TESTE, USER_ID } from '../firebase'
import { useStore } from '../store'
import { DOSSIE_VAZIO, camposDoDossie, lacunasDoDossie, problemaDoDossie } from '../lib/dossie'
import { hojeISO } from '../lib/format'

const ref = () => doc(db, 'users', USER_ID, 'config', 'dossie')

function Copiavel({ rotulo, valor }) {
  const [ok, setOk] = useState(false)
  useEffect(() => { if (!ok) return; const t = setTimeout(() => setOk(false), 1100); return () => clearTimeout(t) }, [ok])
  const copiar = async () => { try { await navigator.clipboard.writeText(valor); setOk(true) } catch { /* sem permissão */ } }
  return (
    <li className="dossie-campo">
      <span className="dossie-rot">{rotulo}</span>
      <span className="dossie-val">{valor}</span>
      <button className={`btn pequeno ${ok ? 'ok' : 'leve'}`} onClick={copiar} aria-label={`Copiar ${rotulo}`}>{ok ? 'Copiado' : 'Copiar'}</button>
    </li>
  )
}

export default function Dossie() {
  const { toast } = useStore()
  const confirmar = useConfirmar()
  const ficheiro = useRef(null)
  const [d, setD] = useState(undefined) // undefined: a ler · null: não existe · 'erro': não se conseguiu ler
  const [texto, setTexto] = useState('')
  const [edita, setEdita] = useState(false)
  const [erro, setErro] = useState('')
  const [novo, setNovo] = useState({ nome: '', email: '', notas: '' })

  const ler = () => {
    setD(undefined)
    return getDoc(ref()).then((r) => setD(r.exists() ? r.data() : null)).catch(() => setD('erro'))
  }
  useEffect(() => { ler() }, [])

  const dados = d && d !== 'erro' ? d : DOSSIE_VAZIO
  const campos = useMemo(() => camposDoDossie(dados), [dados])
  const lacunas = useMemo(() => lacunasDoDossie(dados), [dados])
  const seccoes = useMemo(() => { const m = new Map(); campos.forEach(([s, r, v]) => { if (!m.has(s)) m.set(s, []); m.get(s).push([r, v]) }); return [...m] }, [campos])

  const guardar = async (novoD) => {
    try { await setDoc(ref(), novoD); setD(novoD); toast('Dossiê guardado.'); return true } catch { toast('Não consegui guardar. Verifica a ligação.'); return false }
  }
  const aplicarJson = async () => {
    let p
    try { p = JSON.parse(texto) } catch { return setErro('Não consigo ler o texto: falta ou sobra uma vírgula, aspas ou uma chaveta.') }
    const problema = problemaDoDossie(p)
    if (problema) return setErro(problema)
    setErro('')
    if (await guardar(p)) setEdita(false)
  }
  const importar = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    let p
    try { p = JSON.parse(await f.text()) } catch { return toast('Esse ficheiro não é um dossiê em JSON.') }
    const problema = problemaDoDossie(p)
    if (problema) return toast(problema)
    if (d && !(await confirmar({ titulo: 'Substituir o dossiê?', texto: 'O que está guardado agora é trocado pelo que vem no ficheiro.', acao: 'Substituir', perigo: true }))) return
    guardar(p)
  }
  const tirarPortal = async (i) => {
    const p = dados.portais[i]
    if (await confirmar({ titulo: `Tirar «${p.nome}» da lista?`, texto: 'Só sai desta lista. A conta no portal continua a existir.', acao: 'Tirar', perigo: true })) guardar({ ...dados, portais: dados.portais.filter((_, j) => j !== i) })
  }
  const addPortal = async () => {
    if (!novo.nome.trim()) return
    const portais = [...(dados.portais || []), { nome: novo.nome.trim(), email: novo.email.trim() || dados.pessoal?.email, criada: hojeISO(), notas: novo.notas.trim() }]
    if (await guardar({ ...dados, portais })) setNovo({ nome: '', email: '', notas: '' })
  }
  const copiarTudo = async () => { try { await navigator.clipboard.writeText(JSON.stringify(dados, null, 2)); toast('Dossiê completo copiado (JSON).') } catch { toast('Não consegui copiar.') } }

  if (d === undefined) return <div className="pagina"><p className="sub">A carregar o dossiê…</p></div>

  const cabeca = <header className="topo-vista"><div><h1>Dossiê</h1><p className="sub">Os dados que os formulários pedem, escritos uma vez. Cada campo copia-se com um clique.</p></div></header>
  const escolher = <input ref={ficheiro} type="file" accept="application/json,.json" hidden onChange={importar} />
  const editor = edita && (
    <div className="dossie-edicao">
      <textarea className="nota-campo texto-longo" rows={18} value={texto} onChange={(e) => setTexto(e.target.value)} spellCheck={false} aria-label="Dossiê em JSON" />
      {erro && <p className="ad-acima" role="alert">{erro}</p>}
      <div className="def-acoes"><button className="btn primario" onClick={aplicarJson}>Guardar alterações</button><button className="btn leve" onClick={() => setEdita(false)}>Cancelar</button></div>
    </div>
  )
  const abrirEditor = () => { setTexto(JSON.stringify(dados, null, 2)); setErro(''); setEdita(true) }

  if (d === 'erro') return (
    <div className="pagina dossie">{cabeca}
      <Vazio icone="cloud" titulo="Não consegui ler o dossiê" texto="Pode ser a ligação, ou a sessão de admin terminada. Nada se perdeu.">
        <button className="btn primario" onClick={ler}>Tentar outra vez</button>
      </Vazio>
    </div>
  )
  if (d === null) return (
    <div className="pagina dossie">{cabeca}{escolher}
      {EM_TESTE && <p className="aviso">Estás no perfil de teste. Não ponhas aqui dados verdadeiros: esta conta não é privada.</p>}
      {!edita && (
        <Vazio icone="user" titulo="Ainda não há dossiê guardado" texto="Importa o ficheiro dossie.json, que está na pasta dados-privados do projeto, ou escreve um de raiz.">
          <button className="btn primario" onClick={() => ficheiro.current?.click()}>Importar ficheiro</button>
          <button className="btn leve" onClick={abrirEditor}>Escrever de raiz</button>
        </Vazio>
      )}
      {editor}
    </div>
  )

  return (
    <div className="pagina dossie">
      {cabeca}{escolher}
      {lacunas.length > 0 && <div className="aviso">Falta preencher: {lacunas.join(', ')}.</div>}

      <div className="def-acoes">
        <button className="btn" onClick={() => (edita ? setEdita(false) : abrirEditor())}>{edita ? 'Fechar edição' : 'Editar (JSON)'}</button>
        <button className="btn leve" onClick={() => ficheiro.current?.click()}>Importar ficheiro</button>
        <button className="btn leve" onClick={copiarTudo}>Copiar tudo</button>
      </div>

      {editor}

      {seccoes.map(([nome, lista]) => (
        <Seccao key={nome} titulo={nome}>
          <ul className="dossie-lista">{lista.map(([r, v]) => <Copiavel key={r + v} rotulo={r} valor={v} />)}</ul>
        </Seccao>
      ))}

      <Seccao titulo="Portais com conta" sub="Só guardamos onde já existe conta e com que email. Nunca guardes palavras-passe aqui.">
        {!(dados.portais || []).length && <p className="nota-peq">Ainda não há portais na lista.</p>}
        <ul className="dossie-lista">
          {(dados.portais || []).map((p, i) => (
            <li key={i} className="dossie-campo">
              <span className="dossie-rot">{p.nome}</span>
              <span className="dossie-val">{[p.email, p.criada, p.notas].filter(Boolean).join(' · ')}</span>
              <button className="btn pequeno leve" onClick={() => tirarPortal(i)} aria-label={`Tirar ${p.nome} da lista`}><Icon nome="x" tam={14} /> Tirar</button>
            </li>
          ))}
        </ul>
        <div className="dossie-novo">
          <input className="nota-campo" placeholder="Portal (ex.: Santander)" value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} aria-label="Nome do portal" />
          <input className="nota-campo" placeholder="Email usado (opcional)" value={novo.email} onChange={(e) => setNovo({ ...novo, email: e.target.value })} aria-label="Email" />
          <input className="nota-campo" placeholder="Notas" value={novo.notas} onChange={(e) => setNovo({ ...novo, notas: e.target.value })} aria-label="Notas" />
          <button className="btn pequeno primario" onClick={addPortal} disabled={!novo.nome.trim()}>Acrescentar</button>
        </div>
      </Seccao>
    </div>
  )
}
