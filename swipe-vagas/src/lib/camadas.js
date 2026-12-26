// Folhas e diálogos abertos, do primeiro para o último. Serve três coisas:
//  - o botão «Voltar» do telemóvel (e do browser) fecha a folha de cima, em vez de sair do site;
//  - a tecla Escape só fecha a camada de cima;
//  - os atalhos de teclado do ecrã por baixo ficam calados enquanto houver uma camada aberta.
// Cada camada aberta corresponde a uma entrada no histórico do browser (history.state.camadas).

const pilha = []
let proximo = 1
let agendado = null

const profundidade = () => window.history.state?.camadas ?? 0

// Acerta o histórico com o número de camadas abertas. Fica para o fim do ciclo, para uma troca
// (fechar uma e abrir outra no mesmo clique) não andar para trás e para a frente.
function acertar() {
  clearTimeout(agendado)
  agendado = setTimeout(() => {
    const p = profundidade()
    if (pilha.length > p) for (let i = p + 1; i <= pilha.length; i++) window.history.pushState({ ...window.history.state, camadas: i }, '')
    else if (pilha.length < p) window.history.go(pilha.length - p)
  }, 0)
}

/** Regista uma camada aberta. `fechar` é chamada quando se anda para trás. Devolve a função que a retira. */
export function abrirCamada(fechar) {
  const camada = { id: proximo++, fechar }
  pilha.push(camada)
  document.body.style.overflow = 'hidden'
  acertar()
  return () => {
    const i = pilha.indexOf(camada)
    if (i >= 0) pilha.splice(i, 1)
    if (!pilha.length) document.body.style.overflow = ''
    acertar()
  }
}

export const haCamadas = () => pilha.length > 0
export const camadaDeCima = (fechar) => pilha[pilha.length - 1]?.fechar === fechar

/** O browser andou no histórico: fecha as camadas a mais. Devolve true se havia alguma para fechar. */
export function aoVoltar() {
  const p = profundidade()
  if (pilha.length > p) {
    pilha.slice(p).reverse().forEach((c) => c.fechar())
    return true
  }
  // Entrada antiga de uma folha que já não existe (por exemplo, com «Avançar»): passa à frente dela.
  if (pilha.length < p) acertar()
  return false
}
