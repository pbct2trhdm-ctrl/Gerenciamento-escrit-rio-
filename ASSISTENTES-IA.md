# Assistentes de IA: Claude Duet e MUSE

O sistema pode ser ligado ao **Claude Duet** (Anthropic) e ao **MUSE** (Meta) por um **conector MCP**
(Model Context Protocol), o padrão que os dois usam para falar com programas de fora. Com ele, você pode
pedir ao assistente, por exemplo:

- "O que tenho de prazo e audiência esta semana?"
- "Saiu alguma publicação nova no DJEN? Resuma."
- "Marque a reunião com o cliente Fulano para quinta às 15h."
- "Registre no processo 0800001-11.2024.8.14.0301 que o cliente aceitou o acordo."

## O que o assistente pode fazer

**Consultar** (sempre): resumo do dia, prazos pendentes, agenda (audiências, reuniões e diligências),
publicações do DJEN (lista e texto completo), busca e detalhes de processos, busca de clientes,
**o que pede atenção** (processos parados, decisões sem prazo, publicações esquecidas, cadastros incompletos)
e **resumo financeiro** (parcelas atrasadas e a vencer, alvarás aguardando repasse, sucumbência a receber).

O Duet verifica os aplicativos ligados a cada poucas horas e manda mensagem primeiro. Peça a ele, por exemplo:
"Todo dia de manhã, veja o que pede atenção no escritório e me avise só se houver algo crítico."

**Agir** (só se você marcar "Permitir ações" no conector):

- marcar publicação como lida;
- dar baixa em prazo (cumprido) e conferir prazo gerado automaticamente;
- criar prazo com a data de vencimento já calculada (entra **"a conferir"**, para você revisar a contagem);
- registrar andamento (aparece com a etiqueta "Assistente de IA" no processo);
- agendar reunião ou diligência;
- escrever **rascunho de atualização ao cliente** (WhatsApp e e-mail). O rascunho aparece na aba
  "Atualizações ao cliente" do processo com o aviso "Rascunho escrito pelo assistente de IA"; **nada é enviado**
  até você revisar e clicar em enviar.

Ele **não** exclui nada, não altera o financeiro (só consulta), não envia mensagem a cliente e não cadastra audiência.
Tudo o que cada assistente consulta ou faz fica registrado em **Configurações → Assistentes de IA**.

## Antes de ligar: sigilo profissional

Os dados que o assistente consulta (nomes de clientes, números e textos de processos) passam pelos
servidores da Anthropic (Claude) ou da Meta (MUSE). Avalie se isso é compatível com o sigilo profissional
e com a LGPD para o seu escritório. Se preferir, crie o conector **só de consulta**.

## Passo a passo

1. **Publique o sistema na internet** com o Cloudflare Tunnel (`ACESSO-REMOTO.md`, passos 2 a 4).
   O conector precisa de um endereço fixo `https://...`.
2. No Mac, abra **Configurações → Assistentes de IA**.
3. Escolha o assistente, preencha o **endereço público** (ex.: `https://sistema.seudominio.adv.br`),
   marque ou desmarque **Permitir ações** e clique em **Criar conector**.
4. **Copie o endereço** que aparece. Ele só é mostrado uma vez e funciona como senha: não mande por
   e-mail nem por WhatsApp.
5. Cole no assistente:
   - **Claude Duet / claude.ai**: Configurações → Conectores → **Adicionar conector personalizado** →
     nome "Escritório" → cole o endereço → Adicionar. O Duet usa os conectores da sua conta Claude.
   - **MUSE**: Conectores → **conector personalizado (MCP)** → nome "Escritório" → cole o endereço.
     A Meta não revisa conectores personalizados: só cole na sua própria conta.
6. Teste: "Quais prazos vencem esta semana no escritório?"

Crie **um conector para cada assistente**. Assim dá para desligar um sem afetar o outro.

## Se você usa a camada extra do Cloudflare (código por e-mail)

O Cloudflare Access bloquearia também o assistente. Libere **só o caminho do conector**:
Zero Trust → Access → Applications → **Add an application** → Self-hosted →
Application domain `sistema.seudominio.adv.br`, path **`api/mcp`** → Policy **Bypass** → Include
**Everyone**. O resto do sistema continua pedindo o código por e-mail; o conector continua protegido pela
própria chave.

## Desligar

**Configurações → Assistentes de IA → Desligar** no conector. O assistente perde o acesso na mesma hora.
Também dá para trocar entre "só consulta" e "consulta e ações" a qualquer momento.

## Detalhes técnicos

- Endereço: `POST /api/mcp/<chave>` — JSON-RPC 2.0, transporte Streamable HTTP sem sessão (sem SSE).
- Só o hash SHA-256 da chave fica no banco (`ChaveAssistente`); os registros ficam em `RegistroAssistente`.
- O caminho `/api/mcp/` fica fora da senha de acesso remoto (`proxy.ts`): a chave no endereço é a senha.
- Código: `lib/mcp/servidor.ts` (protocolo), `lib/mcp/ferramentas.ts` (ferramentas), `lib/assistentes.ts` (chaves).
