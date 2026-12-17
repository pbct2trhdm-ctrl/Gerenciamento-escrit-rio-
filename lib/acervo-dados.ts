import { prisma } from "@/lib/prisma";
import { normalizarTexto } from "@/lib/prazo-publicacao";
import { tipoDeDecisao, type DecisaoRecorrivel } from "@/lib/recurso-publicacao";
import { favoravelAoCliente, resultadoDaDecisao, resumoDoDispositivo, type ResultadoDecisao } from "@/lib/acervo";

export type DecisaoDoAcervo = {
  chave: string;
  origem: "publicacao" | "andamento";
  href: string;
  data: Date;
  tipo: DecisaoRecorrivel;
  resultado: ResultadoDecisao | null;
  favoravel: boolean | null;
  orgao: string | null;
  processoId: string | null;
  numeroProcesso: string | null;
  area: string | null;
  areaOutraDescricao: string | null;
  tribunal: string | null;
  cliente: string | null;
  resumo: string;
  /** Texto normalizado, para a busca por palavra. */
  textoBusca: string;
};

const TIPO_ANDAMENTO: Record<string, DecisaoRecorrivel> = {
  SENTENCA: "sentenca",
  DECISAO: "interlocutoria",
  JULGAMENTO_RECURSO: "acordao",
};

const SELECAO_PROCESSO = {
  id: true,
  numeroProcesso: true,
  area: true,
  areaOutraDescricao: true,
  tribunal: true,
  poloCliente: true,
  cliente: { select: { nome: true } },
} as const;

/** Todas as decisões recebidas: publicações do DJEN reconhecidas como decisão + andamentos de sentença/decisão/julgamento. */
export async function carregarAcervo(): Promise<DecisaoDoAcervo[]> {
  const [publicacoes, andamentos] = await Promise.all([
    prisma.publicacao.findMany({
      select: {
        id: true,
        dataPublicacao: true,
        textoPublicacao: true,
        tribunalOrgao: true,
        processo: { select: SELECAO_PROCESSO },
      },
      orderBy: { dataPublicacao: "desc" },
    }),
    prisma.andamento.findMany({
      where: { tipo: { in: ["SENTENCA", "DECISAO", "JULGAMENTO_RECURSO"] }, processoId: { not: null } },
      select: { id: true, data: true, tipo: true, descricao: true, processo: { select: SELECAO_PROCESSO } },
      orderBy: { data: "desc" },
    }),
  ]);

  const lista: DecisaoDoAcervo[] = [];
  for (const p of publicacoes) {
    const texto = normalizarTexto(p.textoPublicacao);
    const tipo = tipoDeDecisao(texto);
    if (!tipo) continue;
    const resultado = resultadoDaDecisao(texto);
    lista.push({
      chave: `p-${p.id}`,
      origem: "publicacao",
      href: `/publicacoes/${p.id}`,
      data: p.dataPublicacao,
      tipo,
      resultado,
      favoravel: favoravelAoCliente(resultado, p.processo?.poloCliente ?? null),
      orgao: p.tribunalOrgao,
      processoId: p.processo?.id ?? null,
      numeroProcesso: p.processo?.numeroProcesso ?? null,
      area: p.processo?.area ?? null,
      areaOutraDescricao: p.processo?.areaOutraDescricao ?? null,
      tribunal: p.processo?.tribunal ?? null,
      cliente: p.processo?.cliente.nome ?? null,
      resumo: resumoDoDispositivo(p.textoPublicacao, texto),
      textoBusca: texto,
    });
  }
  for (const a of andamentos) {
    if (!a.processo) continue;
    const texto = normalizarTexto(a.descricao);
    const resultado = resultadoDaDecisao(texto);
    lista.push({
      chave: `a-${a.id}`,
      origem: "andamento",
      href: `/processos/${a.processo.id}`,
      data: a.data,
      tipo: tipoDeDecisao(texto) ?? TIPO_ANDAMENTO[a.tipo],
      resultado,
      favoravel: favoravelAoCliente(resultado, a.processo.poloCliente),
      orgao: null,
      processoId: a.processo.id,
      numeroProcesso: a.processo.numeroProcesso,
      area: a.processo.area,
      areaOutraDescricao: a.processo.areaOutraDescricao,
      tribunal: a.processo.tribunal,
      cliente: a.processo.cliente.nome,
      resumo: resumoDoDispositivo(a.descricao, texto),
      textoBusca: texto,
    });
  }
  return lista.sort((x, y) => y.data.getTime() - x.data.getTime());
}
