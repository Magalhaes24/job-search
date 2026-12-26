# Processo de candidatura, passo a passo

Para fazer candidaturas depressa, sem erros e com boa qualidade. Serve a quem as faz (a pessoa ou o Claude).

## Antes de começar (2 minutos)

1. **Verificar a vaga.** `node scripts/verificar-vagas.mjs --gravar <id>` abre a ligação e regista no site se está aberta, possivelmente fechada ou inconclusiva. Se estiver fechada, `node scripts/marcar-fechadas.mjs` (edita a lista no ficheiro) deixa a vaga visível, inativa e com nota do motivo.
2. **Dossiê.** No admin, separador **Dossiê**: morada, datas, línguas, respostas padrão. Tudo com botão «Copiar». Se faltar algo, aparece o aviso «Falta preencher».
3. **Carta.** No separador **Textos**, botão **Carta completa (dossiê)**: escreve uma carta de uma página com factos do dossiê e do anúncio, sem IA. Lê, ajusta e usa **PDF / imprimir** para gravar o PDF.
4. **Conta no portal?** Vê em Dossiê → Portais. Uma conta serve para todas as vagas do mesmo portal (BNP, Accenture, Euronext).

## O que o humano faz sempre

- Criar contas e escrever palavras-passe.
- Aceitar termos, a declaração final e carregar em **Submit**.
- Carregar o CV/PDF quando o site bloqueia o servidor local.
- Responder ao que não está no dossiê (e acrescentá-lo ao dossiê depois).

## Lições por tipo de portal

- **Workday** (Accenture, Euronext): «Use My Last Application» reaproveita tudo. Campos de data MM/AAAA: clicar três vezes no mês e escrever `MM` e depois `AAAA` (o foco avança sozinho). Listas: escolher a opção a partir da lista, não escrever. O leitor de CV estraga nomes e empresas, por isso confirmar sempre nome, empresas e datas.
- **tal.net** (Jefferies, Rothschild): só uma candidatura por ciclo; mostra a certificação no início. Desde a página 1 pede morada completa.
- **Yello** (EY), **B.Welcome** (BNP): a conta serve para todas as vagas; B.Welcome mostra «Use previous file» para o CV.
- **Breezy** (Solen): sem conta, perguntas abertas, escrever respostas curtas e verdadeiras.
- **Built In / iAgora**: são agregadores. As ofertas Premium são pagas; candidatar sempre no site da empresa.

## Depois de enviar

1. Confirmar no portal («Application received», «In Process»).
2. `node scripts/marcar-enviada.mjs <id>` regista no site com seguimento a 8 dias.
3. Acrescentar a conta em Dossiê → Portais, se for nova.

## Regras de qualidade

- Só factos do CV/dossiê. Nada de números, datas ou competências inventadas.
- Português europeu (AO90) ou inglês claro; sem travessões, sem «não só... mas também», sem listas de três por efeito.
- Nunca guardar palavras-passe em ficheiros nem no site.
