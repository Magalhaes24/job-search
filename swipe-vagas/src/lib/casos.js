// Casos práticos para treinar entrevistas. São gerados por código, não por modelos de linguagem:
// os números são escolhidos aqui e todas as contas são feitas aqui, por isso a solução está sempre certa.
// Os dados são fictícios e dizem-no. A escolha do tipo de caso depende da área da vaga.

const fmt = (n, d = 1) => Number(n).toLocaleString('pt-PT', { minimumFractionDigits: 0, maximumFractionDigits: d })
const M = (n, d = 1) => `${fmt(n, d)} M€`
const pct = (n, d = 1) => `${fmt(n, d)} %`

/** Gerador pseudoaleatório com semente: a mesma vaga dá sempre o mesmo caso, e vagas diferentes dão casos diferentes. */
function gerador(semente) {
  let a = [...String(semente)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 2166136261) || 1
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const escolher = (rnd, lista) => lista[Math.floor(rnd() * lista.length)]

const NOMES = ['Alfa Software', 'Norte Pagamentos', 'Atlântica Logística', 'Duriense Foods', 'Tejo Saúde Digital', 'Minho Componentes', 'Lusa Energia Solar', 'Mondego Retail']

/* ---------------- 1. Avaliação por múltiplos de EBITDA ---------------- */
function multiplos(rnd, vaga) {
  const nome = escolher(rnd, NOMES)
  const ebitda = escolher(rnd, [8, 10, 12, 15, 20])
  const mults = [escolher(rnd, [6, 7]), escolher(rnd, [8, 9]), escolher(rnd, [10, 11])]
  const media = mults.reduce((x, y) => x + y, 0) / 3
  const divida = ebitda * escolher(rnd, [1, 2, 3])
  const caixa = ebitda * escolher(rnd, [0.5, 1])
  const ev = ebitda * media
  const eq = ev - divida + caixa
  const evMin = ebitda * mults[0], evMax = ebitda * mults[2]
  const pedido = Math.round(eq * escolher(rnd, [1.1, 1.2, 0.9]))
  const premio = (pedido / eq - 1) * 100
  return {
    titulo: `Avaliar a ${nome} por múltiplos de EBITDA`, tipo: 'Avaliação por múltiplos', duracao_minutos: 20,
    enunciado: `O fundo para o qual trabalhas analisa a compra de 100 % da ${nome}, uma empresa privada. O vendedor pede ${M(pedido, 0)} pelo capital (equity). Tens três empresas comparáveis cotadas e os dados da ${nome}. Estima o valor da empresa e diz se o preço pedido te parece razoável.`,
    dados: [
      { item: `EBITDA da ${nome} (último ano)`, valor: M(ebitda, 0) },
      { item: 'Dívida financeira bruta', valor: M(divida, 1) },
      { item: 'Caixa e equivalentes', valor: M(caixa, 1) },
      { item: 'EV/EBITDA das comparáveis A, B e C', valor: `${mults[0]}×, ${mults[1]}× e ${mults[2]}×` },
      { item: 'Preço pedido pelo capital', valor: M(pedido, 0) },
    ],
    perguntas: ['Qual é o EV implícito, com o múltiplo médio das comparáveis?', 'Qual é o valor do capital (equity), depois de passares do EV para o equity?', 'Qual é o intervalo de valor com o múltiplo mais baixo e o mais alto?', 'O preço pedido é razoável? Que prémio ou desconto implica?', 'Que três coisas confirmarias antes de aceitar estes múltiplos?'],
    estrutura_recomendada: ['Repetir os dados para confirmar que percebeste o problema', 'Calcular o múltiplo médio', 'Calcular o EV: EBITDA × múltiplo', 'Passar de EV para equity: EV menos dívida mais caixa', 'Dar o intervalo com o mínimo e o máximo', 'Comparar com o preço pedido e concluir'],
    solucao: [
      `Múltiplo médio = (${mults.join(' + ')}) ÷ 3 = ${fmt(media, 2)}×`,
      `EV = ${fmt(ebitda, 0)} × ${fmt(media, 2)} = ${M(ev, 1)}`,
      `Equity = EV − dívida + caixa = ${fmt(ev, 1)} − ${fmt(divida, 1)} + ${fmt(caixa, 1)} = ${M(eq, 1)}`,
      `Intervalo do EV = ${fmt(ebitda, 0)} × ${mults[0]} = ${M(evMin, 1)} até ${fmt(ebitda, 0)} × ${mults[2]} = ${M(evMax, 1)}; em equity, de ${M(evMin - divida + caixa, 1)} a ${M(evMax - divida + caixa, 1)}`,
      `Preço pedido ${M(pedido, 0)} contra equity estimado de ${M(eq, 1)}: ${premio >= 0 ? 'prémio' : 'desconto'} de ${pct(Math.abs(premio), 1)}`,
    ],
    resposta_final: `Com o múltiplo médio de ${fmt(media, 2)}×, o EV é de ${M(ev, 1)} e o equity de ${M(eq, 1)}. O intervalo vai de ${M(evMin - divida + caixa, 1)} a ${M(evMax - divida + caixa, 1)}. O preço pedido implica ${premio >= 0 ? 'um prémio' : 'um desconto'} de ${pct(Math.abs(premio), 1)} sobre o valor central, por isso ${premio > 10 ? 'só o aceitaria com argumentos fortes para crescimento ou sinergias' : premio < -10 ? 'parece atrativo, mas confirmaria porque o vendedor aceita menos' : 'está dentro do intervalo razoável'}.`,
    erros_comuns: ['Esquecer de passar de EV para equity (dívida e caixa)', 'Somar a dívida em vez de a subtrair', 'Usar o múltiplo de uma só comparável sem justificar', 'Dar um único número sem intervalo'],
    o_que_avaliam: ['Estruturar o raciocínio em voz alta', 'Rigor na passagem de EV para equity', 'Sentido crítico sobre as comparáveis'],
    variacao_dificil: `Se o EBITDA incluir ${M(ebitda * 0.1, 1)} de custos não recorrentes, como muda o valor?`,
  }
}

/* ---------------- 2. LBO simplificado ---------------- */
function lbo(rnd, vaga) {
  const nome = escolher(rnd, NOMES)
  const ebitda = escolher(rnd, [20, 25, 40, 50])
  const m = escolher(rnd, [8, 10])
  const ev = ebitda * m
  const dividaPct = escolher(rnd, [0.5, 0.6])
  const divida = ev * dividaPct
  const equity = ev - divida
  const ebitdaSaida = ebitda * escolher(rnd, [1.5, 1.6, 1.8])
  const amort = divida * escolher(rnd, [0.4, 0.5])
  const dividaSaida = divida - amort
  const evSaida = ebitdaSaida * m
  const equitySaida = evSaida - dividaSaida
  const moic = equitySaida / equity
  const irr = (Math.pow(moic, 1 / 5) - 1) * 100
  return {
    titulo: `Compra alavancada da ${nome} (LBO simplificado)`, tipo: 'LBO simplificado', duracao_minutos: 25,
    enunciado: `O fundo quer comprar a ${nome} e vendê-la ao fim de 5 anos. A compra é financiada em parte com dívida. Sem usar uma folha de cálculo, estima o retorno do fundo (múltiplo do capital investido e taxa de retorno anual) e explica o que mais pesa nesse retorno.`,
    dados: [
      { item: 'EBITDA à entrada', valor: M(ebitda, 0) },
      { item: 'Múltiplo de entrada (EV/EBITDA)', valor: `${m}×` },
      { item: 'Parte do EV financiada com dívida', valor: pct(dividaPct * 100, 0) },
      { item: 'EBITDA no ano 5', valor: M(ebitdaSaida, 1) },
      { item: 'Dívida amortizada até ao ano 5', valor: M(amort, 1) },
      { item: 'Múltiplo de saída', valor: `${m}× (igual ao de entrada)` },
    ],
    perguntas: ['Quanto capital próprio investe o fundo?', 'Qual é o equity à saída, ao fim de 5 anos?', 'Qual é o múltiplo do capital investido (MOIC)?', 'Qual é a taxa de retorno anual aproximada (TIR)?', 'De onde vem o retorno: crescimento do EBITDA, redução da dívida ou expansão do múltiplo?'],
    estrutura_recomendada: ['Calcular EV de entrada, dívida e equity', 'Calcular EV de saída e a dívida que resta', 'Equity à saída = EV de saída menos dívida', 'MOIC = equity à saída ÷ equity à entrada', 'TIR ≈ MOIC elevado a 1/5, menos 1', 'Decompor as fontes de retorno'],
    solucao: [
      `EV à entrada = ${fmt(ebitda, 0)} × ${m} = ${M(ev, 1)}`,
      `Dívida = ${pct(dividaPct * 100, 0)} × ${fmt(ev, 1)} = ${M(divida, 1)}; equity investido = ${fmt(ev, 1)} − ${fmt(divida, 1)} = ${M(equity, 1)}`,
      `EV à saída = ${fmt(ebitdaSaida, 1)} × ${m} = ${M(evSaida, 1)}`,
      `Dívida à saída = ${fmt(divida, 1)} − ${fmt(amort, 1)} = ${M(dividaSaida, 1)}`,
      `Equity à saída = ${fmt(evSaida, 1)} − ${fmt(dividaSaida, 1)} = ${M(equitySaida, 1)}`,
      `MOIC = ${fmt(equitySaida, 1)} ÷ ${fmt(equity, 1)} = ${fmt(moic, 2)}×`,
      `TIR ≈ ${fmt(moic, 2)}^(1/5) − 1 ≈ ${pct(irr, 1)} ao ano`,
    ],
    resposta_final: `O fundo investe ${M(equity, 1)} e recebe ${M(equitySaida, 1)} ao fim de 5 anos: um MOIC de ${fmt(moic, 2)}× e uma TIR de cerca de ${pct(irr, 0)} ao ano. Como o múltiplo de saída é igual ao de entrada, o retorno vem do crescimento do EBITDA (${M(ebitdaSaida - ebitda, 1)} a mais) e da dívida paga (${M(amort, 1)}), e não da expansão do múltiplo.`,
    erros_comuns: ['Calcular o retorno sobre o EV em vez de sobre o equity', 'Esquecer que a dívida amortizada aumenta o equity', 'Usar a TIR como o MOIC dividido por 5', 'Assumir expansão do múltiplo sem a justificar'],
    o_que_avaliam: ['Domínio da mecânica de um LBO', 'Cálculo mental organizado', 'Capacidade de decompor o retorno'],
    variacao_dificil: `E se o múltiplo de saída for ${m - 1}× em vez de ${m}×? O que acontece ao MOIC?`,
  }
}

/* ---------------- 3. Economia unitária (startups, fintech) ---------------- */
function unidade(rnd, vaga) {
  const nome = escolher(rnd, NOMES)
  const arpu = escolher(rnd, [50, 80, 100, 120])
  const margem = escolher(rnd, [0.7, 0.75, 0.8])
  const churn = escolher(rnd, [0.02, 0.025, 0.04, 0.05])
  const cac = escolher(rnd, [400, 600, 900, 1200])
  const lucroMes = arpu * margem
  const vida = 1 / churn
  const ltv = lucroMes * vida
  const rac = ltv / cac
  const payback = cac / lucroMes
  return {
    titulo: `Economia unitária da ${nome}`, tipo: 'Caso de negócio: economia unitária', duracao_minutos: 20,
    enunciado: `A ${nome} vende uma subscrição mensal a empresas. A equipa de crescimento quer gastar mais em marketing e pede-te que digas se cada cliente novo compensa o que custa a conquistar.`,
    dados: [
      { item: 'Receita mensal por cliente (ARPU)', valor: `${fmt(arpu, 0)} €` },
      { item: 'Margem bruta', valor: pct(margem * 100, 0) },
      { item: 'Taxa de saída mensal de clientes (churn)', valor: pct(churn * 100, 1) },
      { item: 'Custo de aquisição por cliente (CAC)', valor: `${fmt(cac, 0)} €` },
    ],
    perguntas: ['Quanto lucro bruto gera um cliente por mês?', 'Quanto tempo, em média, dura um cliente?', 'Qual é o valor de vida de um cliente (LTV)?', 'Qual é a relação LTV/CAC e o prazo de recuperação do CAC?', 'Recomendas gastar mais em marketing?'],
    estrutura_recomendada: ['Calcular o lucro bruto mensal por cliente', 'Calcular a duração média: 1 ÷ churn', 'LTV = lucro mensal × duração média', 'Comparar o LTV com o CAC e calcular o prazo de recuperação', 'Concluir e dizer o que confirmarias antes de investir mais'],
    solucao: [
      `Lucro bruto mensal = ${fmt(arpu, 0)} × ${pct(margem * 100, 0)} = ${fmt(lucroMes, 1)} €`,
      `Duração média = 1 ÷ ${fmt(churn, 3)} = ${fmt(vida, 1)} meses`,
      `LTV = ${fmt(lucroMes, 1)} × ${fmt(vida, 1)} = ${fmt(ltv, 0)} €`,
      `LTV/CAC = ${fmt(ltv, 0)} ÷ ${fmt(cac, 0)} = ${fmt(rac, 1)}×`,
      `Recuperação do CAC = ${fmt(cac, 0)} ÷ ${fmt(lucroMes, 1)} = ${fmt(payback, 1)} meses`,
    ],
    resposta_final: `Cada cliente gera ${fmt(lucroMes, 1)} € de lucro bruto por mês e dura em média ${fmt(vida, 0)} meses, o que dá um LTV de ${fmt(ltv, 0)} € para um CAC de ${fmt(cac, 0)} €: uma relação de ${fmt(rac, 1)}× e uma recuperação em ${fmt(payback, 1)} meses. ${rac >= 3 ? 'Acima de 3× é um bom sinal, por isso apoio gastar mais, desde que o CAC não suba com a escala.' : 'Abaixo de 3× é frágil: antes de gastar mais, reduziria o churn ou o CAC.'}`,
    erros_comuns: ['Usar a receita em vez do lucro bruto no LTV', 'Esquecer que a duração média é 1 ÷ churn', 'Comparar o LTV com o CAC sem olhar ao prazo de recuperação', 'Não referir que o CAC tende a subir com a escala'],
    o_que_avaliam: ['Cálculo rápido e organizado', 'Juízo de negócio sobre o crescimento', 'Sentido crítico sobre os pressupostos'],
    variacao_dificil: `Se o churn mensal duplicar, o que acontece ao LTV/CAC? Continuas a recomendar o investimento?`,
  }
}

/* ---------------- 4. Análise financeira e desvios (analytics, controlo de gestão) ---------------- */
function analitica(rnd, vaga) {
  const nome = escolher(rnd, NOMES)
  const r0 = escolher(rnd, [40, 50, 80, 100])
  const g = [escolher(rnd, [0.1, 0.15]), escolher(rnd, [0.05, 0.1]), escolher(rnd, [0.1, 0.2])]
  const r = [r0]
  g.forEach((x) => r.push(r[r.length - 1] * (1 + x)))
  const custos = r.map((x, i) => x * [0.82, 0.8, 0.79, 0.78][i])
  const ebitda = r.map((x, i) => x - custos[i])
  const cagr = (Math.pow(r[3] / r[0], 1 / 3) - 1) * 100
  const orc = r[3] * escolher(rnd, [1.05, 1.08])
  const desvio = r[3] - orc
  const desvioPct = (desvio / orc) * 100
  const margem = ebitda.map((e, i) => (e / r[i]) * 100)
  return {
    titulo: `Análise de resultados da ${nome}`, tipo: 'Caso de Excel e análise financeira', duracao_minutos: 20,
    enunciado: `Recebes a demonstração de resultados resumida da ${nome} e o orçamento do último ano. A direção financeira pede-te uma leitura rápida: como evoluiu o negócio, a rentabilidade melhorou e porque falhámos o orçamento?`,
    dados: [
      ...r.map((x, i) => ({ item: `Receita, ano ${i - 3 === 0 ? 'atual' : `N−${3 - i}`}`, valor: M(x, 1) })),
      ...custos.map((x, i) => ({ item: `Custos operacionais, ano ${i - 3 === 0 ? 'atual' : `N−${3 - i}`}`, valor: M(x, 1) })),
      { item: 'Receita orçamentada para o ano atual', valor: M(orc, 1) },
    ],
    perguntas: ['Qual é a taxa de crescimento anual composta (CAGR) da receita nos 3 anos?', 'Qual é o EBITDA e a margem EBITDA em cada ano?', 'Qual é o desvio da receita do último ano face ao orçamento, em valor e em percentagem?', 'Como resumirias a evolução em duas frases para a direção?', 'Que dados pedirias para explicar o desvio?'],
    estrutura_recomendada: ['Organizar os dados numa tabela por ano', 'Calcular o CAGR: (final ÷ inicial) elevado a 1/3, menos 1', 'Calcular EBITDA = receita menos custos, e a margem = EBITDA ÷ receita', 'Calcular o desvio: real menos orçamento, e dividir pelo orçamento', 'Concluir e propor os passos seguintes'],
    solucao: [
      `CAGR = (${fmt(r[3], 1)} ÷ ${fmt(r[0], 1)})^(1/3) − 1 ≈ ${pct(cagr, 1)}`,
      ...ebitda.map((e, i) => `Ano ${i - 3 === 0 ? 'atual' : `N−${3 - i}`}: EBITDA = ${fmt(r[i], 1)} − ${fmt(custos[i], 1)} = ${M(e, 1)}; margem = ${pct(margem[i], 1)}`),
      `Desvio vs orçamento = ${fmt(r[3], 1)} − ${fmt(orc, 1)} = ${M(desvio, 1)} (${pct(desvioPct, 1)})`,
    ],
    resposta_final: `A receita cresceu ${pct(cagr, 1)} ao ano e a margem EBITDA passou de ${pct(margem[0], 1)} para ${pct(margem[3], 1)}. No último ano a receita ficou ${M(Math.abs(desvio), 1)} (${pct(Math.abs(desvioPct), 1)}) abaixo do orçamento. Para explicar o desvio pediria a decomposição por produto e por cliente, entre preço e volume.`,
    erros_comuns: ['Usar o crescimento médio simples em vez do CAGR', 'Calcular a margem sobre os custos e não sobre a receita', 'Dividir o desvio pela receita real e não pelo orçamento', 'Apresentar números sem uma conclusão'],
    o_que_avaliam: ['Rigor nas contas', 'Clareza da síntese para a direção', 'Que perguntas fazes sobre os dados'],
    variacao_dificil: 'Se os custos do último ano incluírem uma provisão não recorrente de 1 M€, como mudaria a leitura da margem?',
  }
}

/* ---------------- 5. Estimativa de mercado ---------------- */
function mercado(rnd, vaga) {
  const empresas = escolher(rnd, [400000, 500000, 800000])
  const pctAlvo = escolher(rnd, [0.1, 0.15, 0.2])
  const adesao = escolher(rnd, [0.05, 0.1])
  const preco = escolher(rnd, [30, 40, 50])
  const alvo = empresas * pctAlvo
  const clientes = alvo * adesao
  const receita = clientes * preco * 12
  return {
    titulo: 'Estimar o mercado de uma app de faturação para pequenas empresas', tipo: 'Estimativa de mercado (market sizing)', duracao_minutos: 15,
    enunciado: 'Uma startup quer lançar em Portugal uma aplicação de faturação para pequenas empresas, por subscrição mensal. Estima a receita anual que poderá obter. Os dados abaixo são hipóteses de treino, não dados reais.',
    dados: [
      { item: 'Empresas em Portugal (hipótese)', valor: fmt(empresas, 0) },
      { item: 'Parte que se enquadra no cliente-alvo', valor: pct(pctAlvo * 100, 0) },
      { item: 'Parte do alvo que adere ao fim de 3 anos', valor: pct(adesao * 100, 0) },
      { item: 'Preço por cliente', valor: `${fmt(preco, 0)} € por mês` },
    ],
    perguntas: ['Qual é o mercado alvo, em número de empresas?', 'Quantos clientes tem a startup ao fim de 3 anos?', 'Qual é a receita anual nessa altura?', 'Que dois pressupostos têm mais impacto e como os testarias?'],
    estrutura_recomendada: ['Anunciar a estrutura: empresas, depois alvo, depois adesão, depois preço', 'Fazer cada conta em voz alta', 'Arredondar para números fáceis', 'Terminar com o resultado e os pressupostos mais frágeis'],
    solucao: [
      `Mercado alvo = ${fmt(empresas, 0)} × ${pct(pctAlvo * 100, 0)} = ${fmt(alvo, 0)} empresas`,
      `Clientes ao fim de 3 anos = ${fmt(alvo, 0)} × ${pct(adesao * 100, 0)} = ${fmt(clientes, 0)}`,
      `Receita anual = ${fmt(clientes, 0)} × ${fmt(preco, 0)} € × 12 = ${fmt(receita / 1e6, 2)} M€`,
    ],
    resposta_final: `Estimo ${fmt(alvo, 0)} empresas no alvo, ${fmt(clientes, 0)} clientes ao fim de 3 anos e uma receita anual de cerca de ${fmt(receita / 1e6, 1)} M€. O resultado depende sobretudo da adesão e do preço, que testaria com entrevistas a clientes e uma campanha piloto.`,
    erros_comuns: ['Não estruturar antes de calcular', 'Esquecer de multiplicar por 12', 'Não dizer os pressupostos em voz alta', 'Não validar o resultado com um sentido de grandeza'],
    o_que_avaliam: ['Estrutura do raciocínio', 'Cálculo mental', 'Sentido crítico sobre os pressupostos'],
    variacao_dificil: 'Se o preço baixar para metade e a adesão duplicar, a receita sobe ou desce?',
  }
}

const GERADORES = { multiplos, lbo, unidade, analitica, mercado }

/** Escolhe o tipo de caso mais provável para a vaga. */
export function tipoDeCaso(vaga) {
  const t = `${vaga.area || ''} ${vaga.role || ''} ${vaga.tipoEmpresa || ''}`.toLowerCase()
  if (/private equity|buyout|\blbo\b|infrastructure|private debt|secondar/.test(t)) return 'lbo'
  if (/m&a|corporate finance|advisory|investment bank|ibd|valuation|venture|\bvc\b|equity|asset management|fund|capital markets|research/.test(t)) return 'multiplos'
  if (/fintech|startup|scale-up|saas|payments|growth|marketing|produto|product|pricing/.test(t)) return 'unidade'
  if (/consult|strateg|estratég|market/.test(t)) return 'mercado'
  return 'analitica'
}

export function gerarCaso(vaga) {
  const tipo = tipoDeCaso(vaga)
  const rnd = gerador(`${vaga.id}|${vaga.empresa}|${vaga.role}`)
  return { chave: tipo, ...GERADORES[tipo](rnd, vaga) }
}
