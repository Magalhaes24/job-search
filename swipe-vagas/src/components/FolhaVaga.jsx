import { motion, useMotionValue, useTransform } from 'framer-motion'
import Detalhe from './Detalhe'
import Folha from './Folha'
import Icon from './Icons'
import { useStore } from '../store'
import { ADMIN } from '../firebase'

/** Dentro dos detalhes também se decide a deslizar: direita é gosto, esquerda é passo. */
function Deslizar({ onGosto, onPasso, children }) {
  const x = useMotionValue(0)
  const gosto = useTransform(x, [20, 110], [0, 1])
  const passo = useTransform(x, [-110, -20], [1, 0])
  return (
    <div className="deslizar">
      <motion.div className="deslizar-selo like" style={{ opacity: gosto }} aria-hidden="true">Gosto</motion.div>
      <motion.div className="deslizar-selo pass" style={{ opacity: passo }} aria-hidden="true">Passo</motion.div>
      <motion.div
        style={{ x }} drag="x" dragDirectionLock dragConstraints={{ left: 0, right: 0 }} dragElastic={0.4} dragSnapToOrigin
        onDragEnd={(_, i) => { if (i.offset.x > 110 || i.velocity.x > 700) onGosto(); else if (i.offset.x < -110 || i.velocity.x < -700) onPasso() }}
      >
        {children}
      </motion.div>
    </div>
  )
}

/** Botão de estrela: marca ou desmarca uma vaga de que se gostou como prioridade. */
export function BotaoPrioridade({ v, className = 'btn', compacto = false }) {
  const { s, decidir } = useStore()
  const on = !!s.decisoes[v.id]?.star
  return (
    <button className={`${className} ${on ? 'com-estrela' : ''}`} aria-pressed={on} aria-label={compacto ? `Prioridade: ${v.empresa}` : undefined} title={on ? 'Tirar prioridade' : 'Marcar como prioridade'}
      onClick={(e) => { e.stopPropagation(); decidir(v.id, 'like', { star: !on, avisar: true }) }}>
      <Icon nome="star" tam={compacto ? 18 : 16} preencher={on} cor={on ? 'var(--ambar)' : undefined} />{!compacto && (on ? ' É prioridade' : ' Prioridade')}
    </button>
  )
}

/**
 * Detalhe de uma vaga numa folha, sempre com a decisão à mão. A mesma peça serve o baralho, o histórico e a lista de vagas.
 * `noBaralho`: decidir fecha a folha e passa à vaga seguinte.
 */
export default function FolhaVaga({ id, onFechar, noBaralho = false }) {
  const { s, vagasPorId, decidir } = useStore()
  const v = id != null ? vagasPorId[id] : null
  const d = v ? s.decisoes[v.id] : null
  const estado = d?.estado === 'like' || d?.estado === 'pass' ? d.estado : null
  const decide = (escolha, op = {}) => {
    decidir(v.id, escolha, { avisar: !noBaralho || !!estado, ...op })
    if (noBaralho) onFechar()
  }
  const corpo = v && <Detalhe v={v} comCandidatura={ADMIN || (!noBaralho && (estado === 'like' || !!s.candidaturas[v.id]))} />
  return (
    <Folha aberta={!!v} onFechar={onFechar} titulo={v ? `${v.empresa}: ${v.role}` : 'Detalhe da vaga'}>
      {v && (
        <>
          {ADMIN || estado ? corpo : <Deslizar onGosto={() => decide('like')} onPasso={() => decide('pass')}>{corpo}</Deslizar>}
          {/* As decisões são da Chancha: o admin vê a vaga e trata da candidatura, mas não decide por ela. */}
          {ADMIN ? null : estado === 'like' ? (
            <div className="det-decisao">
              <button className="btn" onClick={() => decide('pass')}><Icon nome="x" tam={16} /> Afinal, passo</button>
              <BotaoPrioridade v={v} />
            </div>
          ) : estado === 'pass' ? (
            <div className="det-decisao">
              <button className="btn" onClick={() => decide('none')}>Voltar ao baralho</button>
              <button className="btn primario" onClick={() => decide('like')}><Icon nome="check" tam={16} /> Afinal, gosto</button>
            </div>
          ) : (
            <div className="det-decisao tres">
              <button className="btn" onClick={() => decide('pass')}><Icon nome="x" tam={16} /> Passo</button>
              <button className="btn" onClick={() => decide('like', { star: true })}><Icon nome="star" tam={16} /> Prioridade</button>
              <button className="btn primario" onClick={() => decide('like')}><Icon nome="check" tam={16} /> Gosto</button>
            </div>
          )}
        </>
      )}
    </Folha>
  )
}
