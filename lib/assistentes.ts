import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";

/**
 * Chaves dos assistentes de IA de fora (Claude Duet/claude.ai, MUSE da Meta).
 *
 * O assistente fala com o sistema pelo conector MCP em /api/mcp/<chave>. A chave
 * vai no próprio endereço porque os dois aplicativos aceitam conector sem login
 * à parte; quem não tem o endereço completo não entra. Só o hash da chave fica
 * no banco: a chave aparece uma única vez, na hora de criar.
 */

const PREFIXO = "esc_";

export const hashDaChave = (chave: string) => createHash("sha256").update(chave).digest("hex");

export async function criarChaveAssistente(nome: string, podeAgir: boolean) {
  const chave = PREFIXO + randomBytes(24).toString("base64url");
  const registro = await prisma.chaveAssistente.create({
    data: { nome: nome.trim().slice(0, 60) || "Assistente", chaveHash: hashDaChave(chave), final: chave.slice(-4), podeAgir },
  });
  return { chave, registro };
}

/** Chave válida e não revogada; atualiza o "último uso" (no máximo a cada minuto). */
export async function chaveAtiva(chave: string) {
  if (!chave.startsWith(PREFIXO) || chave.length < 20 || chave.length > 80) return null;
  const registro = await prisma.chaveAssistente.findUnique({ where: { chaveHash: hashDaChave(chave) } });
  if (!registro || registro.revogadaEm) return null;
  if (!registro.ultimoUsoEm || Date.now() - registro.ultimoUsoEm.getTime() > 60_000) {
    await prisma.chaveAssistente.update({ where: { id: registro.id }, data: { ultimoUsoEm: new Date() } });
  }
  return registro;
}

/** Endereço do conector para colar no Claude ou no MUSE. */
export function enderecoDoConector(enderecoPublico: string | null | undefined, chave: string): string {
  const base = (enderecoPublico ?? "").trim().replace(/\/+$/, "") || "https://SEU-ENDERECO";
  return `${base}/api/mcp/${chave}`;
}

/** Aceita só https:// (ou http:// local, para teste). Devolve null se inválido. */
export function normalizarEnderecoPublico(valor: string): string | null {
  const texto = valor.trim().replace(/\/+$/, "");
  if (!texto) return "";
  try {
    const url = new URL(/^https?:\/\//i.test(texto) ? texto : `https://${texto}`);
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (url.protocol !== "https:" && !local) return null;
    return `${url.protocol}//${url.host}`;
  } catch {
    return null;
  }
}
