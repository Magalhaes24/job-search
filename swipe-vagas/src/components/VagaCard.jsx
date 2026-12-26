import { Anel, CatTag, ChanceTag, Monograma, Pontos } from './Pecas'
import { estiloEmpresa, iniciais } from '../lib/marca'
import { fmtEuro, fmtPct, prazoLegivel, sabido } from '../lib/format'

const abrev = (m) => sabido(m).replace(/\s*\(.*\)/, '')

export default function VagaCard({ v }) {
  const prazo = prazoLegivel(v.deadline)
  return (
    <div className="carta-vaga" style={estiloEmpresa(v.empresa)} data-ini={iniciais(v.empresa).letra}>
      <div className="cv-topo">
        <CatTag area={v.area} />
        <ChanceTag chance={v.chance} prob={v.pEfetiva ?? v.prob} />
      </div>
      <div className="cv-marca"><Monograma empresa={v.empresa} tam={44} /><h3 className="cv-empresa">{v.empresa}</h3></div>
      <p className="cv-role">{v.role}</p>
      <p className="cv-meta">
        {[v.cidade, v.pais !== 'Portugal' ? v.pais : null, abrev(v.modalidade), sabido(v.inicio)].filter(Boolean).join(' · ')}
      </p>

      <div className="cv-numeros">
        <div>
          <Anel valor={v.match} tam={74} grosso={8} cor={v.match >= 70 ? 'var(--verde)' : v.match >= 50 ? 'var(--ambar)' : 'var(--cinza)'} legenda="Match com o CV">
            <b>{Math.round(v.match)}</b>
          </Anel>
          <small>Match com o CV</small>
        </div>
        <div className="cv-grande">
          <b>{fmtPct(v.pEfetiva ?? v.prob)}</b>
          <small>Probabilidade de seres aceite</small>
        </div>
      </div>

      <p className="cv-resumo">{v.resumo}</p>
      {v.porque && <p className="cv-porque">{v.porque}</p>}
      {v.motivoOrdem && <p className="cv-porque"><i>{v.motivoOrdem}</i></p>}

      <dl className="cv-grelha">
        <div><dt>Salário bruto</dt><dd>{v.salMed ? `~${fmtEuro(v.salMed)}/mês` : '—'}</dd></div>
        <div><dt>Prazo</dt><dd>{prazo}</dd></div>
        <div><dt>Dificuldade</dt><dd>{v.dificuldade}</dd></div>
        <div><dt>Interesse</dt><dd><Pontos valor={v.fit} /></dd></div>
      </dl>
    </div>
  )
}
