import { prisma } from "@/lib/prisma";
import { prazosParaRecalcular } from "@/lib/recalculo-prazos";
import { diasRestantes } from "@/lib/prazos";
import { statusEfetivoParcela, diasDesde, DIAS_ALERTA_ALVARA } from "@/lib/financeiro";
import { diaDeIso, hojeIso, itensDaAgenda, somarDias } from "@/lib/agenda";
import { situacaoPrescricao, formatarCompetenciaPedido } from "@/lib/demonstrativo";
import { formatarData } from "@/lib/formatacao";

/**
 * Contadores do menu e lista do sino de avisos. Calculado no servidor e
 * relido pelo menu a cada troca de tela (GET /api/avisos), para os números
 * não ficarem parados enquanto se navega.
 */

export type NivelAviso = "critico" | "atencao" | "info";
export type Aviso = { chave: string; nivel: NivelAviso; titulo: string; detalhe?: string; href: string };
export type ResumoAvisos = {
  /** Prazos pendentes vencidos ou que vencem hoje. */
  prazosUrgentes: number;
  /** Reuniões, diligências e audiências agendadas para hoje. */
  agendaHoje: number;
  publicacoesNovas: number;
  avisos: Aviso[];
};

const plural = (n: number, singular: string, pluralTexto: string) => `${n} ${n === 1 ? singular : pluralTexto}`;

export async function resumirAvisos(agora: Date = new Date()): Promise<ResumoAvisos> {
  const hoje = diaDeIso(hojeIso(agora))!;
  const [prazos, publicacoesNovas, semPrazo, agenda, parcelas, alvaras, djen, aRecalcular, movimentacoes] = await Promise.all([
    prisma.prazo.findMany({ where: { status: "PENDENTE" }, select: { dataFinal: true, tipo: true, aConferir: true } }),
    prisma.publicacao.count({ where: { lida: false } }),
    prisma.publicacao.count({ where: { prazoADefinir: true } }),
    itensDaAgenda(hoje, somarDias(hoje, 1)),
    prisma.parcela.findMany({ where: { status: "PENDENTE" }, select: { status: true, vencimento: true } }),
    prisma.alvara.findMany({ where: { status: "AGUARDANDO_REPASSE" }, select: { dataRecebimento: true } }),
    prisma.configuracaoPublicacoes.findUnique({ where: { id: 1 }, select: { ultimoErro: true, ultimoErroEm: true } }),
    prazosParaRecalcular().then((l) => l.length),
    prisma.andamento.count({ where: { origem: "DATAJUD", criadoEm: { gte: new Date(agora.getTime() - 2 * 86_400_000) } } }),
  ]);
  const pedidosAProtocolar = await prisma.processoAdministrativo.findMany({
    where: { status: "A_PROTOCOLAR", competencias: { some: {} } },
    select: {
      id: true,
      cliente: { select: { nome: true } },
      competencias: { select: { competencia: true, valorPedido: true } },
    },
  });

  const dias = prazos.map((p) => ({ ...p, dias: diasRestantes(p.dataFinal, agora) }));
  const atrasados = dias.filter((p) => p.dias < 0).length;
  const vencemHoje = dias.filter((p) => p.dias === 0).length;
  const vencemAmanha = dias.filter((p) => p.dias === 1).length;
  const aConferir = dias.filter((p) => p.aConferir).length;
  const agendaHoje = agenda.filter((i) => i.status === "AGENDADO").length;
  const parcelasAtrasadas = parcelas.filter((p) => statusEfetivoParcela(p, agora) === "ATRASADO").length;
  const alvarasParados = alvaras.filter((a) => a.dataRecebimento && diasDesde(a.dataRecebimento, agora) > DIAS_ALERTA_ALVARA).length;

  const avisos: Aviso[] = [];
  const incluir = (condicao: boolean, aviso: Aviso) => condicao && avisos.push(aviso);
  incluir(Boolean(djen?.ultimoErro), {
    chave: "djen",
    nivel: "critico",
    titulo: "A última busca no DJEN falhou",
    detalhe: djen?.ultimoErro ?? undefined,
    href: "/publicacoes",
  });
  incluir(aRecalcular > 0, {
    chave: "recalcular",
    nivel: "critico",
    titulo: plural(aRecalcular, "prazo com vencimento a corrigir", "prazos com vencimento a corrigir"),
    detalhe: "Suspensão de 20/12 a 20/01 ou feriado local",
    href: "/prazos/recalcular",
  });
  incluir(atrasados > 0, { chave: "atrasados", nivel: "critico", titulo: plural(atrasados, "prazo atrasado", "prazos atrasados"), href: "/?filtro=hoje" });
  incluir(vencemHoje > 0, { chave: "hoje", nivel: "critico", titulo: plural(vencemHoje, "prazo vence hoje", "prazos vencem hoje"), href: "/?filtro=hoje" });
  // Pedidos ainda não protocolados com competência prestes a prescrever (estimativa).
  for (const pedido of pedidosAProtocolar) {
    const situacao = situacaoPrescricao(pedido.competencias, hoje);
    if (!situacao.proximoLimite) continue;
    const faltam = diasRestantes(situacao.proximoLimite, agora);
    if (faltam > 30) continue;
    avisos.push({
      chave: `prescricao-${pedido.id}`,
      nivel: faltam <= 15 ? "critico" : "atencao",
      titulo: `Protocolar até ${formatarData(situacao.proximoLimite)} o pedido de ${pedido.cliente.nome}`,
      detalhe: `Prescreve ${situacao.venceNoProximo.map((c) => formatarCompetenciaPedido(c.competencia)).join(", ")} (estimativa)`,
      href: `/processos-administrativos/${pedido.id}#demonstrativo`,
    });
  }
  incluir(alvarasParados > 0, {
    chave: "alvaras",
    nivel: "critico",
    titulo: plural(alvarasParados, "alvará sem repasse", "alvarás sem repasse"),
    detalhe: `Recebidos há mais de ${DIAS_ALERTA_ALVARA} dias`,
    href: "/financeiro/alvaras",
  });
  incluir(vencemAmanha > 0, { chave: "amanha", nivel: "atencao", titulo: plural(vencemAmanha, "prazo vence amanhã", "prazos vencem amanhã"), href: "/?filtro=semana" });
  incluir(semPrazo > 0, {
    chave: "sem-prazo",
    nivel: "atencao",
    titulo: plural(semPrazo, "publicação sem prazo identificado", "publicações sem prazo identificado"),
    detalhe: "Defina o prazo ou marque que não abre prazo",
    href: "/",
  });
  incluir(movimentacoes > 0, {
    chave: "datajud",
    nivel: "info",
    titulo: plural(movimentacoes, "movimentação nova no DataJud", "movimentações novas no DataJud"),
    detalhe: "Nos últimos 2 dias",
    href: "/movimentacoes",
  });
  incluir(publicacoesNovas > 0, { chave: "publicacoes", nivel: "atencao", titulo: plural(publicacoesNovas, "publicação nova", "publicações novas"), href: "/publicacoes" });
  incluir(parcelasAtrasadas > 0, { chave: "parcelas", nivel: "atencao", titulo: plural(parcelasAtrasadas, "parcela em atraso", "parcelas em atraso"), href: "/financeiro/honorarios" });
  incluir(agendaHoje > 0, { chave: "agenda", nivel: "info", titulo: plural(agendaHoje, "compromisso hoje", "compromissos hoje"), detalhe: "Reuniões, diligências e audiências", href: "/agenda" });
  incluir(aConferir > 0, { chave: "conferir", nivel: "info", titulo: plural(aConferir, "prazo a conferir", "prazos a conferir"), href: "/?filtro=conferir" });

  return { prazosUrgentes: atrasados + vencemHoje, agendaHoje, publicacoesNovas, avisos };
}
