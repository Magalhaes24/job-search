// Cliente mínimo do Ollama. Fala com o servidor do próprio computador (por omissão http://localhost:11434),
// que encaminha os modelos «:cloud» para a nuvem do Ollama com a sessão de `ollama signin`.
// Nenhuma chave de API fica no código do site.

const CHAVE_URL = 'swipe-vagas:ollama-url'
export const urlOllama = () => {
  try { return localStorage.getItem(CHAVE_URL) || 'http://localhost:11434' } catch { return 'http://localhost:11434' }
}
export const definirUrlOllama = (u) => { try { localStorage.setItem(CHAVE_URL, u.replace(/\/+$/, '')) } catch { /* ok */ } }

export class ErroOllama extends Error {
  constructor(mensagem, codigo = 'erro', modelo = null) { super(mensagem); this.codigo = codigo; this.modelo = modelo }
}

/** Interpreta a resposta de erro do Ollama e devolve um ErroOllama com um código útil. */
function erroDe(corpo, status, modelo) {
  const m = String(corpo?.error || corpo || `HTTP ${status}`)
  if (/not in the free plan|upgrade|subscription/i.test(m)) return new ErroOllama(`O modelo ${modelo} não está incluído no teu plano.`, 'plano', modelo)
  if (/not found|rolled out|not yet available/i.test(m)) return new ErroOllama(`O modelo ${modelo} não está disponível.`, 'modelo', modelo)
  if (/sign ?in|unauthorized|401/i.test(m)) return new ErroOllama('Falta iniciar sessão no Ollama (ollama signin).', 'login', modelo)
  return new ErroOllama(m, 'erro', modelo)
}

/** Verifica se o servidor responde. Devolve { ok, versao } ou { ok: false, motivo }. */
export async function estadoOllama(ms = 2500) {
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), ms)
  try {
    const r = await fetch(`${urlOllama()}/api/version`, { signal: ctl.signal })
    const j = await r.json()
    return { ok: true, versao: j.version }
  } catch (e) {
    return { ok: false, motivo: e?.name === 'AbortError' ? 'sem resposta' : 'bloqueado ou desligado' }
  } finally { clearTimeout(t) }
}

/**
 * Uma conversa com um modelo. Devolve o texto completo.
 *  - sistema: instruções; mensagem: pedido do utilizador.
 *  - json: pede resposta em JSON (e devolve o objeto já lido em `.json`).
 *  - onToken(textoAteAgora): chamado enquanto o texto chega.
 */
export async function conversar({ modelo, sistema, mensagem, json = false, temperatura = 0.6, maxTokens = 2500, onToken, signal }) {
  const corpo = {
    model: modelo,
    stream: true,
    messages: [...(sistema ? [{ role: 'system', content: sistema }] : []), { role: 'user', content: mensagem }],
    // Os modelos locais começam com um contexto curto: alarga-se para caberem os pedidos longos.
    options: { temperature: temperatura, num_predict: maxTokens, ...(/:cloud$/.test(modelo) ? {} : { num_ctx: 8192 }) },
    // O gpt-oss não desliga o raciocínio, só o reduz; os restantes respondem logo.
    think: /gpt-oss/i.test(modelo) ? 'low' : false,
  }
  if (json) corpo.format = 'json'
  let r
  try {
    r = await fetch(`${urlOllama()}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo), signal })
  } catch (e) {
    if (e?.name === 'AbortError') throw e
    throw new ErroOllama('Não consegui falar com o Ollama. Confirma que a aplicação está aberta.', 'ligacao', modelo)
  }
  if (!r.ok) {
    let c = null
    try { c = await r.json() } catch { /* ok */ }
    throw erroDe(c, r.status, modelo)
  }
  const leitor = r.body.getReader()
  const dec = new TextDecoder()
  let resto = ''
  let texto = ''
  for (;;) {
    const { done, value } = await leitor.read()
    if (done) break
    resto += dec.decode(value, { stream: true })
    const linhas = resto.split('\n')
    resto = linhas.pop()
    for (const l of linhas) {
      if (!l.trim()) continue
      let o
      try { o = JSON.parse(l) } catch { continue }
      if (o.error) throw erroDe(o, 200, modelo)
      if (o.message?.content) { texto += o.message.content; onToken?.(texto) }
    }
  }
  texto = texto.trim()
  if (!texto) throw new ErroOllama(`O modelo ${modelo} não devolveu texto.`, 'vazio', modelo)
  if (!json) return { texto }
  try { return { texto, json: lerJson(texto) } } catch { throw new ErroOllama(`O modelo ${modelo} não devolveu JSON válido.`, 'json', modelo) }
}

/** Lê JSON mesmo que venha dentro de um bloco de código ou com texto à volta. */
export function lerJson(t) {
  const limpo = t.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim()
  try { return JSON.parse(limpo) } catch { /* tenta extrair */ }
  const a = limpo.indexOf('{'), b = limpo.lastIndexOf('}')
  if (a >= 0 && b > a) return JSON.parse(limpo.slice(a, b + 1))
  throw new Error('json inválido')
}

/** Tenta cada modelo da lista até um funcionar. Devolve também qual foi usado e o que falhou. */
export async function conversarComReserva(modelos, opcoes) {
  const falhas = []
  for (const modelo of modelos) {
    try {
      const r = await conversar({ ...opcoes, modelo })
      return { ...r, modelo, falhas }
    } catch (e) {
      if (e?.name === 'AbortError') throw e
      falhas.push(`${modelo}: ${e.message}`)
      if (e.codigo === 'ligacao' || e.codigo === 'login') throw e
    }
  }
  throw new ErroOllama(`Nenhum modelo respondeu. ${falhas.join(' | ')}`, 'todos')
}
