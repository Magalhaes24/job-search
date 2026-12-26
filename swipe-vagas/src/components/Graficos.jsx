import { useState } from 'react'

export function Rosca({ dados, tam = 180, centro }) {
  const total = dados.reduce((a, d) => a + d.valor, 0) || 1
  const r = tam / 2 - 14
  const c = 2 * Math.PI * r
  let acc = 0
  return (
    <div className="rosca">
      <svg width={tam} height={tam} viewBox={`0 0 ${tam} ${tam}`} role="img" aria-label={dados.map((d) => `${d.nome}: ${d.valor}`).join('; ')}>
        <circle cx={tam / 2} cy={tam / 2} r={r} fill="none" stroke="var(--linha)" strokeWidth="18" />
        {dados.map((d) => {
          const f = d.valor / total
          const el = (
            <circle key={d.nome} cx={tam / 2} cy={tam / 2} r={r} fill="none" stroke={d.cor} strokeWidth="18"
              strokeDasharray={`${Math.max(0, f * c - 2)} ${c}`} strokeDashoffset={-acc * c}
              transform={`rotate(-90 ${tam / 2} ${tam / 2})`} />
          )
          acc += f
          return el
        })}
      </svg>
      <div className="rosca-centro">{centro}</div>
      <ul className="legenda">
        {dados.map((d) => (
          <li key={d.nome}><i style={{ background: d.cor }} />{d.nome}<b>{d.valor}</b></li>
        ))}
      </ul>
    </div>
  )
}

export function BarrasH({ dados, formato = (v) => v, max, destaque }) {
  const m = max ?? Math.max(...dados.map((d) => d.valor), 1)
  return (
    <ul className="barras-h">
      {dados.map((d, i) => (
        <li key={`${d.nome}-${i}`} className={destaque === d.nome ? 'dest' : ''}>
          <span className="bh-nome" title={d.nome}>{d.nome}</span>
          <div className="bh-pista" role="presentation"><i style={{ width: `${(d.valor / m) * 100}%`, ...(d.cor ? { background: d.cor } : {}) }} /></div>
          <b>{formato(d.valor)}</b>
        </li>
      ))}
    </ul>
  )
}

const fmtP = (p) => `${(p * 100).toFixed(1).replace('.', ',')}%`

/** Forma por chance, para não depender só da cor: círculo (boa), losango (média), quadrado (baixa). */
function Marca({ cx, cy, r, chance, ...resto }) {
  const cor = { Boa: 'var(--verde)', Média: 'var(--ambar)', Baixa: 'var(--cinza)' }[chance] || 'var(--cinza)'
  const p = { fill: cor, fillOpacity: '.8', stroke: 'var(--cartao)', strokeWidth: 1, ...resto }
  if (chance === 'Média') return <rect x={cx - r} y={cy - r} width={r * 2} height={r * 2} transform={`rotate(45 ${cx} ${cy})`} {...p} />
  if (chance === 'Baixa') return <rect x={cx - r} y={cy - r} width={r * 2} height={r * 2} rx="1.5" {...p} />
  return <circle cx={cx} cy={cy} r={r + 0.5} {...p} />
}

export function Dispersao({ pontos }) {
  const [h, setH] = useState(null)
  const [tabela, setTabela] = useState(false)
  const W = 640, H = 300, L = 44, B = 34, T = 12, R = 12
  const ymin = Math.log(0.005), ymax = Math.log(0.5)
  const X = (m) => L + (m / 100) * (W - L - R)
  const Y = (p) => T + (1 - (Math.log(Math.max(p, 0.005)) - ymin) / (ymax - ymin)) * (H - T - B)
  const ordenados = [...pontos].sort((a, b) => b.prob - a.prob)
  return (
    <div className="dispersao">
      <div className="disp-topo">
        <ul className="disp-legenda" aria-label="Legenda">
          <li><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="5" fill="var(--verde)" /></svg>Chance boa</li>
          <li><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="2" y="2" width="8" height="8" transform="rotate(45 6 6)" fill="var(--ambar)" /></svg>Média</li>
          <li><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="1.5" y="1.5" width="9" height="9" rx="1.5" fill="var(--cinza)" /></svg>Baixa</li>
        </ul>
        <button className="btn leve pequeno" onClick={() => setTabela(!tabela)} aria-pressed={tabela}>{tabela ? 'Ver gráfico' : 'Ver como tabela'}</button>
      </div>
      {tabela ? (
        <div className="rolagem-tab">
          <table className="tbl">
            <thead><tr><th>Empresa</th><th>Match</th><th>Probabilidade</th><th>Chance</th></tr></thead>
            <tbody>{ordenados.map((p) => <tr key={p.id}><td>{p.empresa}<small className="tbl-sub">{p.role}</small></td><td>{Math.round(p.match)}</td><td>{fmtP(p.prob)}</td><td>{p.chance}</td></tr>)}</tbody>
          </table>
        </div>
      ) : (
        <>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Match contra probabilidade. Há uma tabela equivalente no botão acima.">
            {[0.01, 0.03, 0.1, 0.3].map((p) => (
              <g key={p}>
                <line x1={L} x2={W - R} y1={Y(p)} y2={Y(p)} stroke="var(--linha)" />
                <text x={L - 8} y={Y(p) + 4} textAnchor="end" className="eixo">{Math.round(p * 100)}%</text>
              </g>
            ))}
            {[0, 25, 50, 75, 100].map((m) => (
              <text key={m} x={X(m)} y={H - 12} textAnchor="middle" className="eixo">{m}</text>
            ))}
            <text x={W / 2} y={H} textAnchor="middle" className="eixo">Match com o CV (0 a 100)</text>
            {pontos.map((p) => (
              <Marca key={p.id} cx={X(p.match)} cy={Y(p.prob)} r={h?.id === p.id ? 8 : 5.5} chance={p.chance}
                onMouseEnter={() => setH(p)} onMouseLeave={() => setH(null)} onClick={() => setH(p)} onFocus={() => setH(p)} tabIndex={0}
                aria-label={`${p.empresa}: match ${Math.round(p.match)}, probabilidade ${fmtP(p.prob)}, chance ${p.chance}`} className="ponto-disp" style={{ cursor: 'pointer' }} />
            ))}
          </svg>
          <div className="tip" aria-live="polite">{h ? <><b>{h.empresa}</b> · {h.role}<br />Match {Math.round(h.match)} · probabilidade {fmtP(h.prob)}</> : 'Passa o rato (ou toca) num ponto para ver a vaga.'}</div>
        </>
      )}
    </div>
  )
}

export function Curva({ series, marca, xmax }) {
  const W = 640, H = 260, L = 44, B = 32, T = 12, R = 16
  const X = (n) => L + (n / xmax) * (W - L - R)
  const Y = (p) => T + (1 - p) * (H - T - B)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="curva" role="img" aria-label="Probabilidade de pelo menos uma oferta">
      {[0, 0.25, 0.5, 0.75, 1].map((p) => (
        <g key={p}><line x1={L} x2={W - R} y1={Y(p)} y2={Y(p)} stroke="var(--linha)" /><text x={L - 8} y={Y(p) + 4} textAnchor="end" className="eixo">{Math.round(p * 100)}%</text></g>
      ))}
      {Array.from({ length: Math.floor(xmax / (xmax < 10 ? 1 : 5)) + 1 }, (_, i) => i * (xmax < 10 ? 1 : 5)).map((n) => (
        <text key={n} x={X(n)} y={H - 12} textAnchor="middle" className="eixo">{n}</text>
      ))}
      <text x={W / 2} y={H} textAnchor="middle" className="eixo">Número de candidaturas</text>
      {series.map((s) => (
        <path key={s.nome} d={s.pontos.map(([n, p], i) => `${i ? 'L' : 'M'}${X(n).toFixed(1)} ${Y(p).toFixed(1)}`).join(' ')}
          fill="none" stroke={s.cor} strokeWidth={s.grosso || 2} strokeDasharray={s.tracejado ? '5 5' : undefined} strokeLinecap="round" />
      ))}
      {marca && (
        <g>
          <line x1={X(marca.n)} x2={X(marca.n)} y1={T} y2={H - B} stroke="var(--tinta)" strokeDasharray="3 4" opacity=".4" />
          <circle cx={X(marca.n)} cy={Y(marca.p)} r="6" fill="var(--tinta)" />
        </g>
      )}
    </svg>
  )
}
