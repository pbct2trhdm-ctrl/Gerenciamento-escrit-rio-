import { prisma } from "@/lib/prisma";
import { ErroFerramenta, FERRAMENTAS } from "@/lib/mcp/ferramentas";

/**
 * Servidor MCP mínimo (Model Context Protocol, transporte "Streamable HTTP" sem
 * sessão): cada POST traz uma mensagem JSON-RPC e recebe a resposta em JSON.
 * Basta para conector de ferramentas — é o que o Claude (Duet/claude.ai) e o
 * MUSE usam para falar com sistemas de fora.
 */

const VERSOES = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

type Chave = { id: string; nome: string; podeAgir: boolean };
type Mensagem = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };

const INSTRUCOES =
  "Sistema de gestão de um escritório de advocacia em Belém/PA (prazos, audiências, agenda, publicações do DJEN, processos e clientes). " +
  "Datas em dd/mm/aaaa e horários de Belém (UTC−3). Os dados são sigilosos (sigilo profissional): use-os só para ajudar o advogado e não os repasse a terceiros. " +
  "Mensagens ao cliente: só como rascunho (rascunho_atualizacao_cliente); o advogado revisa e envia. " +
  "Antes de qualquer ação que altere o sistema (dar baixa em prazo, criar prazo, marcar publicação como lida, registrar andamento, agendar), confirme com o advogado.";

function erro(id: Mensagem["id"], code: number, message: string) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

function ferramentasDa(chave: Chave) {
  return FERRAMENTAS.filter((f) => !f.acao || chave.podeAgir);
}

function resumirArgs(args: Record<string, unknown>): string {
  const texto = JSON.stringify(args);
  return texto.length > 500 ? `${texto.slice(0, 500)}…` : texto;
}

async function registrar(chave: Chave, ferramenta: string, acao: boolean, detalhe: string, falha?: string) {
  try {
    await prisma.registroAssistente.create({ data: { chaveId: chave.id, ferramenta, acao, detalhe, erro: falha ?? null } });
  } catch {
    // o registro nunca derruba a resposta
  }
}

async function chamarFerramenta(chave: Chave, params: Record<string, unknown> | undefined) {
  const nome = typeof params?.name === "string" ? params.name : "";
  const args = (params?.arguments && typeof params.arguments === "object" ? params.arguments : {}) as Record<string, unknown>;
  const ferramenta = FERRAMENTAS.find((f) => f.name === nome);
  if (!ferramenta) return { erroProtocolo: `Ferramenta desconhecida: ${nome}` };
  if (ferramenta.acao && !chave.podeAgir) {
    await registrar(chave, nome, true, resumirArgs(args), "Chave só de consulta");
    return { isError: true, content: [{ type: "text", text: "Esta chave é só de consulta: o advogado não liberou ações para este assistente." }] };
  }
  try {
    const resultado = await ferramenta.executar(args);
    await registrar(chave, nome, ferramenta.acao, resumirArgs(args));
    return { content: [{ type: "text", text: JSON.stringify(resultado, null, 2) }] };
  } catch (e) {
    const mensagem = e instanceof ErroFerramenta ? e.message : "Erro interno do sistema ao executar a ferramenta.";
    if (!(e instanceof ErroFerramenta)) console.error("[mcp]", nome, e);
    await registrar(chave, nome, ferramenta.acao, resumirArgs(args), mensagem);
    return { isError: true, content: [{ type: "text", text: mensagem }] };
  }
}

/** Trata uma mensagem JSON-RPC. Devolve null para notificações (sem resposta). */
export async function tratarMensagem(chave: Chave, msg: Mensagem): Promise<object | null> {
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    return erro(msg?.id, -32600, "Requisição JSON-RPC inválida.");
  }
  const notificacao = msg.id === undefined || msg.id === null;
  if (notificacao) return null;

  switch (msg.method) {
    case "initialize": {
      const pedida = typeof msg.params?.protocolVersion === "string" ? msg.params.protocolVersion : "";
      return {
        jsonrpc: "2.0",
        id: msg.id,
        result: {
          protocolVersion: VERSOES.includes(pedida) ? pedida : VERSOES[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "escritorio", title: "Escritório — gestão de processos", version: "1.0.0" },
          instructions: INSTRUCOES,
        },
      };
    }
    case "ping":
      return { jsonrpc: "2.0", id: msg.id, result: {} };
    case "tools/list":
      return {
        jsonrpc: "2.0",
        id: msg.id,
        result: {
          tools: ferramentasDa(chave).map((f) => ({
            name: f.name,
            title: f.title,
            description: f.description,
            inputSchema: f.inputSchema,
            annotations: {
              title: f.title,
              readOnlyHint: !f.acao,
              destructiveHint: false,
              idempotentHint: !f.acao || f.name.startsWith("marcar") || f.name === "confirmar_prazo",
              openWorldHint: false,
            },
          })),
        },
      };
    case "tools/call": {
      const r = await chamarFerramenta(chave, msg.params);
      if ("erroProtocolo" in r) return erro(msg.id, -32602, r.erroProtocolo as string);
      return { jsonrpc: "2.0", id: msg.id, result: r };
    }
    case "resources/list":
      return { jsonrpc: "2.0", id: msg.id, result: { resources: [] } };
    case "prompts/list":
      return { jsonrpc: "2.0", id: msg.id, result: { prompts: [] } };
    default:
      return erro(msg.id, -32601, `Método não suportado: ${msg.method}`);
  }
}
