"use server";

import { prisma } from "@/lib/prisma";
import { tentarGarantirPasta } from "@/lib/pastas";
import { lerDemonstrativo, rotuloCampo, exibirValorCampo, chaveNormalizada, lerPeriodoDigitado } from "@/lib/demonstrativo";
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

function periodoDoFormulario(formData: FormData) {
  const periodo = lerPeriodoDigitado((formData.get("periodo") ?? "").toString());
  return { competenciaInicio: periodo?.inicio ?? null, competenciaFim: periodo?.fim ?? null };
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
    ...periodoDoFormulario(formData),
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

const MARCA_DEMONSTRATIVO = "— Dados do demonstrativo —";
/** Campos do demonstrativo que já têm lugar próprio (não vão para as observações). */
const CAMPOS_PROPRIOS = new Set([
  "cliente", "nome", "cpf", "cpf_cnpj", "total_pedido", "valor_pedido", "tipo_credito", "justificativa",
  "protocolo", "numero_protocolo", "per_dcomp",
]);

function soDigitos(texto: string | null | undefined): string {
  return (texto ?? "").replace(/\D/g, "");
}

/**
 * Importa um demonstrativo colado (dados + tabela por competência) para um
 * processo administrativo: existente (processoId) ou novo — neste caso acha o
 * cliente pelo CPF/CNPJ ou nome, e o cadastra se não existir.
 */
export async function importarDemonstrativo(formData: FormData) {
  const processoIdExistente = textoOuNull(formData.get("processoId"));
  const texto = (formData.get("texto") ?? "").toString();
  const voltar = `/processos-administrativos/importar${processoIdExistente ? `?processoId=${processoIdExistente}&` : "?"}`;
  const { dados, linhas } = lerDemonstrativo(texto);
  if (linhas.length === 0 && Object.keys(dados).length === 0) {
    redirect(`${voltar}erro=vazio`);
  }

  const totalLinhas = linhas.reduce((a, l) => a + (l.valorPedido ?? 0), 0);
  const valorPedido =
    lerValorEmReais(dados.total_pedido ?? dados.valor_pedido) ??
    (linhas.some((l) => l.valorPedido != null) ? Math.round(totalLinhas * 100) / 100 : null);
  const resumo = [dados.tipo_credito, dados.justificativa].filter(Boolean).join(" — ") || null;
  const extras = Object.entries(dados)
    .filter(([chave]) => !CAMPOS_PROPRIOS.has(chave))
    .map(([chave, valor]) => `${rotuloCampo(chave)}: ${exibirValorCampo(chave, valor)}`);
  const blocoObservacoes = extras.length ? `${MARCA_DEMONSTRATIVO}\n${extras.join("\n")}` : null;
  const protocolo = textoOuNull(formData.get("numeroProtocolo")) ?? dados.protocolo ?? dados.numero_protocolo ?? dados.per_dcomp ?? null;

  let id: string;
  if (processoIdExistente) {
    const atual = await prisma.processoAdministrativo.findUnique({ where: { id: processoIdExistente } });
    if (!atual) redirect(`${voltar}erro=processo`);
    const semBlocoAntigo = (atual.observacoes ?? "").split(MARCA_DEMONSTRATIVO)[0].trim();
    await prisma.processoAdministrativo.update({
      where: { id: atual.id },
      data: {
        ...(valorPedido != null ? { valorPedido } : {}),
        ...(resumo && !atual.resumo ? { resumo } : {}),
        ...(protocolo && !atual.numeroProtocolo ? { numeroProtocolo: protocolo } : {}),
        ...(blocoObservacoes
          ? { observacoes: [semBlocoAntigo, blocoObservacoes].filter(Boolean).join("\n\n") }
          : {}),
      },
    });
    id = atual.id;
  } else {
    const nome = (dados.cliente ?? dados.nome ?? "").trim();
    const documento = dados.cpf ?? dados.cpf_cnpj ?? dados.cnpj ?? "";
    const digitos = soDigitos(documento);
    const clientes = await prisma.cliente.findMany({ select: { id: true, nome: true, cpfCnpj: true } });
    let cliente =
      (digitos && clientes.find((c) => soDigitos(c.cpfCnpj) === digitos)) ||
      (nome && clientes.find((c) => chaveNormalizada(c.nome) === chaveNormalizada(nome))) ||
      null;
    if (!cliente) {
      if (!nome) redirect(`${voltar}erro=cliente`);
      cliente = await prisma.cliente.create({
        data: { nome, tipo: digitos.length === 14 ? "PJ" : "PF", cpfCnpj: documento || null },
        select: { id: true, nome: true, cpfCnpj: true },
      });
    } else if (!cliente.cpfCnpj && documento) {
      await prisma.cliente.update({ where: { id: cliente.id }, data: { cpfCnpj: documento } });
    }
    const orgao = validarOrgao(formData.get("orgao"));
    const processo = await prisma.processoAdministrativo.create({
      data: {
        clienteId: cliente.id,
        orgao,
        tipo: validarTipo(orgao, formData.get("tipo")),
        status: validarStatus(formData.get("status")),
        numeroProtocolo: protocolo,
        dataAbertura: parseData(formData.get("dataAbertura")) ?? new Date(),
        valorPedido,
        resumo,
        observacoes: blocoObservacoes,
      },
    });
    id = processo.id;
  }

  if (linhas.length > 0) {
    await prisma.$transaction([
      prisma.competenciaPedido.deleteMany({ where: { processoAdministrativoId: id } }),
      prisma.competenciaPedido.createMany({
        data: linhas.map((l, ordem) => ({
          processoAdministrativoId: id,
          ordem,
          competencia: l.competencia,
          valorPedido: l.valorPedido,
          riscoPrescricao: l.riscoPrescricao,
          colunas: JSON.stringify(l.colunas),
        })),
      }),
    ]);
  }

  revalidatePath("/processos-administrativos");
  revalidatePath(`/processos-administrativos/${id}`);
  if (!processoIdExistente) await tentarGarantirPasta({ tipo: "administrativo", id });
  redirect(`/processos-administrativos/${id}#demonstrativo`);
}

/** Grava período e restituição pedida dos requerimentos marcados na comparação com o demonstrativo. */
export async function aplicarComparacaoDemonstrativo(formData: FormData) {
  const clienteId = (formData.get("clienteId") ?? "").toString();
  const ids = formData.getAll("id").map((v) => v.toString()).filter(Boolean);
  let atualizados = 0;
  for (const id of ids) {
    if (formData.get(`aplicar_${id}`) !== "on") continue;
    const periodo = lerPeriodoDigitado((formData.get(`periodo_${id}`) ?? "").toString());
    const valor = lerValorEmReais(formData.get(`valor_${id}`));
    await prisma.processoAdministrativo.update({
      where: { id },
      data: {
        ...(periodo ? { competenciaInicio: periodo.inicio, competenciaFim: periodo.fim } : {}),
        ...(valor != null ? { valorPedido: valor } : {}),
      },
    });
    atualizados++;
  }
  revalidatePath("/processos-administrativos");
  redirect(`/processos-administrativos?clienteId=${clienteId}&comparados=${atualizados}`);
}
