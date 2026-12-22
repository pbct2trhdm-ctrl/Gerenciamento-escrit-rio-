# Gestão de Escritório — Pastana Mota Sociedade Individual de Advocacia

Aplicativo web para gestão individual do escritório: clientes, processos e controle de prazos processuais com cálculo automático (dias úteis com feriados nacionais, ou dias corridos).

## Stack

- Next.js (App Router) + TypeScript
- Prisma ORM + SQLite (driver adapter `@prisma/adapter-better-sqlite3`)
- Tailwind CSS

## Como rodar

```bash
npm install                # também gera o Prisma Client (postinstall)
cp .env.example .env
npx prisma migrate deploy  # cria o banco SQLite com o schema
npm run dev
```

Acesse http://localhost:3000.

> Se aparecer o erro `Module not found: Can't resolve '@/app/generated/prisma/client'`,
> rode `npx prisma generate` manualmente e reinicie o `npm run dev`.

## Modelo de dados

- **Cliente**: nome/razão social, tipo (PF/PJ), CPF/CNPJ, telefone, email, observações.
- **Processo**: vinculado a um cliente, número (opcional), área, vara/tribunal, status, grau (1º grau, 2º grau/Turma Recursal ou tribunal superior — muda sozinho ao registrar a remessa de um recurso e volta ao 1º grau com o andamento "Baixa dos autos ao 1º grau" ou o botão de atalho na tela do processo), resumo.
- **Prazo**: vinculado a um processo, tipo, data base, dias, tipo de contagem (dias úteis/corridos), data final (calculada automaticamente), status.

O cálculo de dias úteis exclui fins de semana, feriados nacionais (fixos e móveis: Carnaval, Sexta-feira Santa, Corpus Christi), os feriados locais cadastrados em Configurações e a suspensão de 20/12 a 20/01 (CPC, art. 220; CLT, art. 775-A). Publicação no recesso (20/12 a 06/01, sem expediente) considera-se feita no 1º dia com expediente. Em dias corridos, vencimento em dia sem expediente prorroga para o próximo dia útil. Prazos calculados pela regra antiga aparecem em Prazos → "Recalcular prazos" para conferir e corrigir (só quando o vencimento correto é posterior) — ver `lib/prazos.ts` e `lib/recalculo-prazos.ts`.

## Telas

- **Resumo** (tela inicial, `/`): saudação e data; cartões de destaque (prazos abertos e quantos vencem até amanhã, processos ativos e andamentos dos últimos 7 dias, clientes ativos e novos no mês); painel de urgências (prazos atrasados/de hoje e publicações sem prazo), prazos cumpridos no mês e situação do monitoramento do DJEN; gráfico "Prazos na semana" (segunda a domingo, um marcador por dia com a quantidade, hoje destacado); "Hoje" (agenda e prazos de hoje/atrasados), "Próximos 7 dias" dia a dia, publicações novas, prazos a conferir e pendências financeiras.
- **Menu e avisos**: menu dividido em Principal e Escritório, com números ao lado de Prazos (hoje/atrasados), Agenda (compromissos de hoje) e Publicações (novas), relidos a cada troca de tela (`/api/avisos`); sino ao lado da busca com a lista de avisos (prazos atrasados, de hoje e de amanhã, publicações novas ou sem prazo, alvarás sem repasse, parcelas em atraso, erro na busca do DJEN) — ver `lib/avisos.ts`.
- **Busca rápida**: campo no topo do menu (⌘K ou Ctrl+K) que encontra clientes, processos judiciais e administrativos e publicações pelo nome ou por parte do número (só os dígitos já bastam), sem diferenciar acentos; Enter abre o resultado ou a página `/busca` — ver `lib/busca.ts`.
- **Visual**: fundo claro em tom quente, menu lateral branco (flutuante) com a logo colorida, seções Principal/Escritório e pílula azul-marinho que desliza até o item ativo; barra superior com busca rápida (⌘K), sino de avisos e identificação do advogado (`lib/escritorio.ts`); títulos sem serifa, cartões e botões arredondados. Menus suspensos e o menu do celular abrem e fecham com animação curta, desligada quando o macOS está com "Reduzir movimento" — ver `app/globals.css`.
- **Celular / janela estreita**: barra superior com a logo e o nome do escritório, botão ☰ que abre o menu completo e barra inferior com Início, Prazos, Publicações e Processos.
- **Clientes**: listagem com telefone (atalho para o WhatsApp em celulares), processos ativos e próximo prazo; busca/filtro, cadastro/edição, processos vinculados.
- **Valor da causa e justiça gratuita**: no cadastro do processo, valor da causa (R$) e se a gratuidade foi deferida ao nosso cliente e/ou à parte contrária. Aparecem no cabeçalho do processo e na aba Dados; na aba Financeiro, aviso de que a sucumbência contra a parte beneficiária fica com exigibilidade suspensa (CPC, art. 98, § 3º).
- **Processo com vários clientes**: além do cliente principal, o formulário aceita "Outros clientes no mesmo processo" (todos no mesmo polo de "Seu cliente é"). A listagem mostra o principal com "+N" (nomes ao passar o mouse); o processo aparece na ficha de cada cliente ("Com …"), conta em "Processos ativos" de cada um e em "Clientes ativos" do Resumo, e a busca rápida acha pelo nome de qualquer um. Publicações reconhecem o nome de qualquer cliente do processo para decidir de quem é o prazo e descobrir o polo. Pasta no OneDrive e atualizações por WhatsApp ficam com o principal. Excluir o cliente principal passa o processo ao próximo cliente, em vez de apagá-lo — ver `lib/clientes-processo.ts`.
- **Processos**: listagem com número em uma linha, coluna "Próximo prazo" e busca/filtros (status e grau à vista; área, tribunal, comarca/vara em "Mais filtros"). A ficha do processo mostra o próximo prazo em destaque e se divide em abas (Prazos, Andamentos, Atualizações, Recursos, Financeiro, Dados do processo); excluir fica no menu "⋯" e pede confirmação.
- **Agenda**: reuniões e diligências do dia, junto com as audiências e os prazos que vencem no dia. Navegação por dia e pela semana (com quantos itens há em cada dia) e lista dos próximos 15 dias. Cada reunião/diligência tem assunto, horário de início e término, local, link da sala on-line (reunião), cliente e processo opcionais e observações; os botões "✓ Realizada" e "Cancelada" marcam a situação. O Dashboard mostra a "Agenda de hoje", a ficha do processo tem a aba "Reuniões e diligências", e no horário da rotina diária sai pelo WhatsApp o resumo da agenda do dia (uma vez por dia, só se houver algo agendado) — ver `lib/agenda.ts`.
- **Agenda — visão Semana**: grade de segunda a domingo por horário, com reuniões (azul), diligências (verde) e audiências (roxo) em blocos — sobrepostos lado a lado —, linha da hora atual e, no topo de cada dia, os prazos que vencem.
- **Cronograma do processo** (aba Cronograma): linha do tempo prevista a partir de um modelo (Cível, Juizado Especial, Trabalhista, Família, INSS) e da data de início; concluir etapas com a data real, ajustar a previsão (empurra as seguintes) e registrar a data prometida ao cliente; etapa atrasada faz as seguintes contarem a partir de hoje — ver `lib/cronograma.ts`.
- **Andamentos pelo DataJud (CNJ)**: junto com a busca de publicações, cada processo ativo é consultado na API pública do DataJud (no máximo 1 vez a cada 20 h, até 40 por rodada); movimentações novas viram andamentos com selo "DataJud" (na 1ª consulta, só as dos últimos 30 dias). O índice do tribunal sai do número CNJ, com conferência do dígito verificador. Configurações → DataJud liga/desliga e guarda a chave pública; a aba Andamentos mostra a última consulta e tem "Consultar agora"; o sino e a página `/movimentacoes` mostram as novidades — ver `lib/datajud.ts`.
- **Prazos**: listagem geral com filtros, cadastro/edição com cálculo automático da data final, ação rápida "marcar como cumprido".
- **Financeiro**: honorários contratuais e parcelas, honorários de sucumbência, alvarás/repasses, despesas e obrigações societárias (pró-labore, DAS, INSS, CPP, retiradas de lucro). Ver detalhes abaixo.

### Módulo Financeiro

Sub-abas: Visão Geral | Honorários | Sucumbência | Alvarás | Despesas | Obrigações do Sócio.

- **Honorários**: contrato por processo (fixo/parcelado/êxito/mensalidade) com parcelas; cada parcela tem status pendente/pago (atrasado é calculado em tempo de leitura comparando o vencimento com a data atual — não é um valor persistido) e controle de nota fiscal emitida.
- **Sucumbência**: valor estimado/definido, percentual, status (aguardando decisão → definido → em execução → recebido), forma de recebimento e nota fiscal.
- **Alvarás**: valor bruto, descontos na fonte (IR retido, tarifas) e composição do que fica no escritório — honorários contratuais (com cálculo pelo % sobre o crédito do cliente, líquido − sucumbência), sucumbência e reembolso de despesas adiantadas; o repasse ao cliente é calculado (`lib/alvara.ts`). Gera a **prestação de contas em PDF** com a logo, o demonstrativo e a declaração de quitação para o cliente assinar; o PDF do alvará judicial e o comprovante do repasse (PDF, JPG ou PNG) anexados ao alvará são juntados ao final do mesmo arquivo (`lib/juntar-pdf.ts`). A parcela de honorários quitada pelo alvará e a sucumbência vinculada são marcadas como pagas/recebidas, mas entram no caixa só pelo alvará (sem contagem em dobro). O Financeiro mostra quanto há de dinheiro de clientes recebido e ainda não repassado, e alerta alvarás aguardando repasse há mais de 7 dias.
- **Despesas**: descrição, categoria, valor, data, com vínculo opcional a um processo (ex.: custas).
- **Obrigações do Sócio**: fechamento mensal navegável por competência (pró-labore, DAS, INSS sócio 11%, CPP patronal 20% — sugeridos automaticamente a partir do pró-labore) e retiradas de lucro livres no mês.

Regras de composição do dashboard financeiro (ver `lib/financeiro.ts` e `app/financeiro/page.tsx`):
- Sucumbência "aguardando decisão" não entra em "a receber"; só "definido"/"em execução" compõem o bloco de sucumbência a receber, separado dos honorários a receber.
- "Recebido no mês" soma parcelas pagas, sucumbências recebidas e o valor retido de alvarás recebidos no mês.
- "Saldo do mês" desconta despesas operacionais, obrigações societárias pagas e retiradas de lucro do total recebido.
- Alertas: pagamentos (parcelas/sucumbência) sem nota fiscal emitida, e alvarás aguardando repasse há mais de 7 dias.

### Pasta do Escritório (OneDrive)

Em Configurações → **Pasta do Escritório (OneDrive)** escolhe-se a pasta onde ficam as pastas dos clientes (há uma lista das pastas do OneDrive do Mac, ou cola-se o caminho com ⌥⌘C no Finder). Funciona com uma pasta já organizada:

- **Pastas existentes**: ao salvar, cada cliente cuja pasta tem exatamente o mesmo nome (sem diferenciar acentos/maiúsculas) é ligado automaticamente. Em **Vincular pastas** (`/configuracoes/pastas`) aparecem as demais pastas com o cliente mais parecido já sugerido, para confirmar; pastas que não são de clientes ficam como "não vincular". Pastas ligadas são usadas como estão: o sistema não renomeia, não move e não cria subpastas nelas. A pasta de cada processo é procurada pelo número dentro da pasta do cliente (no número CNJ bastam os 13 primeiros dígitos); se não achar, a aba Documentos do processo deixa escolher uma subpasta existente ou criar uma nova.
- **Pastas criadas pelo sistema** (botão "Criar pastas para estes clientes" ou "Criar a pasta" na ficha): nome do cliente com `Documentos pessoais` e `Contratos e honorários`; por processo, `número - área` com `Petições`, `Documentos do processo`, `Decisões e sentenças` e `Atualizações ao cliente`. Renomear o cliente renomeia a pasta.

Na ficha do cliente (seção Documentos) e do processo (aba Documentos) aparecem as subpastas que existirem, com envio de arquivos (para a pasta principal ou uma subpasta), abrir no navegador, abrir no aplicativo do Mac e abrir a pasta no Finder. Novos anexos do sistema (andamentos, atualizações ao cliente, alvarás) também são copiados para a pasta do processo. Nada é apagado das pastas pelo sistema. Se o macOS bloquear o acesso, libere o Node em Acesso Total ao Disco — ver `lib/pastas.ts`.

### Publicações do DJEN → prazo automático

Publicação vinculada a um processo (pelo número CNJ, comparando só os dígitos) vira andamento e, se o texto informa o prazo ("no prazo de 15 (quinze) dias"), o prazo é cadastrado automaticamente com o selo **A conferir** — aparece no Dashboard e entra nos avisos de WhatsApp; um clique em "Confirmar prazo" (ou editar o prazo) remove o selo. Contagem: publicação no 1º dia útil após a disponibilização no DJEN e início no dia útil seguinte (Lei 11.419/2006, art. 4º); dias úteis, ou corridos se o texto disser ou o processo for penal. Considera só feriados nacionais (não locais nem recesso forense). Se o texto não traz um número de dias claro (ex.: "no prazo legal", ou prazos diferentes no mesmo texto), nenhum prazo é criado: a publicação fica em destaque no Dashboard como "sem prazo identificado" até a advogada informar os dias ou marcar "não abre prazo" — ver `lib/prazo-publicacao.ts`.

**Prazo da parte contrária:** o processo tem o campo "Seu cliente é" (polo ativo ou passivo), preenchido à mão ou descoberto pelo texto das publicações ("NOME (A)", "AUTOR: NOME", "REQUERIDO: NOME"). Antes de criar o prazo, o sistema lê a frase da ordem: se ela se dirige à parte contrária ("intime-se a parte ré…" com o cliente no polo ativo), o prazo não é criado e a publicação registra o motivo; se se dirige ao cliente (pelo polo ou pelo nome), a "as partes" ou não dá para saber, o prazo é criado "a conferir". Ao definir o polo, prazos "a conferir" já gerados que eram da parte contrária são removidos — ver `lib/polo.ts`.

**Prazo da parte contrária (marcação manual):** qualquer prazo pendente tem o botão "É da parte contrária" (em Prazos, no processo, no detalhe e nos prazos "a conferir" do Resumo). Ele passa à situação "Da parte contrária": continua registrado para acompanhar, mas sai das urgências, do sino, das contagens e dos avisos de WhatsApp; "É nosso" desfaz. No cadastro do prazo e no "definir prazo" da publicação há a opção "prazo da parte contrária"; numa publicação sem prazo identificado, o botão "O prazo é da parte contrária" registra o motivo sem cadastrar nada.

**Revisar prazos das publicações** (botão em Prazos): reanalisa todos os prazos pendentes gerados de publicações com a regra acima e lista os da parte contrária — os "a conferir" já vêm marcados, os confirmados vêm desmarcados. Remover registra o motivo na publicação. Processos sem o polo do cliente (nem informado, nem descoberto pelas publicações) aparecem para definir ali mesmo — ver `lib/revisao-prazos.ts`.

### Publicações do DJEN → audiência na agenda

Ao vincular uma publicação a um processo, o sistema procura, perto da palavra "audiência", uma data futura com horário (numérica ou por extenso), a modalidade (virtual/videoconferência, híbrida, presencial) e o link da sala (Teams, Zoom, Meet…). A audiência entra em Prazos e na Agenda vinculada ao processo, com o selo **A conferir** e os avisos de WhatsApp. Texto de redesignação ("redesigno… para o dia…") move a data da audiência pendente do processo, com histórico de redesignação e andamento. Datas passadas são ignoradas e, havendo mais de uma data futura possível, nada é criado. Não duplica (mesma data/hora, publicação já processada ou data já redesignada). A importação de histórico também cadastra audiências futuras, e o botão "Buscar audiências nas publicações já importadas" (em Publicações) reprocessa o que foi importado antes — ver `lib/audiencia-publicacao.ts`.

### Atualizações ao cliente (IA)

Na tela do processo (judicial ou administrativo), **Atualizar cliente**: anexe o PDF baixado do processo (até 22 MB / 600 páginas). A IA (Claude, da Anthropic) identifica a movimentação mais recente e redige, em linguagem simples, uma mensagem de WhatsApp e um e-mail para o cliente, além de um resumo técnico para conferência. Nada é enviado automaticamente: o texto fica editável e só sai ao clicar em **Enviar por WhatsApp** (provedor configurado em Configurações, para o telefone do cadastro do cliente) ou **Enviar por e-mail** (conta Gmail, para o e-mail do cadastro). O PDF fica guardado no processo e não é enviado ao cliente. No primeiro envio (ou pelo botão "Registrar andamento sem enviar"), a movimentação identificada — tipo, data e resumo técnico sugeridos pela IA e editáveis — é registrada nos andamentos do processo, com o PDF anexado e o selo "Cliente atualizado". Há também "Copiar texto" e "Abrir no WhatsApp Web" como alternativa sem provedor configurado.

Configuração no `.env` (ver `.env.example`): `ANTHROPIC_API_KEY` para a IA; `GMAIL_USUARIO` e `GMAIL_SENHA_APP` (senha de app do Google) para o e-mail. O conteúdo do PDF é enviado à API da Anthropic para gerar a mensagem.

## Diagnóstico do DJEN

```bash
npm run diagnostico-djen            # usa a OAB salva em Configurações
npm run diagnostico-djen -- 12345 PA
```

Faz a mesma consulta do sistema (últimos 7 dias) e mostra a resposta crua da API — útil quando publicações conhecidas não aparecem.

## Rotinas automáticas (macOS)

```bash
npm run rotinas
```

Instala três agendamentos do macOS (launchd): backup diário às 20h (`npm run backup`, com cópia opcional no OneDrive), verificação de prazos para aviso por WhatsApp e busca de publicações no DJEN (a cada 15 min; os avisos de prazo saem uma vez por dia a partir do horário definido em Configurações, e a busca no DJEN se repete de hora em hora a partir do horário configurado). Gera os segredos `NOTIFICACOES_CRON_SECRET` e `PUBLICACOES_CRON_SECRET` no `.env` se faltarem. As rotinas de prazos e publicações dependem do sistema rodando em http://localhost:3000. Para remover: `bash scripts/instalar-rotinas.sh --remover`.

## Ligar sozinho com o Mac (macOS)

```bash
npm run servico
```

Compila a versão de produção e instala o serviço `com.pastanamota.app` (launchd), que inicia o sistema em http://localhost:3000 ao fazer login no Mac e o religa se ele parar. Depois disso não use mais `npm run dev`. Log: `~/Library/Logs/pastana-mota-app.log`. Para remover: `bash scripts/instalar-servico.sh --remover`.

## Atualizar

Depois de puxar alterações do GitHub:

```bash
npm run atualizar
```

Instala dependências, aplica as migrações, regenera o Prisma Client e, se o serviço estiver instalado, recompila e o reinicia.

## Fora de escopo (v1)

- Módulo de documentos/modelos de petições
- Multiusuário/autenticação

O modelo de dados não possui campos de usuário/autenticação, mas foi desenhado para permitir adicionar isso depois sem reestruturação (basta incluir uma tabela de usuários e um `usuarioId` opcional nas entidades).

## Zerar o conteúdo (recomeçar o cadastro)

`npm run zerar` pede confirmação por escrito ("APAGAR TUDO"), faz um backup completo (`npm run backup`) e só então apaga clientes, processos, prazos, andamentos, publicações, agenda, cronogramas, atualizações ao cliente, financeiro e os anexos internos (`storage/anexos`). Mantém as configurações (WhatsApp, DJEN, pasta do OneDrive, DataJud, feriados locais) e não toca nas pastas do OneDrive. Se o sistema roda como serviço, ele é parado durante a limpeza e religado no fim — ver `scripts/zerar.sh`.

## Análises

- **O que pede atenção** (`/atencao`): processos parados (90/180 dias), administrativos parados, decisões sem prazo, publicações esquecidas e cadastros incompletos — também resumido no painel inicial.
- **Acervo de decisões** (`/decisoes`): sentenças, acórdãos e decisões recebidas, com o resultado lido do dispositivo e busca por palavras.
- **Jurimetria** (`/jurimetria`): carteira por área, cliente, tribunal, comarca e ano; tempo até a sentença; resultado de mérito; administrativos por órgão.

## PJe pelo MNI (experimental)

Em Configurações → PJe (MNI): CPF, senha do PJe (cifrada com chave que fica só neste computador, em `storage/mni/chave`), certificado A1 opcional e o endereço do PJe de cada tribunal. Na tela do processo, "Ver no PJe" consulta pelo MNI 2.2.2 (consultarProcesso — só leitura, não registra ciência): órgão julgador, valor da causa, partes e documentos; cada documento aberto é guardado e copiado para a pasta do processo. Muitos tribunais só liberam o MNI para credenciados — a mensagem de erro diz quando é o caso.

## Acesso de fora do escritório

No Mac e no Wi-Fi do escritório o sistema abre direto; pela internet (Cloudflare Tunnel) pede a senha definida em Configurações. A senha (hash scrypt) e o segredo das sessões ficam em `storage/acesso.json`. Passo a passo em `ACESSO-REMOTO.md`.

## Assistentes de IA (Claude Duet e MUSE)

Conector MCP em `/api/mcp/<chave>`: o Claude Duet (Anthropic) e o MUSE (Meta) consultam prazos, agenda, publicações, processos, clientes, "o que pede atenção" e o financeiro e, se permitido, marcam publicação como lida, dão baixa/conferem prazo, criam prazo ("a conferir"), registram andamento, agendam reunião e escrevem rascunho de atualização ao cliente (sem PDF; só envia depois da revisão). Chaves e registro do que cada assistente fez em Configurações → Assistentes de IA. Passo a passo em `ASSISTENTES-IA.md`.

## Site do escritório (`site/`)

Página pública do escritório (HTML/CSS/JS puros, sem build), adaptada da landing do Rito: áreas Previdenciário, Direito Bancário e Tributário, apresentação, "como funciona", dúvidas, contato e política de privacidade (LGPD). Conteúdo informativo, sem promessa de resultado nem preço (Provimento 205/2021). Dados de contato em `site/config.js`; o formulário monta a mensagem e abre o WhatsApp do escritório (nada é guardado em servidor). Publicação: Cloudflare Pages ligado ao repositório, pasta `site` — ver `site/README.md`.

## Créditos

Partes adaptadas do [Rito](https://github.com/matheusmongarde/rito) (licença MIT) — ver `AVISOS-DE-TERCEIROS.md`.
