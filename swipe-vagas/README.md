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
- A sessão de admin é separada da do site: podem estar os dois abertos no mesmo browser.
- Em teste: `?perfil=teste&modo=admin` (não pede palavra-passe e não mexe nos dados dela). As vagas são partilhadas, por isso criar ou editar vagas só grava no Firestore com a conta de admin ou da Chancha.

## Como se usa (Chancha)

- **Descobrir**: baralho. Swipe para a direita (ou seta →) é gosto, para a esquerda (←) é passo, para cima (↑) é prioridade. Z desfaz. Toca no cartão (ou espaço) para ver os detalhes todos. O botão de filtros escolhe país, área, avaliação e ordem. «Desfazer» repõe a decisão que lá estava antes, mesmo depois de recarregar a página.
- **Gostei**: as vagas de que gostaste, ordenadas por recomendação, com sugestão de por onde começar. Cada uma abre com o detalhe completo e o acompanhamento da candidatura (enviada, entrevista, oferta, recusada, seguimento e notas). No fim do baralho este ecrã aparece automaticamente. Depois de «Candidatar-me» abrir a página da empresa, pergunta se a candidatura foi enviada até haver resposta, mesmo noutro dia.
- **Candidaturas**: começa pelos próximos passos, com a resposta à mão: confirmar um envio, marcar ou adiar um seguimento, encerrar o que ficou sem resposta. As vagas sem prazo que esperam há três dias ou mais também aparecem. Ao fim de 45 dias sem resposta (ou duas semanas depois do seguimento), propõe encerrar; quatro ou mais juntam-se numa linha. Cada candidatura enviada tem um email de seguimento já escrito, em português ou inglês. As regras estão em `src/lib/passos.js` e `src/lib/seguimento.js`.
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
users/chancha/falhas/{hora}           erros do site nos dispositivos dela (o admin vê-os em Dados)
```

Nas candidaturas, `campos` guarda a hora de cada campo alterado. É o que deixa a Chancha escrever uma nota enquanto o admin muda a fase, sem que uma alteração apague a outra. Um script que grave sem `campos` conta como alteração do registo inteiro.

As vagas estão também no código (`src/data/vagas.json`), por isso o site abre mesmo sem rede. Se editares uma vaga no Firestore, essa versão passa à frente da do código.

## Endereços, telemóvel e rede

- Cada ecrã tem endereço próprio (`#/candidaturas`) e cada vaga também (`#/explorar/318`). «Partilhar», no detalhe, copia esse endereço. O botão de recuar do browser fecha a vaga aberta.
- No telemóvel, «Adicionar ao ecrã principal» instala o site com ícone próprio.
- Sem rede, tudo funciona e segue quando a rede voltar. Se houver rede mas o servidor não confirmar nada em 8 segundos, aparece «Por enviar» e o site refaz a ligação sozinho.
- Depois da primeira visita, o site abre mesmo sem rede nenhuma: fica guardado no dispositivo (`src/sw.js`). Quando sai uma versão nova, aparece «Há uma versão nova do site», com um botão para atualizar.
- O plano grátis do Firestore dá 20 mil gravações por dia, e renova à meia-noite do Pacífico (08:00 em Lisboa). Gravações de muitos registos vão em lote (`escreverLista`, em `src/store.jsx`).

## Cópias de segurança

`node scripts/copia-seguranca.mjs --automatica` guarda em `copias/automaticas/` tudo o que o site tem no Firestore: vagas, decisões, candidaturas, textos, eventos, conquistas e perfil. É o comando que o Agendador de Tarefas do Windows corre uma vez por dia. Só lê do servidor.

- Ficam as 14 mais recentes. As que fizeres à mão, sem `--automatica`, vão para `copias/` e nunca são apagadas.
- Cada vez que corre, escreve uma linha em `copias/automaticas/registo.txt`. Se falhar, aparece também um aviso do Windows. Não te guies pelo «Resultado da última execução» do Agendador, que diz sempre que correu bem.
- Sem rede, tenta três vezes, com um minuto de intervalo, e depois dá erro.
- Se o servidor tiver muito menos do que na última cópia (uma coleção vazia, ou mais de metade dos registos em falta), não grava nem apaga nada, e volta a avisar todos os dias. Se a perda foi de propósito, corre uma vez com `--aceitar-perdas`.
- Não entram o dossiê, que só o admin lê (a cópia dele é `dados-privados/dossie.json`, feita à mão), nem o registo de erros do site.

A pasta tem dados pessoais e está fora do git.

### Pôr no Agendador

```
powershell -ExecutionPolicy Bypass -File scripts/agendar-copia.ps1
```

Mostra o que ia criar. Com `-Criar`, cria a tarefa: todos os dias às 21:00 ou, se o computador estiver desligado, quando voltar a ligar. `-Hora 13:00` muda a hora e `-Remover` tira a tarefa. Se mudares o projeto de pasta, corre outra vez com `-Criar`.

### Repor uma cópia

Se os dados desaparecerem do servidor, abre primeiro o site no telemóvel da Chancha, com rede: ele volta a enviar o que lá tem, que pode ser mais recente do que a cópia. Depois, nesta pasta:

1. `node scripts/repor-copia.mjs` lista as cópias e quantos registos tem cada uma.
2. `node scripts/repor-copia.mjs ultima` compara a mais recente com o servidor e mostra o que ia mudar. Não grava nada. Em vez de `ultima` podes dar o caminho de outra cópia, entre aspas se tiver espaços.
3. `node scripts/repor-copia.mjs ultima --gravar` grava os registos que faltam no servidor e volta a ler tudo para confirmar.

O que já existe no servidor fica como está, mesmo que seja diferente da cópia. Para voltar à versão da cópia, por exemplo depois de um script estragar textos, junta `--trocar`. Convém dizer em que coleções, com `--so`:

```
node scripts/repor-copia.mjs ultima --so textos --trocar
node scripts/repor-copia.mjs ultima --so textos --trocar --gravar
```

Os registos trocados levam a hora atual, para os dispositivos os aceitarem. Por isso, uma decisão trocada aparece no Histórico no dia da reposição.

O comando nunca apaga: um registo que só exista no servidor continua lá, e uma candidatura removida depois da cópia volta a aparecer. Antes de gravar, guarda o estado do servidor em `copias/antes-de-repor-<data>.json`. Para desfazer uma troca, repõe esse ficheiro com `--trocar`.

Para ensaiar sem tocar nos dados verdadeiros, deixa `npm run emulador` aberto num terminal e, noutro (PowerShell):

```
$env:FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
node scripts/repor-copia.mjs copias/automaticas/<ficheiro>.json --gravar
```

A linha «Destino» diz sempre se são os dados verdadeiros ou o Firebase local. Nesse terminal, só a cópia, a reposição, `corrigir-textos.mjs` e `esconder-nao-vistas.mjs` vão para o local. Os outros scripts continuam a gravar nos dados verdadeiros, por isso fecha-o no fim.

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

Antes de publicar, corre os quatro grupos de testes (ver «Testes»).

Se um dia for preciso desligar o funcionamento sem rede, publica um `sw.js` só com `self.addEventListener('activate', () => self.registration.unregister())`. Apagar o ficheiro não chega: os dispositivos ficavam com o antigo.

## Testes

Nenhum toca nos dados verdadeiros. Os três últimos usam um Firebase local (precisam do Java) com um projeto «demo-», que não tem forma de chegar ao verdadeiro.

```
npm test                    regras de sincronização, prazos, preferências (segundos)
npm run testar:regras       quem pode ler, gravar e apagar o quê no Firestore
npm run testar:copia        cópia de segurança, limpeza e reposição (meio minuto)
npm run testar:navegador    o site inteiro no Edge ou no Chrome, sem janela (dois a três minutos)
```

O `testar:navegador` corre seis ficheiros de `tests/browser/`. Para correr só alguns: `node scripts/emulador.mjs auth,firestore "tests/browser/todos.mjs passos ecras"`.

- `falhas.mjs`: sem rede, servidor apagado, dois dispositivos, dois perfis, entrada falhada, versão nova.
- `ligacao.mjs`: uma ligação que morre sem avisar, como num túnel, a gravar, a apagar e sem nada por enviar.
- `admin.mjs`: criar a conta, entrar, trabalhar ao mesmo tempo que a Chancha (também na mesma candidatura), sair.
- `passos.mjs`: abrir a página de uma vaga, confirmar o envio, seguimento, adiar, encerrar em grupo e desfazer.
- `macaco.mjs`: toques ao acaso no site e no admin com a rede a cair. No fim, os dois dispositivos e o servidor têm de ter o mesmo. `SEMENTE=123` parte dos mesmos toques.
- `ecras.mjs`: todos os ecrãs em seis larguras. Com `IMAGENS=pasta` guarda imagens.

Para experimentar à mão: `npm run emulador` num terminal e `npm run dev:emulador` noutro. Fecha-os antes do `testar:navegador`, que arranca o seu próprio Firebase.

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
- `node scripts/copia-seguranca.mjs` guarda uma cópia do Firestore em `copias/`, além da automática (ver «Cópias de segurança»). Faz uma antes de mexer em muitos registos.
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
- `src/sw.js`, `src/lib/versao.js`: abrir sem rede e aviso de versão nova.
- `src/falhas.js`: registo dos erros do site.
- `src/lib/sincronizar.js`: regras para juntar o que está no browser com o que vem do Firestore.
- `src/lib/prioridades.js`: ordem das vagas (local primeiro, depois área).
- `src/lib/model.js`: probabilidade de pelo menos uma oferta, recomendações e pesos do modelo.
- `src/views/`: os ecrãs da Chancha. `src/admin/`: os do admin. `src/components/`: cartão, baralho, detalhe, gráficos, filtros.
- `scripts/export_vagas.py`: Excel para JSON.
