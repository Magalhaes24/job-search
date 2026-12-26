import { forwardRef, useImperativeHandle, useLayoutEffect, useRef } from 'react'
import { animate, motion, useAnimation, useMotionValue, useTransform } from 'framer-motion'
import VagaCard from './VagaCard'

const LIMIAR = 110

const Carta = forwardRef(function Carta({ v, onDecidir, onDetalhes, dist }, ref) {
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const rodar = useTransform(x, [-300, 0, 300], [-14, 0, 14])
  const escala = useTransform([x, y], ([a, b]) => 1 + Math.min(Math.hypot(a, b) / 1400, 0.05))
  const gosto = useTransform(x, [20, LIMIAR], [0, 1])
  const passo = useTransform(x, [-LIMIAR, -20], [1, 0])
  const prio = useTransform(y, [-LIMIAR, -20], [1, 0])
  const controls = useAnimation()
  // Um arrasto (mesmo curto, no telemóvel) nunca deve abrir os detalhes: só um toque limpo o faz.
  const ultimoGesto = useRef(0)
  // Uma carta só sai uma vez: dois cliques seguidos decidiam a mesma vaga duas vezes.
  const aSair = useRef(false)

  const sair = async (dir) => {
    if (aSair.current) return
    aSair.current = true
    ultimoGesto.current = Date.now()
    const alvo = dir === 'like' ? { x: 700, y: 40 } : dir === 'pass' ? { x: -700, y: 40 } : { x: 0, y: -800 }
    animate(dist, 1, { type: 'spring', stiffness: 400, damping: 36 })
    await controls.start({ ...alvo, opacity: 0, transition: { duration: 0.28, ease: [0.4, 0, 0.8, 0.4] } })
    onDecidir(dir)
  }
  useImperativeHandle(ref, () => ({
    like: () => sair('like'),
    pass: () => sair('pass'),
    star: () => sair('star'),
  }))

  return (
    <motion.div
      className="deck-carta topo"
      style={{ x, y, rotate: rodar, scale: escala }}
      animate={controls}
      drag
      dragSnapToOrigin
      dragElastic={0.9}
      whileTap={{ cursor: 'grabbing' }}
      onDragStart={() => { ultimoGesto.current = Date.now() }}
      onDrag={(_, i) => { ultimoGesto.current = Date.now(); dist.set(Math.min(1, Math.hypot(i.offset.x, i.offset.y) / LIMIAR)) }}
      onDragEnd={(_, i) => {
        ultimoGesto.current = Date.now()
        if (aSair.current) return
        if (i.offset.y < -LIMIAR && Math.abs(i.offset.x) < 120) return sair('star')
        if (i.offset.x > LIMIAR || i.velocity.x > 700) return sair('like')
        if (i.offset.x < -LIMIAR || i.velocity.x < -700) return sair('pass')
        animate(dist, 0, { type: 'spring', stiffness: 500, damping: 35 })
        animate(x, 0, { type: 'spring', stiffness: 500, damping: 35 })
        animate(y, 0, { type: 'spring', stiffness: 500, damping: 35 })
      }}
      onTap={() => { if (!aSair.current && Date.now() - ultimoGesto.current > 350) onDetalhes() }}
    >
      <VagaCard v={v} />
      <motion.div className="lavagem like" style={{ opacity: gosto }} />
      <motion.div className="lavagem pass" style={{ opacity: passo }} />
      <motion.div className="selo like" style={{ opacity: gosto }}>Gosto</motion.div>
      <motion.div className="selo pass" style={{ opacity: passo }}>Passo</motion.div>
      <motion.div className="selo prio" style={{ opacity: prio }}>Prioridade</motion.div>
    </motion.div>
  )
})

export default forwardRef(function Deck({ fila, onDecidir, onDetalhes }, ref) {
  const [a, b, c] = fila
  const dist = useMotionValue(0)
  useLayoutEffect(() => { dist.set(0) }, [a?.id, dist])
  const s2 = useTransform(dist, [0, 1], [0.955, 1])
  const y2 = useTransform(dist, [0, 1], [14, 0])
  const o2 = useTransform(dist, [0, 1], [0.9, 1])
  const s3 = useTransform(dist, [0, 1], [0.91, 0.955])
  const y3 = useTransform(dist, [0, 1], [28, 14])
  const o3 = useTransform(dist, [0, 1], [0.6, 0.9])
  return (
    <div className="deck">
      {c && <motion.div className="deck-carta fundo f3" style={{ scale: s3, y: y3, opacity: o3 }}><VagaCard v={c} /></motion.div>}
      {b && <motion.div className="deck-carta fundo f2" style={{ scale: s2, y: y2, opacity: o2 }}><VagaCard v={b} /></motion.div>}
      {a && <Carta key={a.id} ref={ref} dist={dist} v={a} onDecidir={(d) => onDecidir(a, d)} onDetalhes={() => onDetalhes(a)} />}
    </div>
  )
})
