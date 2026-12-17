import { prisma } from "@/lib/prisma";
import { normalizarTexto } from "@/lib/prazo-publicacao";
import { tipoDeDecisao, type DecisaoRecorrivel } from "@/lib/recurso-publicacao";

/**
 * "O que pede atenção": pontos da carteira que não aparecem como prazo,
 * mas que costumam virar problema se ninguém olhar.
 * Ideia adaptada do Rito (https://github.com/matheusmongarde/rito, licença MIT).
 */

const DIA = 24 * 60 * 60 * 1000;
/** Processo judicial sem nenhuma movimentação há 90 dias pede atenção; há 180, é crítico. */
export const DIAS_PARADO = 90;
export const DIAS_PARADO_CRITICO = 180;
/** Processo administrativo em análise costuma demorar mais: 180 / 365 dias. */
export const DIAS_PARADO_ADM = 180;
export const DIAS_PARADO_ADM_CRITICO = 365;
/** Publicação não lida há mais de 3 dias. */
export const DIAS_PUBLICACAO_ESQUECIDA = 3;
/** Decisões publicadas nos últimos 60 dias que não têm prazo nenhum ligado a elas. */
export const DIAS_DECISAO_SEM_PRAZO = 60;

export type Gravidade = "critico" | "atencao";

export type ProcessoParado = {
  id: string;
  numeroProcesso: string | null;
  cliente: string;
  ultimaMovimentacao: Date;
  origem: string;
  dias: number;
  gravidade: Gravidade;
};

export type AdministrativoParado = {
  id: string;
  numeroProtocolo: string | null;
  cliente: string;
  status: string;
  ultimaMovimentacao: Date;
  dias: number;
  gravidade: Gravidade;
};

export type DecisaoSemPrazo = {
  id: string;
  dataPublicacao: Date;
  processoId: string;
  numeroProcesso: string | null;
  cliente: string;
  decisao: DecisaoRecorrivel;
};

export type PublicacaoEsquecida = {
  id: string;
  dataPublicacao: Date;
  cliente: string | null;
  dias: number;
};

export type ProcessoIncompleto = { id: string; cliente: string; falta: string[] };

export type PontosDeAtencao = {
  parados: ProcessoParado[];
  administrativosParados: AdministrativoParado[];
  decisoesSemPrazo: DecisaoSemPrazo[];
  publicacoesEsquecidas: PublicacaoEsquecida[];
  incompletos: ProcessoIncompleto[];
  total: number;
};

const LABEL_DECISAO: Record<DecisaoRecorrivel, string> = {
  sentenca: "Sentença",
  acordao: "Acórdão",
  monocratica: "Decisão monocrática",
  interlocutoria: "Decisão interlocutória",
};
export function rotuloDecisao(decisao: DecisaoRecorrivel): string {
  return LABEL_DECISAO[decisao];
}

function maisRecente(...datas: (Date | null | undefined)[]): Date {
  return datas.reduce<Date>((a, b) => (b && b > a ? b : a), new Date(0));
}

const diasDesde = (data: Date, agora: Date) => Math.floor((agora.getTime() - data.getTime()) / DIA);

export async function pontosDeAtencao(agora = new Date()): Promise<PontosDeAtencao> {
  const limiteDecisoes = new Date(agora.getTime() - DIAS_DECISAO_SEM_PRAZO * DIA);
  const limitePublicacao = new Date(agora.getTime() - DIAS_PUBLICACAO_ESQUECIDA * DIA);

  const [processos, administrativos, publicacoesDecisao, naoLidas] = await Promise.all([
    prisma.processo.findMany({
      where: { status: "ATIVO" },
      select: {
        id: true,
        numeroProcesso: true,
        tribunal: true,
        poloCliente: true,
        criadoEm: true,
        datajudUltimoMovimento: true,
        cliente: { select: { nome: true } },
        andamentos: { select: { data: true }, orderBy: { data: "desc" }, take: 1 },
        publicacoes: { select: { dataPublicacao: true }, orderBy: { dataPublicacao: "desc" }, take: 1 },
        prazos: { where: { status: "PENDENTE" }, select: { id: true }, take: 1 },
      },
    }),
    prisma.processoAdministrativo.findMany({
      where: { status: { in: ["EM_ANALISE", "EXIGENCIA_PENDENTE", "RECURSO_INTERPOSTO"] } },
      select: {
        id: true,
        numeroProtocolo: true,
        status: true,
        dataAbertura: true,
        criadoEm: true,
        cliente: { select: { nome: true } },
        andamentos: { select: { data: true }, orderBy: { data: "desc" }, take: 1 },
      },
    }),
    prisma.publicacao.findMany({
      where: {
        processoId: { not: null },
        dataPublicacao: { gte: limiteDecisoes },
        prazos: { none: {} },
        observacaoPrazo: null,
        prazoADefinir: false,
        processo: { status: "ATIVO" },
      },
      select: {
        id: true,
        dataPublicacao: true,
        textoPublicacao: true,
        processoId: true,
        processo: { select: { numeroProcesso: true, cliente: { select: { nome: true } } } },
      },
      orderBy: { dataPublicacao: "desc" },
    }),
    prisma.publicacao.findMany({
      where: { lida: false, dataPublicacao: { lt: limitePublicacao } },
      select: { id: true, dataPublicacao: true, processo: { select: { cliente: { select: { nome: true } } } } },
      orderBy: { dataPublicacao: "asc" },
    }),
  ]);

  const parados: ProcessoParado[] = [];
  const incompletos: ProcessoIncompleto[] = [];
  for (const p of processos) {
    const andamento = p.andamentos[0]?.data;
    const publicacao = p.publicacoes[0]?.dataPublicacao;
    const ultima = maisRecente(andamento, publicacao, p.datajudUltimoMovimento, p.criadoEm);
    const origem =
      ultima === andamento
        ? "último andamento"
        : ultima === publicacao
          ? "última publicação"
          : ultima === p.datajudUltimoMovimento
            ? "último movimento no DataJud"
            : "cadastro no sistema";
    const dias = diasDesde(ultima, agora);
    // Com prazo aberto, o processo não está "esquecido": o prazo já cobra a atenção.
    if (dias >= DIAS_PARADO && p.prazos.length === 0) {
      parados.push({
        id: p.id,
        numeroProcesso: p.numeroProcesso,
        cliente: p.cliente.nome,
        ultimaMovimentacao: ultima,
        origem,
        dias,
        gravidade: dias >= DIAS_PARADO_CRITICO ? "critico" : "atencao",
      });
    }
    const falta = [
      !p.numeroProcesso && "número do processo",
      !p.tribunal && "tribunal",
      !p.poloCliente && "polo do cliente",
    ].filter((f): f is string => Boolean(f));
    if (falta.length) incompletos.push({ id: p.id, cliente: p.cliente.nome, falta });
  }
  parados.sort((a, b) => b.dias - a.dias);

  const administrativosParados: AdministrativoParado[] = administrativos
    .map((a) => {
      const ultima = maisRecente(a.andamentos[0]?.data, a.dataAbertura);
      const dias = diasDesde(ultima, agora);
      return {
        id: a.id,
        numeroProtocolo: a.numeroProtocolo,
        cliente: a.cliente.nome,
        status: a.status,
        ultimaMovimentacao: ultima,
        dias,
        gravidade: (dias >= DIAS_PARADO_ADM_CRITICO ? "critico" : "atencao") as Gravidade,
      };
    })
    .filter((a) => a.dias >= DIAS_PARADO_ADM)
    .sort((a, b) => b.dias - a.dias);

  const decisoesSemPrazo: DecisaoSemPrazo[] = [];
  for (const pub of publicacoesDecisao) {
    const decisao = tipoDeDecisao(normalizarTexto(pub.textoPublicacao));
    if (!decisao || !pub.processoId || !pub.processo) continue;
    decisoesSemPrazo.push({
      id: pub.id,
      dataPublicacao: pub.dataPublicacao,
      processoId: pub.processoId,
      numeroProcesso: pub.processo.numeroProcesso,
      cliente: pub.processo.cliente.nome,
      decisao,
    });
  }

  const publicacoesEsquecidas = naoLidas.map((p) => ({
    id: p.id,
    dataPublicacao: p.dataPublicacao,
    cliente: p.processo?.cliente.nome ?? null,
    dias: diasDesde(p.dataPublicacao, agora),
  }));

  return {
    parados,
    administrativosParados,
    decisoesSemPrazo,
    publicacoesEsquecidas,
    incompletos,
    total:
      parados.length +
      administrativosParados.length +
      decisoesSemPrazo.length +
      publicacoesEsquecidas.length +
      incompletos.length,
  };
}
