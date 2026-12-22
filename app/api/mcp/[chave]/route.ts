import { chaveAtiva } from "@/lib/assistentes";
import { tratarMensagem } from "@/lib/mcp/servidor";

/**
 * Conector MCP para assistentes de IA (Claude Duet/claude.ai e MUSE da Meta).
 * Endereço: /api/mcp/<chave>. A chave é criada em Configurações → Assistentes de IA.
 * Fica fora da senha de acesso remoto (proxy.ts): a própria chave é a senha.
 */

export const dynamic = "force-dynamic";

const TAMANHO_MAXIMO = 1_000_000;

async function negar() {
  // Atraso fixo: atrapalha quem tenta adivinhar chaves.
  await new Promise((r) => setTimeout(r, 500));
  return Response.json({ erro: "Conector não encontrado." }, { status: 404 });
}

export async function POST(request: Request, { params }: { params: Promise<{ chave: string }> }) {
  const { chave: texto } = await params;
  const chave = await chaveAtiva(texto);
  if (!chave) return negar();

  if (Number(request.headers.get("content-length") ?? 0) > TAMANHO_MAXIMO) {
    return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Requisição grande demais." } }, { status: 413 });
  }
  let corpo: unknown;
  try {
    const bruto = await request.text();
    if (bruto.length > TAMANHO_MAXIMO) throw new Error("grande");
    corpo = JSON.parse(bruto);
  } catch {
    return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "JSON inválido." } }, { status: 400 });
  }

  const lote = Array.isArray(corpo);
  const mensagens = (lote ? corpo : [corpo]) as Parameters<typeof tratarMensagem>[1][];
  if (mensagens.length === 0 || mensagens.length > 20) {
    return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Requisição inválida." } }, { status: 400 });
  }
  const respostas = [];
  for (const m of mensagens) {
    const r = await tratarMensagem(chave, m);
    if (r) respostas.push(r);
  }
  if (respostas.length === 0) return new Response(null, { status: 202 });
  return Response.json(lote ? respostas : respostas[0], { headers: { "Cache-Control": "no-store" } });
}

/** Sem fluxo de eventos do servidor (SSE): só respostas diretas ao POST. */
export async function GET() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}

export async function DELETE() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}
