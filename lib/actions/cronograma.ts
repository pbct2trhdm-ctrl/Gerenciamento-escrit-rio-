"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { MODELOS_CRONOGRAMA } from "@/lib/cronograma";
import { hojeComoData } from "@/lib/datas";

function dataDe(valor: FormDataEntryValue | null): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((valor ?? "").toString());
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
}

const atualizarTela = (processoId: string) => revalidatePath(`/processos/${processoId}`);

/** Monta o cronograma do processo a partir de um modelo e da data de início. */
export async function criarCronograma(processoId: string, formData: FormData) {
  const modelo = MODELOS_CRONOGRAMA.find((m) => m.id === formData.get("modelo"));
  const inicio = dataDe(formData.get("inicio")) ?? hojeComoData();
  if (!modelo) return;
  await prisma.$transaction([
    prisma.etapaCronograma.deleteMany({ where: { processoId } }),
    ...modelo.etapas.map(([nome, duracaoDias, paralela], ordem) =>
      prisma.etapaCronograma.create({
        data: { processoId, ordem, nome, duracaoDias, paralela: Boolean(paralela), previstaFixada: ordem === 0 ? inicio : null },
      })
    ),
  ]);
  atualizarTela(processoId);
}

/** Marca a etapa como concluída (hoje ou na data informada). */
export async function concluirEtapa(etapaId: string, formData: FormData) {
  const data = dataDe(formData.get("data")) ?? hojeComoData();
  const etapa = await prisma.etapaCronograma.update({ where: { id: etapaId }, data: { dataRealizada: data } });
  atualizarTela(etapa.processoId);
}

export async function desfazerConclusao(etapaId: string) {
  const etapa = await prisma.etapaCronograma.update({ where: { id: etapaId }, data: { dataRealizada: null } });
  atualizarTela(etapa.processoId);
}

/** Ajusta a previsão e a data prometida ao cliente (vazias = volta ao cálculo / sem promessa). */
export async function ajustarEtapa(etapaId: string, formData: FormData) {
  const atual = await prisma.etapaCronograma.findUniqueOrThrow({ where: { id: etapaId } });
  const prevista = dataDe(formData.get("prevista"));
  const etapa = await prisma.etapaCronograma.update({
    where: { id: etapaId },
    data: {
      // A 1ª etapa guarda a data de início do cronograma: não pode ficar vazia.
      previstaFixada: atual.ordem === 0 ? (prevista ?? atual.previstaFixada) : prevista,
      dataPrometida: dataDe(formData.get("prometida")),
    },
  });
  atualizarTela(etapa.processoId);
}

export async function excluirCronograma(processoId: string) {
  await prisma.etapaCronograma.deleteMany({ where: { processoId } });
  atualizarTela(processoId);
}
