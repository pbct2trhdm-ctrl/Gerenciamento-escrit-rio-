"use server";

import { prisma } from "@/lib/prisma";
import { tentarGarantirPasta } from "@/lib/pastas";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  ORGAOS_PROCESSO_ADMINISTRATIVO,
  TIPOS_POR_ORGAO_ADMINISTRATIVO,
  STATUS_PROCESSO_ADMINISTRATIVO,
  lerValorEmReais,
} from "@/lib/formatacao";
import type { OrgaoProcessoAdministrativo, TipoProcessoAdministrativo, StatusProcessoAdministrativo } from "@/app/generated/prisma/client";

function textoOuNull(valor: FormDataEntryValue | null): string | null {
  const texto = (valor ?? "").toString().trim();
  return texto === "" ? null : texto;
}

function parseData(valor: FormDataEntryValue | null): Date | null {
  const texto = (valor ?? "").toString();
  if (!texto) return null;
  const [ano, mes, dia] = texto.split("-").map(Number);
  return new Date(Date.UTC(ano, (mes || 1) - 1, dia || 1));
}

function validarOrgao(valor: FormDataEntryValue | null): OrgaoProcessoAdministrativo {
  const texto = (valor ?? "").toString();
  return (ORGAOS_PROCESSO_ADMINISTRATIVO as readonly string[]).includes(texto)
    ? (texto as OrgaoProcessoAdministrativo)
    : "INSS";
}

function validarTipo(
  orgao: OrgaoProcessoAdministrativo,
  valor: FormDataEntryValue | null
): TipoProcessoAdministrativo {
  const texto = (valor ?? "").toString();
  const tiposValidos = TIPOS_POR_ORGAO_ADMINISTRATIVO[orgao];
  return tiposValidos.includes(texto) ? (texto as TipoProcessoAdministrativo) : "OUTRO";
}

function validarStatus(valor: FormDataEntryValue | null): StatusProcessoAdministrativo {
  const texto = (valor ?? "").toString();
  return (STATUS_PROCESSO_ADMINISTRATIVO as readonly string[]).includes(texto)
    ? (texto as StatusProcessoAdministrativo)
    : "EM_ANALISE";
}

function dadosFormulario(formData: FormData) {
  const orgao = validarOrgao(formData.get("orgao"));
  return {
    orgao,
    tipo: validarTipo(orgao, formData.get("tipo")),
    numeroProtocolo: textoOuNull(formData.get("numeroProtocolo")),
    status: validarStatus(formData.get("status")),
    dataAbertura: parseData(formData.get("dataAbertura")) ?? new Date(),
    dataDecisao: parseData(formData.get("dataDecisao")),
    valorPedido: lerValorEmReais(formData.get("valorPedido")),
    valorReconhecido: lerValorEmReais(formData.get("valorReconhecido")),
    resumo: textoOuNull(formData.get("resumo")),
    observacoes: textoOuNull(formData.get("observacoes")),
    processoJudicialId: textoOuNull(formData.get("processoJudicialId")),
  };
}

export async function criarProcessoAdministrativo(formData: FormData) {
  const clienteId = (formData.get("clienteId") ?? "").toString();
  if (!clienteId) {
    throw new Error("Cliente é obrigatório");
  }

  const processo = await prisma.processoAdministrativo.create({
    data: {
      clienteId,
      ...dadosFormulario(formData),
    },
  });

  revalidatePath("/processos-administrativos");
  await tentarGarantirPasta({ tipo: "administrativo", id: processo.id });
  redirect(`/processos-administrativos/${processo.id}`);
}

export async function atualizarProcessoAdministrativo(id: string, formData: FormData) {
  const clienteId = (formData.get("clienteId") ?? "").toString();
  if (!clienteId) {
    throw new Error("Cliente é obrigatório");
  }

  await prisma.processoAdministrativo.update({
    where: { id },
    data: {
      clienteId,
      ...dadosFormulario(formData),
    },
  });

  revalidatePath("/processos-administrativos");
  revalidatePath(`/processos-administrativos/${id}`);
  await tentarGarantirPasta({ tipo: "administrativo", id });
  redirect(`/processos-administrativos/${id}`);
}

export async function excluirProcessoAdministrativo(id: string) {
  await prisma.processoAdministrativo.delete({ where: { id } });
  revalidatePath("/processos-administrativos");
  redirect("/processos-administrativos");
}

/**
 * Lê uma linha do cadastro em lote: "protocolo; valor; data" (separados por
 * tabulação — colado do Excel —, ponto e vírgula, barra vertical ou 2+ espaços).
 * A primeira coluna é sempre o protocolo; as demais podem vir em qualquer ordem.
 */
export type LinhaLote = { protocolo: string; valor: number | null; data: Date | null };

function lerLinhaLote(linha: string): LinhaLote | null {
  const texto = linha.trim();
  if (!texto) return null;
  const partes = (/[\t;|]/.test(texto) ? texto.split(/[\t;|]/) : texto.split(/\s{2,}/))
    .map((p) => p.trim())
    .filter(Boolean);
  if (partes.length === 0) return null;
  const [protocolo, ...resto] = partes;
  let valor: number | null = null;
  let data: Date | null = null;
  for (const parte of resto) {
    const d = parte.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
    if (d && !data) {
      const ano = Number(d[3]) < 100 ? 2000 + Number(d[3]) : Number(d[3]);
      data = new Date(Date.UTC(ano, Number(d[2]) - 1, Number(d[1])));
      continue;
    }
    if (valor === null) valor = lerValorEmReais(parte);
  }
  return { protocolo, valor, data };
}

/** Cadastro de vários requerimentos de uma vez (mesmo cliente, órgão e tipo). */
export async function criarProcessosAdministrativosEmLote(formData: FormData) {
  const clienteId = (formData.get("clienteId") ?? "").toString();
  if (!clienteId) throw new Error("Cliente é obrigatório");
  const orgao = validarOrgao(formData.get("orgao"));
  const tipo = validarTipo(orgao, formData.get("tipo"));
  const status = validarStatus(formData.get("status"));
  const dataPadrao = parseData(formData.get("dataAbertura")) ?? new Date();
  const resumo = textoOuNull(formData.get("resumo"));
  const criarPastas = formData.get("criarPastas") === "on";

  const linhas = (formData.get("linhas") ?? "")
    .toString()
    .split(/\r?\n/)
    .map(lerLinhaLote)
    .filter((l): l is LinhaLote => l !== null);

  const existentes = new Set(
    (
      await prisma.processoAdministrativo.findMany({
        where: { clienteId, numeroProtocolo: { not: null } },
        select: { numeroProtocolo: true },
      })
    ).map((p) => p.numeroProtocolo!.trim())
  );

  let criados = 0;
  let repetidos = 0;
  const ids: string[] = [];
  for (const linha of linhas) {
    if (existentes.has(linha.protocolo)) {
      repetidos++;
      continue;
    }
    existentes.add(linha.protocolo);
    const processo = await prisma.processoAdministrativo.create({
      data: {
        clienteId,
        orgao,
        tipo,
        status,
        numeroProtocolo: linha.protocolo,
        valorPedido: linha.valor,
        dataAbertura: linha.data ?? dataPadrao,
        resumo,
      },
    });
    ids.push(processo.id);
    criados++;
  }

  if (criarPastas) {
    for (const id of ids) await tentarGarantirPasta({ tipo: "administrativo", id });
  }

  revalidatePath("/processos-administrativos");
  redirect(`/processos-administrativos?clienteId=${clienteId}&criados=${criados}&repetidos=${repetidos}`);
}

/** Muda o status (e, se informada, a data da decisão) de vários requerimentos de uma vez. */
export async function alterarStatusEmLote(formData: FormData) {
  const ids = formData.getAll("ids").map((v) => v.toString()).filter(Boolean);
  const voltarPara = (formData.get("voltarPara") ?? "/processos-administrativos").toString();
  const destino = voltarPara.startsWith("/processos-administrativos") ? voltarPara : "/processos-administrativos";
  if (ids.length > 0) {
    const dataDecisao = parseData(formData.get("dataDecisao"));
    const reconhecerIntegral = formData.get("reconhecerIntegral") === "on";
    const status = validarStatus(formData.get("status"));
    await prisma.processoAdministrativo.updateMany({
      where: { id: { in: ids } },
      data: { status, ...(dataDecisao ? { dataDecisao } : {}) },
    });
    if (reconhecerIntegral) {
      const processos = await prisma.processoAdministrativo.findMany({
        where: { id: { in: ids }, valorPedido: { not: null } },
        select: { id: true, valorPedido: true },
      });
      for (const p of processos) {
        await prisma.processoAdministrativo.update({
          where: { id: p.id },
          data: { valorReconhecido: p.valorPedido },
        });
      }
    }
  }
  revalidatePath("/processos-administrativos");
  redirect(destino);
}
