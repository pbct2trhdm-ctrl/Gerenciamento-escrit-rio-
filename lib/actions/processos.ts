"use server";

import { prisma } from "@/lib/prisma";
import { tentarGarantirPasta } from "@/lib/pastas";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { TODOS_TRIBUNAIS } from "@/lib/tribunais";
import { RITOS_POR_JURISDICAO, GRAUS_PROCESSO } from "@/lib/formatacao";
import { revisarPrazosGeradosDoProcesso } from "@/lib/prazo-publicacao";
import type { Tribunal, Jurisdicao, Rito } from "@/app/generated/prisma/client";

const AREAS = [
  "CIVEL",
  "TRABALHISTA",
  "PREVIDENCIARIO",
  "TRIBUTARIO",
  "PENAL",
  "EMPRESARIAL",
  "FAMILIA_SUCESSOES",
  "CONSUMIDOR",
  "ADMINISTRATIVO",
  "ELEITORAL",
  "AMBIENTAL",
  "IMOBILIARIO",
  "OUTRO",
] as const;
const STATUS = ["ATIVO", "SUSPENSO", "ARQUIVADO", "ENCERRADO"] as const;
const JURISDICOES = ["JUIZADO_ESPECIAL", "JUSTICA_COMUM"] as const;
const RITOS = ["SUMARIO", "SUMARISSIMO", "ORDINARIO"] as const;

function textoOuNull(valor: FormDataEntryValue | null): string | null {
  const texto = (valor ?? "").toString().trim();
  return texto === "" ? null : texto;
}

function validarArea(valor: FormDataEntryValue | null) {
  const texto = (valor ?? "").toString();
  return (AREAS as readonly string[]).includes(texto)
    ? (texto as (typeof AREAS)[number])
    : "OUTRO";
}

function validarStatus(valor: FormDataEntryValue | null) {
  const texto = (valor ?? "").toString();
  return (STATUS as readonly string[]).includes(texto)
    ? (texto as (typeof STATUS)[number])
    : "ATIVO";
}

function validarTribunal(valor: FormDataEntryValue | null): Tribunal | null {
  const texto = (valor ?? "").toString();
  return TODOS_TRIBUNAIS.includes(texto) ? (texto as Tribunal) : null;
}

function dadosArea(formData: FormData) {
  const area = validarArea(formData.get("area"));
  return {
    area,
    areaOutraDescricao:
      area === "OUTRO" ? textoOuNull(formData.get("areaOutraDescricao")) : null,
  };
}

function dadosJurisdicaoRito(formData: FormData) {
  const jurisdicaoTexto = (formData.get("jurisdicao") ?? "").toString();
  const jurisdicao = (JURISDICOES as readonly string[]).includes(jurisdicaoTexto)
    ? (jurisdicaoTexto as Jurisdicao)
    : null;

  const ritoTexto = (formData.get("rito") ?? "").toString();
  const ritosValidos: readonly string[] = jurisdicao
    ? RITOS_POR_JURISDICAO[jurisdicao]
    : RITOS;
  const rito =
    (RITOS as readonly string[]).includes(ritoTexto) && ritosValidos.includes(ritoTexto)
      ? (ritoTexto as Rito)
      : null;

  return { jurisdicao, rito };
}

function validarPolo(valor: FormDataEntryValue | null) {
  const texto = (valor ?? "").toString();
  return texto === "ATIVO" || texto === "PASSIVO" ? texto : null;
}

function validarGrau(valor: FormDataEntryValue | null) {
  const texto = (valor ?? "").toString();
  return (GRAUS_PROCESSO as readonly string[]).includes(texto)
    ? (texto as (typeof GRAUS_PROCESSO)[number])
    : "PRIMEIRO_GRAU";
}

/** Valor da causa em reais (aceita "35200.50" ou "35.200,50"); vazio → null. */
function valorCausaDe(valor: FormDataEntryValue | null): number | null {
  let texto = (valor ?? "").toString().trim().replace(/[R$\s]/g, "");
  if (!texto) return null;
  if (texto.includes(",")) texto = texto.replace(/\./g, "").replace(",", ".");
  const numero = Number(texto);
  return Number.isFinite(numero) && numero >= 0 ? Math.round(numero * 100) / 100 : null;
}

/** Valor da causa e justiça gratuita do formulário do processo. */
function dadosValorGratuidade(formData: FormData) {
  return {
    valorCausa: valorCausaDe(formData.get("valorCausa")),
    gratuidadeCliente: formData.get("gratuidadeCliente") === "on",
    gratuidadeParteContraria: formData.get("gratuidadeParteContraria") === "on",
  };
}

/** Clientes adicionais do formulário (sem repetir o principal). */
function outrosClientesDe(formData: FormData, principalId: string): string[] {
  return [...new Set(formData.getAll("outrosClientes").map((v) => v.toString()).filter((id) => id && id !== principalId))];
}

export async function criarProcesso(formData: FormData) {
  const clienteId = (formData.get("clienteId") ?? "").toString();
  if (!clienteId) {
    throw new Error("Cliente é obrigatório");
  }

  const processo = await prisma.processo.create({
    data: {
      clienteId,
      numeroProcesso: textoOuNull(formData.get("numeroProcesso")),
      ...dadosArea(formData),
      ...dadosJurisdicaoRito(formData),
      tribunal: validarTribunal(formData.get("tribunal")),
      vara: textoOuNull(formData.get("vara")),
      comarca: textoOuNull(formData.get("comarca")),
      status: validarStatus(formData.get("status")),
      grau: validarGrau(formData.get("grau")),
      poloCliente: validarPolo(formData.get("poloCliente")),
      resumo: textoOuNull(formData.get("resumo")),
      ...dadosValorGratuidade(formData),
      outrosClientes: { create: outrosClientesDe(formData, clienteId).map((id) => ({ clienteId: id })) },
    },
  });

  revalidatePath("/processos");
  revalidatePath("/clientes", "layout");
  await tentarGarantirPasta({ tipo: "processo", id: processo.id });
  redirect(`/processos/${processo.id}`);
}

export async function atualizarProcesso(id: string, formData: FormData) {
  const clienteId = (formData.get("clienteId") ?? "").toString();
  if (!clienteId) {
    throw new Error("Cliente é obrigatório");
  }

  await prisma.processo.update({
    where: { id },
    data: {
      clienteId,
      numeroProcesso: textoOuNull(formData.get("numeroProcesso")),
      ...dadosArea(formData),
      ...dadosJurisdicaoRito(formData),
      tribunal: validarTribunal(formData.get("tribunal")),
      vara: textoOuNull(formData.get("vara")),
      comarca: textoOuNull(formData.get("comarca")),
      status: validarStatus(formData.get("status")),
      grau: validarGrau(formData.get("grau")),
      poloCliente: validarPolo(formData.get("poloCliente")),
      resumo: textoOuNull(formData.get("resumo")),
      ...dadosValorGratuidade(formData),
      outrosClientes: {
        deleteMany: {},
        create: outrosClientesDe(formData, clienteId).map((idCliente) => ({ clienteId: idCliente })),
      },
    },
  });

  // Polo do cliente informado: remove prazos "a conferir" gerados de
  // publicações que eram da parte contrária.
  await revisarPrazosGeradosDoProcesso(id);

  revalidatePath("/processos");
  revalidatePath(`/processos/${id}`);
  revalidatePath("/clientes", "layout");
  revalidatePath("/prazos");
  revalidatePath("/");
  await tentarGarantirPasta({ tipo: "processo", id });
  redirect(`/processos/${id}`);
}

export async function excluirProcesso(id: string) {
  const processo = await prisma.processo.delete({ where: { id } });
  revalidatePath("/processos");
  revalidatePath(`/clientes/${processo.clienteId}`);
  redirect(`/clientes/${processo.clienteId}`);
}
