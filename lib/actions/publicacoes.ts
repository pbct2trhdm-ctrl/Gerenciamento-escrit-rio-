"use server";

import { prisma } from "@/lib/prisma";
import { carregarFeriadosLocais } from "@/lib/feriados";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { UFS_BRASIL } from "@/lib/formatacao";
import {
  verificarEImportarPublicacoes,
  vincularPublicacaoAoProcessoId,
  importarHistoricoPublicacoes,
  reprocessarAudienciasPublicacoes,
} from "@/lib/publicacoes";
import { calcularVencimentoPublicacao, gerarPrazoDaPublicacao, completarEmbargosPendentes } from "@/lib/prazo-publicacao";

function textoOuNull(valor: FormDataEntryValue | null): string | null {
  const texto = (valor ?? "").toString().trim();
  return texto === "" ? null : texto;
}

export async function salvarConfiguracaoPublicacoes(formData: FormData) {
  const numeroOab = textoOuNull(formData.get("numeroOab"));
  const seccionalTexto = (formData.get("seccionalOab") ?? "").toString();
  const seccionalOab = (UFS_BRASIL as readonly string[]).includes(seccionalTexto)
    ? seccionalTexto
    : null;
  const horarioConsulta = (formData.get("horarioConsulta") ?? "07:00").toString();

  await prisma.configuracaoPublicacoes.upsert({
    where: { id: 1 },
    update: { numeroOab, seccionalOab, horarioConsulta },
    create: { id: 1, numeroOab, seccionalOab, horarioConsulta },
  });

  revalidatePath("/configuracoes");
  redirect("/configuracoes");
}

export async function vincularPublicacaoManualmente(publicacaoId: string, formData: FormData) {
  const processoId = (formData.get("processoId") ?? "").toString();
  if (!processoId) {
    throw new Error("Processo é obrigatório");
  }

  await vincularPublicacaoAoProcessoId(publicacaoId, processoId);

  revalidatePath("/publicacoes");
  revalidatePath(`/publicacoes/${publicacaoId}`);
  revalidatePath(`/processos/${processoId}`);
  revalidatePath("/");
  redirect(`/publicacoes/${publicacaoId}`);
}

/**
 * Botão "Buscar agora" da tela de Publicações: roda a busca no DJEN na hora,
 * ignorando o horário configurado e o limite de uma vez por dia.
 */
export async function buscarPublicacoesAgora() {
  let destino: string;
  try {
    const resumo = await verificarEImportarPublicacoes(new Date(), { forcar: true });
    destino = resumo.executado
      ? `/publicacoes?busca=ok&novas=${resumo.novas}&audiencias=${resumo.audiencias ?? 0}`
      : `/publicacoes?busca=erro&motivo=${encodeURIComponent(resumo.motivo ?? "Busca não executada.")}`;
  } catch (erro) {
    const motivo = erro instanceof Error ? erro.message : "Erro desconhecido ao consultar o DJEN.";
    console.error("Falha na busca manual de publicações:", erro);
    destino = `/publicacoes?busca=erro&motivo=${encodeURIComponent(motivo)}`;
  }

  revalidatePath("/publicacoes");
  revalidatePath("/", "layout");
  redirect(destino);
}

const TIPOS_PRAZO_PUBLICACAO = ["PETICAO", "RECURSO", "MANIFESTACAO", "OUTRO"] as const;

/**
 * Publicação marcada "prazo a definir": a advogada informa os dias e o
 * sistema calcula o vencimento a partir da data de publicação no DJEN.
 * Como foi definido por ela, o prazo já nasce conferido.
 */
export async function definirPrazoDaPublicacao(publicacaoId: string, formData: FormData) {
  const publicacao = await prisma.publicacao.findUniqueOrThrow({ where: { id: publicacaoId } });
  if (!publicacao.processoId) throw new Error("Vincule a publicação a um processo antes");

  const dias = Number(formData.get("dias"));
  if (!Number.isInteger(dias) || dias < 1 || dias > 365) {
    throw new Error("Informe o número de dias do prazo");
  }
  const contagem = formData.get("contagem") === "DIAS_CORRIDOS" ? "DIAS_CORRIDOS" : "DIAS_UTEIS";
  const daParteContraria = formData.get("daParteContraria") === "on";
  const tipoTexto = (formData.get("tipo") ?? "").toString();
  const tipo = (TIPOS_PRAZO_PUBLICACAO as readonly string[]).includes(tipoTexto)
    ? (tipoTexto as (typeof TIPOS_PRAZO_PUBLICACAO)[number])
    : "MANIFESTACAO";

  const { dataBase, dataFinal } = calcularVencimentoPublicacao(
    publicacao.dataPublicacao,
    dias,
    contagem,
    await carregarFeriadosLocais()
  );

  await prisma.prazo.create({
    data: {
      processoId: publicacao.processoId,
      tipo,
      dataBase,
      dias,
      contagem,
      dataFinal,
      origemPublicacaoId: publicacao.id,
      observacoes: textoOuNull(formData.get("observacoes")),
      ...(daParteContraria ? { status: "PARTE_CONTRARIA" as const } : {}),
    },
  });
  await prisma.publicacao.update({
    where: { id: publicacaoId },
    data: {
      prazoADefinir: false,
      observacaoPrazo: daParteContraria ? "Prazo da parte contrária — registrado só para acompanhamento." : null,
    },
  });

  revalidatePath("/");
  revalidatePath("/prazos");
  revalidatePath(`/processos/${publicacao.processoId}`);
  revalidatePath(`/publicacoes/${publicacaoId}`);
  redirect(`/publicacoes/${publicacaoId}`);
}

/** A advogada conferiu que a publicação não abre prazo: sai do destaque do Dashboard. */
/** A publicação abre prazo só para a parte contrária: nada a cadastrar para o escritório. */
export async function marcarPublicacaoParteContraria(publicacaoId: string) {
  await prisma.publicacao.update({
    where: { id: publicacaoId },
    data: { prazoADefinir: false, observacaoPrazo: "Prazo da parte contrária (marcado à mão) — não abre prazo para o escritório." },
  });
  revalidatePath("/");
  revalidatePath("/publicacoes");
  revalidatePath(`/publicacoes/${publicacaoId}`);
}

export async function marcarPublicacaoSemPrazo(publicacaoId: string) {
  await prisma.publicacao.update({
    where: { id: publicacaoId },
    data: { prazoADefinir: false, observacaoPrazo: null },
  });
  revalidatePath("/");
  revalidatePath(`/publicacoes/${publicacaoId}`);
}

const PERIODOS_HISTORICO = [3, 6, 12, 24];

/** Botão "Importar histórico": publicações da OAB dos últimos N meses. */
export async function importarHistorico(formData: FormData) {
  const mesesInformado = Number(formData.get("meses"));
  const meses = PERIODOS_HISTORICO.includes(mesesInformado) ? mesesInformado : 12;

  let destino: string;
  try {
    const r = await importarHistoricoPublicacoes(meses);
    const qs = new URLSearchParams({
      historico: "ok",
      novas: String(r.novas),
      vinculadas: String(r.vinculadas),
      orfas: String(r.orfas),
      prazos: String(r.prazosCriados + r.prazosADefinir),
      audiencias: String(r.audiencias),
      periodo: r.periodo,
    });
    destino = `/publicacoes?${qs}`;
  } catch (erro) {
    const motivo = erro instanceof Error ? erro.message : "Erro desconhecido ao importar o histórico.";
    console.error("Falha ao importar histórico de publicações:", erro);
    destino = `/publicacoes?historico=erro&motivo=${encodeURIComponent(motivo)}`;
  }

  revalidatePath("/publicacoes");
  revalidatePath("/processos");
  revalidatePath("/", "layout");
  redirect(destino);
}

/** Botão "Buscar audiências nas publicações já importadas". */
export async function buscarAudienciasNasPublicacoes() {
  const r = await reprocessarAudienciasPublicacoes();
  revalidatePath("/publicacoes");
  revalidatePath("/prazos");
  revalidatePath("/");
  redirect(
    `/publicacoes?reprocesso=ok&analisadas=${r.analisadas}&audiencias=${r.criadas + r.redesignadas}`
  );
}

export async function marcarPublicacaoLida(publicacaoId: string) {
  await prisma.publicacao.update({ where: { id: publicacaoId }, data: { lida: true } });
  revalidatePath("/publicacoes");
  revalidatePath("/", "layout");
}

export async function marcarTodasPublicacoesLidas() {
  await prisma.publicacao.updateMany({ where: { lida: false }, data: { lida: true } });
  revalidatePath("/publicacoes");
  revalidatePath("/", "layout");
}

/**
 * Tenta de novo identificar o prazo de publicações vinculadas e ainda sem
 * prazo — por exemplo, as que chegaram antes de o sistema reconhecer
 * sentenças e acórdãos (prazo legal do recurso).
 */
async function reprocessar(ids: string[]) {
  let criados = 0;
  for (const id of ids) {
    if ((await gerarPrazoDaPublicacao(id, null)) === "criado") criados++;
  }
  criados += await completarEmbargosPendentes();
  revalidatePath("/");
  revalidatePath("/publicacoes");
  revalidatePath("/prazos");
  return criados;
}

export async function identificarPrazoNovamente(publicacaoId: string) {
  await reprocessar([publicacaoId]);
  revalidatePath(`/publicacoes/${publicacaoId}`);
  redirect(`/publicacoes/${publicacaoId}`);
}

export async function identificarPrazosPendentesNovamente() {
  const pendentes = await prisma.publicacao.findMany({
    where: { prazoADefinir: true, processoId: { not: null } },
    select: { id: true },
  });
  const criados = await reprocessar(pendentes.map((p) => p.id));
  redirect(`/?filtro=hoje&reprocessadas=${pendentes.length}&criados=${criados}`);
}
