"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { sincronizarProcessoDatajud, verificarDatajud } from "@/lib/datajud";

export async function salvarConfiguracaoDatajud(formData: FormData) {
  const ativo = formData.get("ativo") === "on";
  const chave = (formData.get("chave") ?? "").toString().trim() || null;
  await prisma.configuracaoDatajud.upsert({ where: { id: 1 }, create: { id: 1, ativo, chave }, update: { ativo, chave } });
  revalidatePath("/configuracoes");
  redirect("/configuracoes?datajud=salvo#datajud");
}

/** Botão "Consultar agora" na aba Andamentos do processo. */
export async function consultarDatajudAgora(processoId: string) {
  try {
    await sincronizarProcessoDatajud(processoId);
  } catch {
    // o erro fica gravado no processo (datajudErro) e aparece na tela
  }
  revalidatePath(`/processos/${processoId}`);
}

/** Configurações: consulta agora até 40 processos, mesmo os consultados há pouco. */
export async function consultarTodosDatajud() {
  const resumo = await verificarDatajud(fetch, { forcar: true });
  revalidatePath("/", "layout");
  redirect(`/configuracoes?datajud=ok&consultados=${resumo.consultados}&importados=${resumo.importados}&falhas=${resumo.falhas}#datajud`);
}
