"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";

function dataDe(texto: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
}

export async function adicionarFeriado(formData: FormData) {
  const data = dataDe((formData.get("data") ?? "").toString());
  const descricao = (formData.get("descricao") ?? "").toString().trim();
  const abrangencia = (formData.get("abrangencia") ?? "").toString().trim() || null;
  if (!data || !descricao) return;
  await prisma.feriadoLocal.upsert({ where: { data }, create: { data, descricao, abrangencia }, update: { descricao, abrangencia } });
  revalidatePath("/configuracoes");
  revalidatePath("/prazos");
}

/** Grava as sugestões marcadas (campo "sugestao" = "AAAA-MM-DD|descrição|abrangência"). */
export async function adicionarSugestoesFeriados(formData: FormData) {
  for (const valor of formData.getAll("sugestao")) {
    const [dia, descricao, abrangencia] = valor.toString().split("|");
    const data = dataDe(dia);
    if (!data || !descricao) continue;
    await prisma.feriadoLocal.upsert({ where: { data }, create: { data, descricao, abrangencia }, update: {} });
  }
  revalidatePath("/configuracoes");
  revalidatePath("/prazos");
}

export async function removerFeriado(id: string) {
  await prisma.feriadoLocal.delete({ where: { id } });
  revalidatePath("/configuracoes");
  revalidatePath("/prazos");
}
