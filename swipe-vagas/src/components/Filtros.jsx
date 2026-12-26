import Folha from './Folha'
import { Segmentos } from './Pecas'
import { FAMILIAS } from '../lib/model'
import { ORDENS } from '../lib/filtros'

/** `total` é o número de vagas que o botão promete mostrar, já com estes filtros. */
export default function Filtros({ aberta, onFechar, f, setF, paises, total, onLimpar }) {
  const set = (k, v) => setF({ ...f, [k]: v })
  const zona = f.pais === 'todos' || f.pais === 'Portugal' ? f.pais : 'Estrangeiro'
  return (
    <Folha aberta={aberta} onFechar={onFechar} titulo="Filtros" largura={520}>
      <div className="filtros">
        <h3>Filtros</h3>
        <div className="campo-f"><span id="f-onde">Onde</span>
          <Segmentos rotulo="Onde" valor={zona} onChange={(v) => set('pais', v)} opcoes={[['todos', 'Todas'], ['Portugal', 'Portugal'], ['Estrangeiro', 'Estrangeiro']]} />
        </div>
        {zona === 'Estrangeiro' && (
          <label>País
            <select value={f.pais} onChange={(e) => set('pais', e.target.value)}>
              <option value="Estrangeiro">Todos fora de Portugal</option>
              {paises.filter((p) => p !== 'Portugal').map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
        )}
        <label>Área
          <select value={f.familia} onChange={(e) => set('familia', e.target.value)}>
            <option value="todas">Todas</option>
            {FAMILIAS.map(([n]) => <option key={n}>{n}</option>)}
          </select>
        </label>
        <label>Avaliação do modelo
          <select value={f.veredicto} onChange={(e) => set('veredicto', e.target.value)}>
            <option value="todos">Todas</option>
            <option value="Prioridade">Prioridade</option>
            <option value="Candidatar (reach)">Vale a tentativa, mas é difícil</option>
            <option value="Reserva">Reserva</option>
          </select>
        </label>
        <label>Ordenar por
          <select value={f.ordem} onChange={(e) => set('ordem', e.target.value)}>
            {ORDENS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
          </select>
        </label>
        <label className="interruptor">
          <input type="checkbox" checked={f.incluirInativas} onChange={(e) => set('incluirInativas', e.target.checked)} />
          <span>Incluir vagas fechadas, por abrir ou com o prazo passado</span>
        </label>
        <div className="filtros-rodape">
          <button className="btn" onClick={onLimpar}>Limpar</button>
          <button className="btn primario" onClick={onFechar}>{total === 0 ? 'Nenhuma vaga assim' : `Ver ${total} ${total === 1 ? 'vaga' : 'vagas'}`}</button>
        </div>
      </div>
    </Folha>
  )
}
