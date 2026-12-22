"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { criarChaveAssistente, enderecoDoConector, normalizarEnderecoPublico } from "@/lib/assistentes";

export type ResultadoNovaChave = { erro?: string; nome?: string; endereco?: string; podeAgir?: boolean } | null;

/** Cria a chave e devolve o endereço do conector — mostrado uma única vez. */
export async function criarChaveDeAssistente(_anterior: ResultadoNovaChave, formData: FormData): Promise<ResultadoNovaChave> {
  const nome = (formData.get("nome") ?? "").toString().trim();
  if (!nome) return { erro: "Escolha o assistente." };
  const enderecoInformado = normalizarEnderecoPublico((formData.get("enderecoPublico") ?? "").toString());
  if (enderecoInformado === null) return { erro: "O endereço público precisa começar com https:// (ex.: https://escritorio.seudominio.com.br)." };
  if (enderecoInformado) {
    await prisma.configuracaoAssistentes.upsert({
      where: { id: 1 },
      create: { id: 1, enderecoPublico: enderecoInformado },
      update: { enderecoPublico: enderecoInformado },
    });
  }
  const podeAgir = formData.get("podeAgir") === "on";
  const { chave } = await criarChaveAssistente(nome, podeAgir);
  const config = await prisma.configuracaoAssistentes.findUnique({ where: { id: 1 } });
  revalidatePath("/configuracoes");
  return { nome, podeAgir, endereco: enderecoDoConector(config?.enderecoPublico, chave) };
}

export async function revogarChaveDeAssistente(id: string) {
  await prisma.chaveAssistente.update({ where: { id }, data: { revogadaEm: new Date() } });
  revalidatePath("/configuracoes");
  redirect("/configuracoes?assistentes=revogada#assistentes");
}

export async function alternarAcoesDoAssistente(id: string) {
  const chave = await prisma.chaveAssistente.findUnique({ where: { id } });
  if (chave && !chave.revogadaEm) {
    await prisma.chaveAssistente.update({ where: { id }, data: { podeAgir: !chave.podeAgir } });
  }
  revalidatePath("/configuracoes");
  redirect("/configuracoes#assistentes");
}
