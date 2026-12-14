import type { Prisma } from "@/app/generated/prisma/client";

/**
 * Um processo pode ter vários clientes do escritório, todos no mesmo polo:
 * o principal (Processo.clienteId) e os adicionais (ProcessoCliente).
 */

/** Filtro de processos em que o cliente participa (principal ou adicional). */
export function processosDoCliente(clienteId: string): Prisma.ProcessoWhereInput {
  return { OR: [{ clienteId }, { outrosClientes: { some: { clienteId } } }] };
}

/** Filtro de clientes que participam de algum processo que atende ao filtro. */
export function clientesComProcesso(filtro: Prisma.ProcessoWhereInput): Prisma.ClienteWhereInput {
  return { OR: [{ processos: { some: filtro } }, { processosCompartilhados: { some: { processo: filtro } } }] };
}

/** Inclui os nomes dos clientes adicionais ao buscar processos. */
export const incluirOutrosClientes = {
  outrosClientes: { select: { cliente: { select: { id: true, nome: true } } }, orderBy: { criadoEm: "asc" } },
} as const;

/** Todos os nomes de clientes do processo, o principal primeiro. */
export function nomesDosClientes(processo: {
  cliente: { nome: string };
  outrosClientes?: { cliente: { nome: string } }[];
}): string[] {
  return [processo.cliente.nome, ...(processo.outrosClientes ?? []).map((o) => o.cliente.nome)];
}
