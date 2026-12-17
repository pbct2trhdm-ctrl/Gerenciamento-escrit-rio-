"use server";

import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { normalizarTelefoneWhatsapp } from "@/lib/whatsapp";

const PROVEDORES = ["EVOLUTION_API", "Z_API"] as const;

function textoOuNull(valor: FormDataEntryValue | null): string | null {
  const texto = (valor ?? "").toString().trim();
  return texto === "" ? null : texto;
}

export async function salvarConfiguracaoNotificacoes(formData: FormData) {
  // Guarda só dígitos com código do país (ex.: "+55 (91) 98100-9204" → "5591981009204").
  const numeroTexto = textoOuNull(formData.get("numeroWhatsapp"));
  const numeroWhatsapp = numeroTexto
    ? (normalizarTelefoneWhatsapp(numeroTexto) ?? numeroTexto.replace(/\D/g, ""))
    : null;
  const antecedenciaPadraoDias = Number(formData.get("antecedenciaPadraoDias") ?? 3);
  const horarioDisparo = (formData.get("horarioDisparo") ?? "08:00").toString();

  const provedorTexto = (formData.get("provedor") ?? "").toString();
  const provedor = (PROVEDORES as readonly string[]).includes(provedorTexto)
    ? (provedorTexto as (typeof PROVEDORES)[number])
    : null;

  const urlBaseApi = textoOuNull(formData.get("urlBaseApi"));
  const instanciaId = textoOuNull(formData.get("instanciaId"));
  const credencialApi = textoOuNull(formData.get("credencialApi"));
  const clientTokenApi = provedor === "Z_API" ? textoOuNull(formData.get("clientTokenApi")) : null;

  const dados = {
    numeroWhatsapp,
    antecedenciaPadraoDias,
    horarioDisparo,
    provedor,
    urlBaseApi,
    instanciaId,
    credencialApi,
    clientTokenApi,
    lembretesClienteAtivos: formData.get("lembretesClienteAtivos") === "on",
    horasAntesAudiencia: Math.min(168, Math.max(2, Number(formData.get("horasAntesAudiencia")) || 48)),
    horasAntesReuniao: Math.min(168, Math.max(2, Number(formData.get("horasAntesReuniao")) || 24)),
  };

  await prisma.configuracaoNotificacao.upsert({
    where: { id: 1 },
    update: dados,
    create: { id: 1, ...dados },
  });

  revalidatePath("/configuracoes");
  redirect("/configuracoes");
}
