import Icon from './Icons'
import Candidatura from './Candidatura'
import { Anel, CatTag, ChanceTag, Monograma, Pontos } from './Pecas'
import { estiloEmpresa } from '../lib/marca'
import { useStore } from '../store'
import { ADMIN } from '../firebase'
import { t } from '../lib/papel'
import { PESOS, TAXAS_BASE } from '../lib/model'
import { diasAte, estaAberta, fmtEuro, fmtPct, prazoLegivel, prazoPassou, sabido } from '../lib/format'
import { enderecoDaVaga } from '../nav'

const Linha = ({ k, children }) => (children ? (
  <div className="linha-det"><dt>{k}</dt><dd>{children}</dd></div>
) : null)

export const temLink = (v) => /^https?:\/\//i.test(v?.link || '')
const indicado = (t) => t && !/indicado/i.test(t)

/** Porque é que já não dá para concorrer, em palavras. */
function motivoFecho(v) {
  if (prazoPassou(v)) return `O prazo terminou a ${v.deadline.slice(0, 10)}. Confirma no site da empresa antes de gastares tempo com ela.`
  return `Estado: ${(v.estado || 'fechada').toLowerCase()}. Neste momento não aceita candidaturas.`
}

export default function Detalhe({ v, comCandidatura = true }) {
  const { toast } = useStore()
  const base = TAXAS_BASE.find(([n]) => n === v.dificuldade)?.[1]
  const partilhar = async () => {
    const url = enderecoDaVaga(v.id)
    const texto = `${v.empresa}: ${v.role}`
    // No telemóvel abre a folha de partilha do sistema; no computador copia o endereço.
    if (navigator.share && window.matchMedia?.('(pointer: coarse)').matches) {
      try { await navigator.share({ title: texto, url }); return } catch (e) { if (e?.name === 'AbortError') return }
    }
    try { await navigator.clipboard.writeText(url); toast('Ligação para esta vaga copiada.') } catch { toast('Não consegui copiar a ligação.') }
  }
  const mostrarCand = comCandidatura
  return (
    <div className="detalhe" style={estiloEmpresa(v.empresa)}>
      <div className="det-topo">
        <div>
          <div className="det-cats"><CatTag area={v.area} />{v.tipoEmpresa && <span className="cv-area">{v.tipoEmpresa}</span>}</div>
          <h3 className="det-empresa"><Monograma empresa={v.empresa} tam={40} />{v.empresa}</h3>
          <p className="cv-role">{v.role}</p>
          <p className="cv-meta">{[v.cidade, v.pais, indicado(v.modalidade) && v.modalidade].filter(Boolean).join(' · ')}</p>
        </div>
        <ChanceTag chance={v.chance} prob={v.pEfetiva ?? v.prob} />
      </div>

      {!estaAberta(v) && <p className="aviso">{motivoFecho(v)}</p>}
      {mostrarCand && <Candidatura v={v} />}
      {v.verificadaEm && (
        <p className={`selo-verif ${v.verificacao === 'ligação ok' ? 'ok' : v.verificacao === 'inconclusiva' ? 'inc' : 'mau'}`}>
          Ligação verificada a {v.verificadaEm.split('-').reverse().join('-')}: {v.verificacao}.{ADMIN && v.verificacaoNota ? ` ${v.verificacaoNota}.` : ''}
        </p>
      )}

      {v.descricao && <><h4>{t('O que vais fazer', 'O que a vaga envolve')}</h4><p>{v.descricao}</p></>}
      {v.requisitos && <><h4>O que pedem</h4><p>{v.requisitos}</p></>}

      <details className="colapsavel" open>
        <summary>Dados da vaga</summary>
      <dl className="det-grelha">
        <Linha k="Início e duração">{[sabido(v.inicio), sabido(v.duracao)].filter(Boolean).join(' · ')}</Linha>
        <Linha k="Prazo">{!indicado(v.deadline) ? 'Não indicado' : diasAte(v.deadline) == null ? v.deadline : `${v.deadline} (${diasAte(v.deadline) < 0 ? 'já passou' : prazoLegivel(v.deadline).toLowerCase()})`}</Linha>
        <Linha k="Línguas">{v.idiomas}</Linha>
        <Linha k="Elegibilidade">{v.elegibilidade}</Linha>
        <Linha k="Salário bruto">
          {indicado(v.salarioIndicado) ? `${v.salarioIndicado}. ` : ''}
          {v.salMin && v.salMax
            ? `Estimativa: ${fmtEuro(v.salMin)}${v.salMin === v.salMax ? '' : ` a ${fmtEuro(v.salMax)}`} brutos por mês (antes de impostos e descontos). ${v.fonteSalario || ''}`
            : indicado(v.salarioIndicado) ? v.fonteSalario : 'Não indicado, e sem estimativa.'}
        </Linha>
        <Linha k="Dificuldade">{v.dificuldade}</Linha>
        <Linha k="Interesse"><Pontos valor={v.fit} /></Linha>
        <Linha k="Estado">{v.estado}</Linha>
      </dl>
      </details>

      <details className="colapsavel">
        <summary>Como se chegou à probabilidade</summary>
      <div className="match-det">
        <Anel valor={v.match} tam={92} cor="var(--tinta)"><b>{Math.round(v.match)}</b><small>match</small></Anel>
        <ul>
          {PESOS.map((p) => (
            <li key={p.chave} title={p.texto}>
              <span>{p.nome} <em>{Math.round(p.peso * 100)}%</em></span>
              <div className="barra"><i style={{ width: `${(v[p.chave] ?? 0) * 100}%` }} /></div>
            </li>
          ))}
        </ul>
      </div>
      <p className="nota-peq">
        Taxa base da dificuldade «{v.dificuldade}»: {fmtPct(base)}. Ajustada pelo match ({Math.round(v.match)}/100) dá {fmtPct(v.prob)}.
        É uma estimativa para comparar vagas, não uma estatística oficial.
      </p>

      </details>

      {v.porque && (<><h4>{t('Porque encaixa (ou não) no teu CV', 'Porque encaixa (ou não) no CV dela')}</h4><p>{v.porque}</p></>)}
      {v.notas && (<><h4>Atenção</h4><p>{v.notas}</p></>)}

      <div className="det-rodape">
        {temLink(v) && !mostrarCand && <a className="btn" href={v.link} target="_blank" rel="noopener noreferrer"><Icon nome="link" tam={16} /> Abrir a vaga</a>}
        <button className="btn leve" onClick={partilhar}><Icon nome="partilhar" tam={16} /> Partilhar</button>
        <span className="nota-peq">{temLink(v) ? [v.tipoLink, v.qualidade && `Informação: ${v.qualidade.toLowerCase()}`].filter(Boolean).join('. ') : 'Sem ligação direta: procura a função no site da empresa'}.</span>
      </div>
    </div>
  )
}
