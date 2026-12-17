import { prisma } from "@/lib/prisma";
import { carregarAcervo } from "@/lib/acervo-dados";
import { formatarArea } from "@/lib/formatacao";

/**
 * Jurimetria da carteira: números do próprio escritório (não dos tribunais).
 * Ideia adaptada do Rito (https://github.com/matheusmongarde/rito, licença MIT).
 */

export type Linha = { rotulo: string; valor: number; detalhe?: string; href?: string };

const DIA = 24 * 60 * 60 * 1000;

function contar<T>(lista: T[], chave: (item: T) => string | null): Map<string, number> {
  const mapa = new Map<string, number>();
  for (const item of lista) {
    const k = chave(item);
    if (k) mapa.set(k, (mapa.get(k) ?? 0) + 1);
  }
  return mapa;
}

const ordenar = (linhas: Linha[]) => linhas.sort((a, b) => b.valor - a.valor || a.rotulo.localeCompare(b.rotulo));

export function mediana(valores: number[]): number | null {
  if (!valores.length) return null;
  const v = [...valores].sort((a, b) => a - b);
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : Math.round((v[m - 1] + v[m]) / 2);
}

/** Ano de ajuizamento pelo número CNJ (NNNNNNN-DD.AAAA.J.TR.OOOO). */
export function anoDoNumeroCnj(numero: string | null): number | null {
  const m = numero?.match(/\d{7}-?\d{2}\.?(\d{4})\.?\d\.?\d{2}\.?\d{4}/);
  const ano = m ? Number(m[1]) : null;
  return ano && ano >= 1990 && ano <= 2100 ? ano : null;
}

export async function calcularJurimetria() {
  const [processos, administrativos, acervo] = await Promise.all([
    prisma.processo.findMany({
      select: {
        id: true,
        area: true,
        areaOutraDescricao: true,
        tribunal: true,
        comarca: true,
        status: true,
        valorCausa: true,
        numeroProcesso: true,
        criadoEm: true,
        clienteId: true,
        cliente: { select: { nome: true } },
        andamentos: { select: { data: true }, orderBy: { data: "asc" }, take: 1 },
        publicacoes: { select: { dataPublicacao: true }, orderBy: { dataPublicacao: "asc" }, take: 1 },
      },
    }),
    prisma.processoAdministrativo.findMany({
      select: { orgao: true, status: true, valorPedido: true, valorReconhecido: true },
    }),
    carregarAcervo(),
  ]);

  const ativos = processos.filter((p) => p.status === "ATIVO" || p.status === "SUSPENSO");
  const valorCausas = ativos.reduce((t, p) => t + (p.valorCausa ?? 0), 0);
  const semValor = ativos.filter((p) => p.valorCausa == null).length;

  // Por área: ativos (valor) e total (detalhe).
  const areaDe = (p: (typeof processos)[number]) => formatarArea(p.area, p.areaOutraDescricao);
  const totalPorArea = contar(processos, areaDe);
  const porArea = ordenar(
    [...contar(ativos, areaDe).entries()].map(([rotulo, valor]) => ({
      rotulo,
      valor,
      detalhe: `${totalPorArea.get(rotulo)} no total`,
    }))
  );
  const porTribunal = ordenar([...contar(ativos, (p) => p.tribunal).entries()].map(([rotulo, valor]) => ({ rotulo, valor })));
  const porComarca = ordenar([...contar(ativos, (p) => p.comarca?.trim() || null).entries()].map(([rotulo, valor]) => ({ rotulo, valor })));

  // Concentração por cliente (processos ativos).
  const clientes = new Map<string, { nome: string; n: number; valor: number }>();
  for (const p of ativos) {
    const c = clientes.get(p.clienteId) ?? { nome: p.cliente.nome, n: 0, valor: 0 };
    c.n += 1;
    c.valor += p.valorCausa ?? 0;
    clientes.set(p.clienteId, c);
  }
  const porCliente: Linha[] = ordenar(
    [...clientes.entries()].map(([id, c]) => ({
      rotulo: c.nome,
      valor: c.n,
      detalhe: `${Math.round((c.n / Math.max(1, ativos.length)) * 100)}% da carteira`,
      href: `/clientes/${id}`,
    }))
  );
  const maiorCliente = porCliente[0] ? porCliente[0].valor / Math.max(1, ativos.length) : 0;

  // Ano de ajuizamento (número CNJ).
  const porAno = [...contar(processos, (p) => String(anoDoNumeroCnj(p.numeroProcesso) ?? "")).entries()]
    .map(([rotulo, valor]) => ({ rotulo, valor }))
    .sort((a, b) => Number(b.rotulo) - Number(a.rotulo));

  // Tempo até a sentença: do primeiro registro do processo (andamento, publicação ou cadastro)
  // até a primeira sentença conhecida.
  const primeiraSentenca = new Map<string, Date>();
  for (const d of acervo) {
    if (d.tipo !== "sentenca" || !d.processoId) continue;
    const atual = primeiraSentenca.get(d.processoId);
    if (!atual || d.data < atual) primeiraSentenca.set(d.processoId, d.data);
  }
  const diasPorArea = new Map<string, number[]>();
  const todosDias: number[] = [];
  for (const p of processos) {
    const sentenca = primeiraSentenca.get(p.id);
    if (!sentenca) continue;
    const ano = anoDoNumeroCnj(p.numeroProcesso);
    const candidatos = [p.andamentos[0]?.data, p.publicacoes[0]?.dataPublicacao, p.criadoEm].filter(
      (d): d is Date => !!d && d < sentenca
    );
    // Sem registro anterior à sentença, usa 1º de julho do ano do número CNJ (meio do ano).
    if (!candidatos.length && ano) candidatos.push(new Date(Date.UTC(ano, 6, 1)));
    if (!candidatos.length) continue;
    const inicio = new Date(Math.min(...candidatos.map((d) => d.getTime())));
    const dias = Math.round((sentenca.getTime() - inicio.getTime()) / DIA);
    if (dias <= 0) continue;
    todosDias.push(dias);
    const area = areaDe(p);
    diasPorArea.set(area, [...(diasPorArea.get(area) ?? []), dias]);
  }
  const tempoPorArea: Linha[] = ordenar(
    [...diasPorArea.entries()].map(([rotulo, dias]) => ({
      rotulo,
      valor: mediana(dias) ?? 0,
      detalhe: `${dias.length} ${dias.length === 1 ? "processo" : "processos"}`,
    }))
  );

  // Resultado de mérito (só quando dá para saber se foi a favor do cliente).
  const merito = new Map<string, { favor: number; contra: number }>();
  for (const d of acervo) {
    if (d.favoravel === null || !d.area) continue;
    const area = formatarArea(d.area, d.areaOutraDescricao);
    const m = merito.get(area) ?? { favor: 0, contra: 0 };
    if (d.favoravel) m.favor += 1;
    else m.contra += 1;
    merito.set(area, m);
  }
  const meritoPorArea = [...merito.entries()]
    .map(([area, m]) => ({ area, ...m, total: m.favor + m.contra }))
    .sort((a, b) => b.total - a.total);

  // Administrativos por órgão.
  const orgaos = new Map<string, { n: number; pedido: number; reconhecido: number; deferidos: number; indeferidos: number }>();
  for (const a of administrativos) {
    const o = orgaos.get(a.orgao) ?? { n: 0, pedido: 0, reconhecido: 0, deferidos: 0, indeferidos: 0 };
    o.n += 1;
    o.pedido += a.valorPedido ?? 0;
    o.reconhecido += a.valorReconhecido ?? 0;
    if (a.status === "DEFERIDO") o.deferidos += 1;
    if (a.status === "INDEFERIDO") o.indeferidos += 1;
    orgaos.set(a.orgao, o);
  }

  return {
    totalProcessos: processos.length,
    ativos: ativos.length,
    encerrados: processos.length - ativos.length,
    valorCausas,
    semValor,
    clientesComProcesso: clientes.size,
    porArea,
    porTribunal,
    porComarca,
    porCliente,
    maiorCliente,
    porAno,
    medianaSentenca: mediana(todosDias),
    processosComSentenca: todosDias.length,
    tempoPorArea,
    meritoPorArea,
    decisoes: acervo.length,
    administrativos: [...orgaos.entries()].map(([orgao, o]) => ({ orgao, ...o })).sort((a, b) => b.n - a.n),
  };
}
