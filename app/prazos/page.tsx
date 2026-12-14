import Link from "next/link";
import { BotaoParteContraria } from "@/components/botao-parte-contraria";
import { prazosParaRecalcular } from "@/lib/recalculo-prazos";
import { prisma } from "@/lib/prisma";
import { ordenarProcessosPorCliente } from "@/lib/ordenacao";
import {
  LABEL_STATUS_PRAZO,
  LABEL_MODALIDADE_AUDIENCIA,
  formatarData,
  formatarDataHorario,
} from "@/lib/formatacao";
import { diasRestantes } from "@/lib/prazos";
import { tituloPrazo } from "@/lib/exibicao-prazo";
import { marcarPrazoComoCumprido } from "@/lib/actions/prazos";
import type { Prisma } from "@/app/generated/prisma/client";
import { tierPrazo, CLASSE_BADGE_AUDIENCIA } from "@/lib/urgencia";
import { SeloPrazo } from "@/components/selo-prazo";
import { SeloAConferir } from "@/components/prazo-a-conferir";
import { Badge } from "@/components/badge";
import { EmptyState } from "@/components/empty-state";
import {
  classeInputAuto,
  classeBotaoPrimario,
  classeBotaoSecundario,
  classeBotaoConfirma,
  classeBadgeNeutro,
  classeTituloPagina,
} from "@/lib/estilos";

export default async function PrazosPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; processoId?: string }>;
}) {
  const { status, processoId } = await searchParams;

  const where: Prisma.PrazoWhereInput = {};
  if (["PENDENTE", "CUMPRIDO", "PERDIDO", "PARTE_CONTRARIA"].includes(status ?? "")) {
    where.status = status as Prisma.PrazoWhereInput["status"];
  }
  if (processoId) {
    where.processoId = processoId;
  }

  const [prazos, processos] = await Promise.all([
    prisma.prazo.findMany({
      where,
      orderBy: { dataFinal: "asc" },
      include: {
        processo: { include: { cliente: true } },
        origemAndamento: { select: { data: true } },
        _count: { select: { redesignacoes: true } },
      },
    }),
    prisma.processo.findMany({
      orderBy: { criadoEm: "desc" },
      select: { id: true, numeroProcesso: true, cliente: { select: { nome: true } } },
    }).then(ordenarProcessosPorCliente),
  ]);
  const aRecalcular = (await prazosParaRecalcular()).length;

  return (
    <div className="max-w-6xl">
      {aRecalcular > 0 && (
        <Link
          href="/prazos/recalcular"
          className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-critico/30 bg-critico-fundo px-4 py-3 text-sm text-critico hover:bg-red-100"
        >
          <span>
            <strong>{aRecalcular} prazo(s) com vencimento a corrigir</strong> pela suspensão de 20/12 a 20/01 ou por
            feriados locais.
          </span>
          <span className="font-semibold">Conferir e corrigir →</span>
        </Link>
      )}
      <div className="flex items-center justify-between mb-6">
        <h1 className={classeTituloPagina}>Prazos</h1>
        <div className="flex flex-wrap gap-2">
          <Link href="/prazos/revisar" className={classeBotaoSecundario}>
            Revisar prazos das publicações
          </Link>
          <Link href="/prazos/novo" className={classeBotaoPrimario}>
            Novo prazo
          </Link>
        </div>
      </div>

      <form className="flex flex-wrap gap-3 mb-6" method="get">
        <select name="status" defaultValue={status ?? ""} className={classeInputAuto}>
          <option value="">Todos os status</option>
          <option value="PENDENTE">Pendente</option>
          <option value="CUMPRIDO">Cumprido</option>
          <option value="PERDIDO">Perdido</option>
          <option value="PARTE_CONTRARIA">Da parte contrária</option>
        </select>
        <select
          name="processoId"
          defaultValue={processoId ?? ""}
          className={classeInputAuto}
        >
          <option value="">Todos os processos</option>
          {processos.map((processo) => (
            <option key={processo.id} value={processo.id}>
              {processo.cliente.nome} · {processo.numeroProcesso ?? `Processo ${processo.id.slice(0, 8)}`}
            </option>
          ))}
        </select>
        <button type="submit" className={classeBotaoSecundario}>
          Filtrar
        </button>
      </form>

      {prazos.length === 0 ? (
        <EmptyState
          mensagem="Nenhum prazo encontrado."
          acaoHref="/prazos/novo"
          acaoLabel="Adicionar o primeiro prazo"
        />
      ) : (
        <ul className="space-y-3">
          {prazos.map((prazo) => {
            const restantes = diasRestantes(prazo.dataFinal);
            const tier = tierPrazo(prazo.status, restantes);
            const ehAudiencia = prazo.tipo === "AUDIENCIA";
            return (
              <li key={prazo.id}>
                <div
                  className={`rounded-xl border bg-superficie p-4 shadow-xs ${
                    ehAudiencia && prazo.status === "PENDENTE"
                      ? "border-audiencia/40"
                      : tier === "critico" && prazo.status === "PENDENTE"
                        ? "border-critico/30"
                        : "border-slate-200"
                  }`}
                >
                  <div className="flex items-center gap-4">
                    <SeloPrazo id={prazo.id} dias={restantes} tier={tier} status={prazo.status} size={64} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Link
                          href={`/processos/${prazo.processoId}`}
                          className="font-medium hover:underline"
                        >
                          {prazo.processo.cliente.nome} ·{" "}
                          {prazo.processo.numeroProcesso ?? "Sem número"}
                        </Link>
                        {ehAudiencia && (
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium shrink-0 ${CLASSE_BADGE_AUDIENCIA}`}
                          >
                            Audiência
                          </span>
                        )}
                        {prazo.aConferir && <SeloAConferir />}
                        {prazo._count.redesignacoes > 0 && (
                          <span className={`${classeBadgeNeutro} shrink-0`}>
                            Redesignada {prazo._count.redesignacoes}x
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-texto-secundario">
                        {(() => {
                          const { titulo, tipoSeparado } = tituloPrazo(prazo);
                          return tipoSeparado ? `${titulo} · ${tipoSeparado}` : titulo;
                        })()}
                      </p>
                      {ehAudiencia && prazo.modalidadeAudiencia && (
                        <p className="text-sm text-texto-secundario">
                          {LABEL_MODALIDADE_AUDIENCIA[prazo.modalidadeAudiencia]}
                        </p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-semibold tabular-nums">
                        {ehAudiencia
                          ? formatarDataHorario(prazo.dataFinal)
                          : formatarData(prazo.dataFinal)}
                      </p>
                      <div className="mt-1">
                        <Badge tier={tier}>{LABEL_STATUS_PRAZO[prazo.status]}</Badge>
                      </div>
                    </div>
                  </div>
                  {ehAudiencia && (prazo.linkAudiencia || prazo.contatoVaraAudiencia) && (
                    <div className="mt-3 text-sm space-y-1">
                      {prazo.linkAudiencia && (
                        <p>
                          <span className="text-texto-secundario">Link: </span>
                          <a
                            href={prazo.linkAudiencia}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-accent underline break-all"
                          >
                            {prazo.linkAudiencia}
                          </a>
                        </p>
                      )}
                      {prazo.contatoVaraAudiencia && (
                        <p>
                          <span className="text-texto-secundario">
                            Contato da vara (solicitar link):{" "}
                          </span>
                          {prazo.contatoVaraAudiencia}
                        </p>
                      )}
                    </div>
                  )}
                  {prazo.origemAndamento && (
                    <p className="mt-2 text-xs text-texto-secundario italic">
                      Gerado a partir de andamento de {formatarData(prazo.origemAndamento.data)}
                    </p>
                  )}
                  <div className="flex items-center gap-2 mt-3">
                    <Link
                      href={`/prazos/${prazo.id}`}
                      className={`${classeBotaoSecundario} !px-3 !py-1 text-xs`}
                    >
                      Detalhes
                    </Link>
                    <Link
                      href={`/prazos/${prazo.id}/editar`}
                      className={`${classeBotaoSecundario} !px-3 !py-1 text-xs`}
                    >
                      Editar
                    </Link>
                    {prazo.status === "PENDENTE" && (
                      <form action={marcarPrazoComoCumprido.bind(null, prazo.id)}>
                        <button
                          type="submit"
                          className={`${classeBotaoConfirma} !px-3 !py-1 text-xs`}
                        >
                          Marcar como cumprido
                        </button>
                      </form>
                    )}
                    <BotaoParteContraria prazoId={prazo.id} status={prazo.status} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
