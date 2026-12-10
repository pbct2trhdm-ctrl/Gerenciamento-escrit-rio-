import { prisma } from "@/lib/prisma";
import { calcularDataFinal, isoDia, type TipoContagem } from "@/lib/prazos";
import { calcularVencimentoPublicacao } from "@/lib/prazo-publicacao";
import { carregarFeriadosLocais } from "@/lib/feriados";
import { tituloPrazo } from "@/lib/exibicao-prazo";

/**
 * Prazos pendentes cujo vencimento muda com as regras atuais de contagem
 * (suspensão de 20/12 a 20/01, recesso sem expediente, feriados locais).
 * Os cadastrados antes dessas regras podem ter vencimento cedo demais.
 */
export type PrazoRecalculado = {
  id: string;
  titulo: string;
  cliente: string;
  numeroProcesso: string | null;
  processoId: string;
  dias: number;
  contagem: TipoContagem;
  dataBaseAtual: Date;
  dataBaseNova: Date;
  dataFinalAtual: Date;
  dataFinalNova: Date;
};

export async function prazosParaRecalcular(): Promise<PrazoRecalculado[]> {
  const extras = await carregarFeriadosLocais();
  const prazos = await prisma.prazo.findMany({
    where: { status: "PENDENTE", tipo: { not: "AUDIENCIA" }, dias: { not: null }, dataBase: { not: null } },
    include: {
      origemPublicacao: { select: { dataPublicacao: true } },
      processo: { select: { id: true, numeroProcesso: true, cliente: { select: { nome: true } } } },
    },
    orderBy: { dataFinal: "asc" },
  });

  const saida: PrazoRecalculado[] = [];
  for (const p of prazos) {
    const contagem = (p.contagem ?? "DIAS_UTEIS") as TipoContagem;
    const novo = p.origemPublicacao
      ? calcularVencimentoPublicacao(p.origemPublicacao.dataPublicacao, p.dias!, contagem, extras)
      : { dataBase: p.dataBase!, dataFinal: calcularDataFinal(p.dataBase!, p.dias!, contagem, extras) };
    // As regras novas só acrescentam dias sem contagem: o vencimento correto
    // nunca é anterior. Se for, o prazo foi ajustado à mão — não mexe.
    if (isoDia(novo.dataFinal) <= isoDia(p.dataFinal)) continue;
    saida.push({
      id: p.id,
      titulo: tituloPrazo(p).titulo,
      cliente: p.processo.cliente.nome,
      numeroProcesso: p.processo.numeroProcesso,
      processoId: p.processo.id,
      dias: p.dias!,
      contagem,
      dataBaseAtual: p.dataBase!,
      dataBaseNova: novo.dataBase,
      dataFinalAtual: p.dataFinal,
      dataFinalNova: novo.dataFinal,
    });
  }
  return saida;
}
