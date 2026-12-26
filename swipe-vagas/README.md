# Vagas, uma a uma

Site para a Chancha decidir vagas uma a uma (swipe), ler a análise e acompanhar as candidaturas. Feito em React (Vite), com Firebase Firestore para guardar tudo.

## Arrancar

1. Instala o Node.js (versão 18 ou superior) em nodejs.org.
2. Faz duplo clique em `iniciar.bat`, ou na pasta corre:

```
npm install
npm run dev
```

O site abre em http://localhost:5173.

## Firebase (uma vez)

O projeto Firebase é o `job-search-ce7e0`. Para as decisões ficarem guardadas na cloud:

1. No Firebase Console, Authentication, Sign-in method: ativa **Email/palavra-passe**. O site cria sozinho os utilizadores fixos que ainda não existirem.
2. Firestore Database: cria a base de dados, se ainda não existir.
3. Em Regras, cola o conteúdo de `firestore.rules` e publica. Só esse utilizador consegue ler e escrever.

Enquanto isto não estiver feito, o site funciona na mesma: guarda no browser e envia para o Firestore quando conseguir (o menu e a Conta dizem «Sincronizado», «Por enviar» ou «Sem ligação»). Se ativares as regras de teste do Firestore em vez das regras acima, também funciona, mas ficam abertas a qualquer pessoa durante o período de teste.

Palavras-passe: as das contas `chancha` e `teste` vêm de `.env.local` (`VITE_SENHA_CHANCHA` e `VITE_SENHA_TESTE`), que não vai para o git. Num computador novo é preciso criar esse ficheiro; sem ele, `npm run build` para com um aviso. A conta de admin tem palavra-passe própria, pedida no ecrã de entrada, e é a única que abre o dossiê.

## Dois utilizadores: teste e Chancha

Os dados de cada um ficam separados em `users/teste/...` e `users/chancha/...`, com contas próprias (`teste@job-search.app` e `chancha@job-search.app`). O utilizador de teste é criado sozinho na primeira abertura.

- `npm run dev` (ou `iniciar.bat`) abre por omissão o perfil de teste, com uma faixa laranja no topo e a etiqueta «teste» no menu. Em Progresso há o botão «Apagar dados de teste».
- A versão publicada (`npm run build` e Firebase Hosting) abre o perfil da Chancha.
- Para forçar um perfil, acrescenta ao endereço `?perfil=teste` ou `?perfil=chancha`.

As regras de `firestore.rules` tratam os dois separadamente: cada um só acede aos seus dados. As vagas são partilhadas, e só a Chancha e o admin as podem alterar. O `npm run deploy` publica também as regras.

## Duas partes: Chancha e admin

- **Chancha** (endereço normal): decide as vagas, acompanha as candidaturas e vê as estatísticas das vagas que votou.
  - **Candidaturas**: quadro por fases (por candidatar, em preparação, candidatura feita, em análise, teste, aceite para entrevista, entrevista final, oferta, oferta aceite; e recusada, sem resposta, desisti), próximos passos (seguimentos, entrevistas, prazos), funil e taxa de resposta.
  - **Análise**: por omissão só das vagas de que gostou; há botões para «Enviadas» e «Toda a base».
  - Em cada vaga vê os textos que o admin preparou (carta, emails), com botão de copiar.
- **Admin** (acrescenta `?modo=admin` ao endereço): trabalha sobre os mesmos dados dela.
  - **Painel**: o que falta candidatar, atividade recente dela.
  - **Candidaturas**: o mesmo quadro, com controlo total (muda fases, datas, contactos, remove).
  - **Vagas**: cria, edita, esconde e volta a mostrar vagas. Nunca apaga, para não se perder o histórico. A probabilidade e o veredicto são estimados com a fórmula do modelo.
  - **Textos**: editor por vaga, importação da pasta `saidas` do gerador, comandos prontos.
  - **Dados**: importar e exportar Excel (vagas, decisões, candidaturas), cópia JSON, sincronização.
- Para o admin funcionar na versão da Chancha: publica de novo as regras (`firestore.rules`), ativa Email/palavra-passe no Firebase e abre `?modo=admin`. Na primeira vez pede para criar a palavra-passe (conta `admin@job-search.app`, a palavra-passe não está no código). Faz isto logo, porque quem criar a conta primeiro fica com ela.
- Em teste: `?perfil=teste&modo=admin` (não pede palavra-passe e não mexe nos dados dela). As vagas são partilhadas, por isso criar ou editar vagas só grava no Firestore com a conta de admin ou da Chancha.

## Como se usa (Chancha)

- **Descobrir**: baralho. Swipe para a direita (ou seta →) é gosto, para a esquerda (←) é passo, para cima (↑) é prioridade. Z desfaz. Toca no cartão (ou espaço) para ver os detalhes todos. O botão de filtros escolhe país, área, avaliação e ordem. «Desfazer» repõe a decisão que lá estava antes, mesmo depois de recarregar a página.
- **Gostei**: as vagas de que gostaste, ordenadas por recomendação, com sugestão de por onde começar. Cada uma abre com o detalhe completo e o acompanhamento da candidatura (enviada, entrevista, oferta, recusada, seguimento e notas). No fim do baralho este ecrã aparece automaticamente.
- **Histórico**: todas as decisões por dia. Podes passar um gosto a passo, um passo a gosto, ou devolver a vaga ao baralho.
- **Análise**: as análises do Excel (veredictos, países, tipos de empresa, melhores vagas, match contra probabilidade, quantas candidaturas fazer, efeito da língua, modelo e pressupostos), cada uma com explicação.
- **Vagas**: lista completa com pesquisa e filtros, para decidir fora do baralho.
- **Progresso**: pontos, nível, sequência de dias, meta diária, mapa de atividade, conquistas, estado da sincronização e exportação dos dados.

## Onde fica cada coisa no Firestore

```
users/chancha/decisoes/{idVaga}       gosto, passo, prioridade, data
users/chancha/candidaturas/{idVaga}   estado, datas, seguimento, notas
users/chancha/eventos/{...}           registo de ações (histórico e sequência de dias)
users/chancha/textos/{idVaga}         cartas, emails e fichas preparados pelo admin
users/chancha/conquistas/{id}         conquistas desbloqueadas
vagas/{idVaga}                        as vagas do código (semeadas na primeira abertura) e as acrescentadas depois
users/chancha/config/dossie           dados dos formulários (só a conta de admin lê e escreve)
```

As vagas estão também no código (`src/data/vagas.json`), por isso o site abre mesmo sem rede. Se editares uma vaga no Firestore, essa versão passa à frente da do código.

## Endereços, telemóvel e rede

- Cada ecrã tem endereço próprio (`#/candidaturas`) e cada vaga também (`#/explorar/318`). «Partilhar», no detalhe, copia esse endereço. O botão de recuar do browser fecha a vaga aberta.
- No telemóvel, «Adicionar ao ecrã principal» instala o site com ícone próprio.
- Sem rede, tudo funciona e segue quando a rede voltar. Se houver rede mas o servidor não confirmar em 10 segundos, aparece «Por enviar».
- O plano grátis do Firestore dá 20 mil gravações por dia, e renova à meia-noite do Pacífico (08:00 em Lisboa). Gravações de muitos registos vão em lote (`escreverLista`, em `src/store.jsx`).

## Atualizar as vagas

Depois de mudares o Excel `Estagios_Janeiro2027.xlsx` (na pasta acima):

```
npm run vagas
```

Isto reescreve `src/data/vagas.json`. Para atualizar também o Firestore, abre o admin, separador Dados, e carrega em «Repor vagas base no Firestore».

## Publicar (opcional)

```
npm install -g firebase-tools
firebase login
npm run deploy
```

O `firebase.json` já traz a configuração: a página principal nunca fica em cache, e os ficheiros de `assets/` ficam um ano, porque mudam de nome a cada versão. Se alguém tiver o site aberto durante um deploy, a página recarrega sozinha quando pedir um ficheiro que já não existe.

Antes de publicar: `npm test`.

## Ligação ao gerador de candidaturas

Em cada vaga, "Comando dos textos" copia `python gerar.py gerar --id N`. Corre-o na pasta `gerar-candidaturas` para criar a carta, os emails e a ficha de entrevista dessa vaga.

## Assistente com Ollama (admin)

O separador **Assistente** do modo admin usa uma equipa de modelos do Ollama para preparar os textos de candidatura e o plano do dia.

- **A equipa:** Analista da vaga, Estratega, Redator, dois revisores (factos e estilo, de famílias de modelos diferentes), Editor e um verificador de regras sem IA. Os emails curtos (seguimento, agradecimento, feedback, LinkedIn) saltam o analista e a estratega e partem de modelos de estrutura. Para o plano do dia há o Gestor e o Auditor, que confere o plano contra os dados.
- **Modelos:** todos em nuvem e incluídos no plano gratuito do Ollama (`gemma4:31b-cloud`, `gpt-oss:120b-cloud`, `nemotron-3-super:cloud`). Se um falhar, o seguinte da lista toma o lugar. Mudam-se em «Modelos e ligação».
- **Como funciona a ligação:** o site fala com o Ollama do teu computador (`http://localhost:11434`), que encaminha os modelos «:cloud» com a sessão de `ollama signin`. Nenhuma chave de API fica no código.
- **Onde usar:** com `npm run dev` funciona logo. No site publicado, o Ollama tem de aceitar o endereço do site: define a variável `OLLAMA_ORIGINS` com esse endereço e reinicia o Ollama.
- **Perfil da candidata:** vive no Firestore, em `users/<conta>/config/perfil`, e não no código (tem contactos). Guarda-se com `node scripts/guardar-perfil.mjs ../gerar-candidaturas/dados/perfil.json chancha teste`. Só os factos entram nos pedidos aos modelos; a assinatura e os contactos são juntados pelo site.
- **Verificações:** cada afirmação sobre a candidata tem de apontar para um facto numerado, senão é removida; o verificador aplica as regras de estilo do gerador em Python, o feminino e o tamanho pedido, e devolve ao editor até três vezes.
- **Antes de enviar:** o texto é um rascunho. Lê-o sempre e confirma os factos.

## Importar vagas de Excel para o Firestore

`node scripts/importar-excel.mjs --so-lisboa --gravar ficheiro.xlsx` grava as vagas novas (sem `--gravar` só simula). Usa a conta da Chancha, a mesma que o site usa para guardar vagas.

## Fazer candidaturas depressa

O guia está em `docs/PROCESSO.md`. Em resumo:

- **Dossiê** (admin): os dados dos formulários, uma vez, com «Copiar» em cada campo e a lista de portais com conta. Os valores e as frases com a experiência não estão no código: importam-se no próprio ecrã a partir de `dados-privados/dossie.json`, que está fora do git.
- **Carta completa** (admin, Textos): uma página, sem IA, a partir do dossiê e do anúncio. Tem «PDF / imprimir».
- `node scripts/verificar-vagas.mjs --gravar` confirma se as ligações das vagas ainda abrem e põe um selo «Ligação verificada» no detalhe.
- `node scripts/marcar-fechadas.mjs <lista.json> --gravar` deixa vagas fechadas visíveis, inativas e com nota do motivo (exemplo: `scripts/fechadas-2026-12-26.json`).
- `node scripts/marcar-enviada.mjs <id>` regista uma candidatura enviada. `node scripts/adicionar-vagas.mjs --gravar` acrescenta vagas encontradas à mão.
- `node scripts/copia-seguranca.mjs` guarda uma cópia do Firestore em `copias/`. A pasta tem dados pessoais e está fora do git.
- `node scripts/esconder-nao-vistas.mjs --gravar` esconde as vagas que a Chancha ainda não viu (sem gosto, passagem, estrela ou candidatura). Voltam pelo admin, em «escondidas». Com `--ate <id>` só mexe até esse número.
- `node scripts/corrigir-textos.mjs <lista.json> --aplicar` corrige textos de vagas no Firestore. Só muda um campo se lá estiver o texto antigo. A lista tem a forma `{ id: { campo: { de, para } } }`.
- `node scripts/startups-scan.mjs` procura vagas nas páginas de emprego de cerca de 350 startups. `node scripts/adicionar-json.mjs <ficheiro.json> --gravar` acrescenta a lista escolhida e salta as repetidas.

## Qualidade da interface

- Em desenvolvimento (`npm run dev`), a consola do browser tem `await auditarUI()` e `await auditarUI({ escuro: true })`. Percorrem todos os ecrãs e devolvem o que falha: largura a mais, alvos de toque pequenos, contraste abaixo de 4,5:1 e controlos sem nome. Corre-os em 375 px e em desktop depois de cada alteração visual. `auditarEcra()` faz o mesmo só no ecrã atual. O código está em `src/dev/auditoria.js` e não entra na versão publicada.
- Todos os estilos estão em `src/styles.css`, por ordem de camadas. O final do ficheiro («Auditoria UX/UI») concentra as correções de contraste, foco, largura e alvos de toque.
- As confirmações usam `useConfirmar()` (`src/components/Confirmar.jsx`) em vez de `window.confirm`. Os textos que mudam consoante quem lê usam `t(chancha, admin)` (`src/lib/papel.js`).
- As vistas carregam por separador (`React.lazy`) e as bibliotecas ficam em ficheiros à parte (`vite.config.js`).

## Ficheiros

- `src/store.jsx`: estado, Firestore, conquistas e mensagens.
- `src/firebase.js`: configuração e utilizador fixo.
- `src/lib/gamify.js`: conquistas, pontos, nível e frases de incentivo.
- `src/nav.jsx`: endereços dos ecrãs e das vagas.
- `src/lib/sincronizar.js`: regras para juntar o que está no browser com o que vem do Firestore.
- `src/lib/prioridades.js`: ordem das vagas (local primeiro, depois área).
- `src/lib/model.js`: probabilidade de pelo menos uma oferta, recomendações e pesos do modelo.
- `src/views/`: os ecrãs da Chancha. `src/admin/`: os do admin. `src/components/`: cartão, baralho, detalhe, gráficos, filtros.
- `scripts/export_vagas.py`: Excel para JSON.
