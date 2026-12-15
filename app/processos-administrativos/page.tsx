import Link from "next/link";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/app/generated/prisma/client";
import {
  LABEL_ORGAO_PROCESSO_ADMINISTRATIVO,
  LABEL_TIPO_PROCESSO_ADMINISTRATIVO,
  LABEL_STATUS_PROCESSO_ADMINISTRATIVO,
  STATUS_PROCESSO_ADMINISTRATIVO,
  formatarData,
  formatarMoeda,
} from "@/lib/formatacao";
import { alterarStatusEmLote } from "@/lib/actions/processos-administrativos";
import { tierStatus } from "@/lib/urgencia";
import { Badge } from "@/components/badge";
import { EmptyState } from "@/components/empty-state";
import { MarcarTodos } from "@/components/marcar-todos";
import { formatarPeriodo, chaveCompetencia } from "@/lib/demonstrativo";
import {
  classeInputAuto,
  classeBotaoPrimario,
  classeBotaoSecundario,
  classeBadgeNeutro,
  classeTituloPagina,
} from "@/lib/estilos";

/** A partir de quantos requerimentos iguais (cliente + órgão + tipo) a lista os agrupa. */
const MINIMO_PARA_AGRUPAR = 3;

type Item = Prisma.ProcessoAdministrativoGetPayload<{ include: { cliente: true } }>;

function somar(itens: Item[], campo: "valorPedido" | "valorReconhecido"): number | null {
  const valores = itens.map((i) => i[campo]).filter((v): v is number => v != null);
  return valores.length ? valores.reduce((a, b) => a + b, 0) : null;
}

function Totais({ itens, className = "" }: { itens: Item[]; className?: string }) {
  const pedido = somar(itens, "valorPedido");
  const reconhecido = somar(itens, "valorReconhecido");
  if (pedido == null && reconhecido == null) return null;
  return (
    <span className={`tabular-nums ${className}`}>
      {pedido != null && <>Pedido {formatarMoeda(pedido)}</>}
      {pedido != null && reconhecido != null && " · "}
      {reconhecido != null && <>Reconhecido {formatarMoeda(reconhecido)}</>}
    </span>
  );
}

export default async function ProcessosAdministrativosPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    orgao?: string;
    status?: string;
    clienteId?: string;
    visao?: string;
    criados?: string;
    repetidos?: string;
    comparados?: string;
  }>;
}) {
  const { q, orgao, status, clienteId, visao, criados, repetidos, comparados } = await searchParams;
  const orgaoAtivo = orgao === "INSS" || orgao === "RECEITA_FEDERAL" ? orgao : "";
  const statusAtivo = (STATUS_PROCESSO_ADMINISTRATIVO as readonly string[]).includes(status ?? "")
    ? status!
    : "";
  const visaoLista = visao === "lista";

  const whereBase: Prisma.ProcessoAdministrativoWhereInput = {
    ...(q
      ? {
          OR: [
            { cliente: { nome: { contains: q } } },
            { numeroProtocolo: { contains: q } },
          ],
        }
      : {}),
    ...(clienteId ? { clienteId } : {}),
    ...(statusAtivo ? { status: statusAtivo as Prisma.ProcessoAdministrativoWhereInput["status"] } : {}),
  };

  const whereListagem: Prisma.ProcessoAdministrativoWhereInput = orgaoAtivo
    ? { ...whereBase, orgao: orgaoAtivo }
    : whereBase;

  const [totalTodos, totalInss, totalReceita, processos, clienteFiltro] = await Promise.all([
    prisma.processoAdministrativo.count({ where: whereBase }),
    prisma.processoAdministrativo.count({ where: { ...whereBase, orgao: "INSS" } }),
    prisma.processoAdministrativo.count({ where: { ...whereBase, orgao: "RECEITA_FEDERAL" } }),
    prisma.processoAdministrativo.findMany({
      where: whereListagem,
      orderBy: { dataAbertura: "desc" },
      include: { cliente: true },
    }),
    clienteId ? prisma.cliente.findUnique({ where: { id: clienteId }, select: { nome: true } }) : null,
  ]);

  const segmentos = [
    { valor: "", label: "Todos", contagem: totalTodos },
    { valor: "INSS", label: "INSS", contagem: totalInss },
    { valor: "RECEITA_FEDERAL", label: "Receita Federal", contagem: totalReceita },
  ] as const;

  function href(mudancas: Record<string, string | null>) {
    const params = new URLSearchParams();
    const atual: Record<string, string> = {
      q: q ?? "",
      status: statusAtivo,
      orgao: orgaoAtivo,
      clienteId: clienteId ?? "",
      visao: visaoLista ? "lista" : "",
    };
    for (const [chave, valor] of Object.entries({ ...atual, ...mudancas })) {
      if (valor) params.set(chave, valor);
    }
    const query = params.toString();
    return `/processos-administrativos${query ? `?${query}` : ""}`;
  }
  const urlAtual = href({});

  // Agrupa requerimentos do mesmo cliente, órgão e tipo (ex.: 50 restituições na Receita).
  const grupos: { chave: string; itens: Item[] }[] = [];
  const avulsos: Item[] = [];
  if (visaoLista) {
    avulsos.push(...processos);
  } else {
    const porChave = new Map<string, Item[]>();
    for (const p of processos) {
      const chave = `${p.clienteId}|${p.orgao}|${p.tipo}`;
      porChave.set(chave, [...(porChave.get(chave) ?? []), p]);
    }
    const ordemPeriodo = (i: Item) => (i.competenciaInicio ? chaveCompetencia(i.competenciaInicio) ?? 0 : Infinity);
    for (const itens of porChave.values()) {
      if (itens.some((i) => i.competenciaInicio)) itens.sort((a, b) => ordemPeriodo(a) - ordemPeriodo(b));
    }
    for (const [chave, itens] of porChave) {
      if (itens.length >= MINIMO_PARA_AGRUPAR) grupos.push({ chave, itens });
      else avulsos.push(...itens);
    }
  }

  return (
    <div className="max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h1 className={classeTituloPagina}>Processos Administrativos</h1>
        <div className="flex gap-2">
          <Link href={`/processos-administrativos/comparar${clienteId ? `?clienteId=${clienteId}` : ""}`} className={classeBotaoSecundario}>
            Comparar com demonstrativo
          </Link>
          <Link href="/processos-administrativos/importar" className={classeBotaoSecundario}>
            Importar demonstrativo
          </Link>
          <Link href={`/processos-administrativos/lote${clienteId ? `?clienteId=${clienteId}` : ""}`} className={classeBotaoSecundario}>
            Cadastrar vários de uma vez
          </Link>
          <Link href="/processos-administrativos/novo" className={classeBotaoPrimario}>
            Novo processo administrativo
          </Link>
        </div>
      </div>

      {comparados !== undefined && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          Período e restituição pedida gravados em {Number(comparados) || 0} requerimento(s).
        </div>
      )}
      {criados !== undefined && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {Number(criados) === 1 ? "1 requerimento cadastrado" : `${Number(criados) || 0} requerimentos cadastrados`}
          {Number(repetidos) > 0 &&
            ` · ${repetidos} ignorado(s) porque o protocolo já estava cadastrado para este cliente`}
          .
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-superficie p-1">
          {segmentos.map((segmento) => {
            const ativo = segmento.valor === orgaoAtivo;
            return (
              <Link
                key={segmento.valor || "todos"}
                href={href({ orgao: segmento.valor })}
                className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${
                  ativo
                    ? "bg-base-escura text-white"
                    : "text-texto-secundario hover:bg-fundo hover:text-texto-principal"
                }`}
              >
                {segmento.label} ({segmento.contagem})
              </Link>
            );
          })}
        </div>
        <Link href={href({ visao: visaoLista ? null : "lista" })} className="text-sm text-texto-secundario underline">
          {visaoLista ? "Agrupar requerimentos repetidos" : "Ver lista completa, sem agrupar"}
        </Link>
      </div>

      {clienteFiltro && (
        <p className="mb-4 text-sm">
          Mostrando só os de <strong>{clienteFiltro.nome}</strong> ·{" "}
          <Link href={href({ clienteId: null })} className="underline text-texto-secundario">
            ver de todos os clientes
          </Link>
        </p>
      )}

      <form className="flex flex-wrap gap-3 mb-6" method="get">
        <input
          type="text"
          name="q"
          placeholder="Buscar por cliente ou protocolo"
          defaultValue={q ?? ""}
          className={`${classeInputAuto} flex-1`}
        />
        <select name="status" defaultValue={statusAtivo} className={classeInputAuto}>
          <option value="">Todos os status</option>
          {STATUS_PROCESSO_ADMINISTRATIVO.map((codigo) => (
            <option key={codigo} value={codigo}>
              {LABEL_STATUS_PROCESSO_ADMINISTRATIVO[codigo]}
            </option>
          ))}
        </select>
        <input type="hidden" name="orgao" value={orgaoAtivo} />
        {clienteId && <input type="hidden" name="clienteId" value={clienteId} />}
        {visaoLista && <input type="hidden" name="visao" value="lista" />}
        <button type="submit" className={classeBotaoSecundario}>
          Buscar
        </button>
      </form>

      {processos.length > 0 && (
        <Totais
          itens={processos}
          className="mb-4 block text-sm text-texto-secundario"
        />
      )}

      {processos.length === 0 ? (
        <EmptyState
          mensagem="Nenhum processo administrativo encontrado."
          acaoHref="/processos-administrativos/novo"
          acaoLabel="Adicionar o primeiro processo administrativo"
        />
      ) : (
        <div className="space-y-4">
          {grupos.map(({ chave, itens }) => {
            const primeiro = itens[0];
            const porStatus = STATUS_PROCESSO_ADMINISTRATIVO.map((s) => ({
              status: s,
              qtd: itens.filter((i) => i.status === s).length,
            })).filter((x) => x.qtd > 0);
            return (
              <details
                key={chave}
                open={Boolean(clienteId) || (grupos.length === 1 && avulsos.length === 0)}
                className="group rounded-2xl border border-borda-suave bg-superficie"
              >
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3 hover:bg-fundo rounded-2xl">
                  <span className="text-texto-secundario transition-transform group-open:rotate-90">▸</span>
                  <span className="font-medium">{primeiro.cliente.nome}</span>
                  <span className={classeBadgeNeutro}>{LABEL_ORGAO_PROCESSO_ADMINISTRATIVO[primeiro.orgao]}</span>
                  <span className="text-sm text-texto-secundario">
                    {LABEL_TIPO_PROCESSO_ADMINISTRATIVO[primeiro.tipo]} · {itens.length} requerimentos
                  </span>
                  <span className="flex flex-wrap gap-1.5">
                    {porStatus.map(({ status: s, qtd }) => (
                      <Badge key={s} tier={tierStatus(s)}>
                        {LABEL_STATUS_PROCESSO_ADMINISTRATIVO[s]}: {qtd}
                      </Badge>
                    ))}
                  </span>
                  <Totais itens={itens} className="ml-auto text-sm text-texto-secundario" />
                </summary>
                <form action={alterarStatusEmLote} className="border-t border-slate-100">
                  <input type="hidden" name="voltarPara" value={urlAtual} />
                  <TabelaRequerimentos itens={itens} comSelecao semCliente />
                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-fundo/60 px-4 py-3 text-sm rounded-b-2xl">
                    <span className="text-texto-secundario">Com os marcados:</span>
                    <select name="status" defaultValue="DEFERIDO" className={classeInputAuto}>
                      {STATUS_PROCESSO_ADMINISTRATIVO.map((codigo) => (
                        <option key={codigo} value={codigo}>
                          {LABEL_STATUS_PROCESSO_ADMINISTRATIVO[codigo]}
                        </option>
                      ))}
                    </select>
                    <label className="flex items-center gap-1.5">
                      decisão em
                      <input type="date" name="dataDecisao" className={classeInputAuto} />
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input type="checkbox" name="reconhecerIntegral" />
                      valor reconhecido = valor pedido
                    </label>
                    <button type="submit" className={classeBotaoSecundario}>
                      Alterar status
                    </button>
                  </div>
                </form>
              </details>
            );
          })}

          {avulsos.length > 0 && (
            <div className="overflow-x-auto rounded-2xl border border-borda-suave bg-superficie">
              <TabelaRequerimentos itens={avulsos} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function TabelaRequerimentos({
  itens,
  comSelecao = false,
  semCliente = false,
}: {
  itens: Item[];
  comSelecao?: boolean;
  semCliente?: boolean;
}) {
  const temValores = itens.some((i) => i.valorPedido != null || i.valorReconhecido != null);
  const temPeriodo = itens.some((i) => i.competenciaInicio);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wider text-texto-secundario">
            {comSelecao && (
              <th className="w-10 px-4 py-3">
                <MarcarTodos />
              </th>
            )}
            {!semCliente && <th className="px-4 py-3 font-medium">Cliente</th>}
            {!semCliente && <th className="px-4 py-3 font-medium">Órgão</th>}
            {!semCliente && <th className="px-4 py-3 font-medium">Tipo</th>}
            <th className="px-4 py-3 font-medium">Protocolo</th>
            {temPeriodo && <th className="px-4 py-3 font-medium">Período</th>}
            <th className="px-4 py-3 font-medium">Status</th>
            <th className="px-4 py-3 font-medium">Abertura</th>
            {temValores && <th className="px-4 py-3 font-medium text-right">Valor pedido</th>}
            {temValores && <th className="px-4 py-3 font-medium text-right">Reconhecido</th>}
          </tr>
        </thead>
        <tbody>
          {itens.map((processo) => {
            const link = `/processos-administrativos/${processo.id}`;
            return (
              <tr
                key={processo.id}
                className="border-b border-slate-100 last:border-0 transition-colors hover:bg-fundo"
              >
                {comSelecao && (
                  <td className="px-4 py-3">
                    <input type="checkbox" name="ids" value={processo.id} aria-label={`Marcar ${processo.numeroProtocolo ?? "requerimento"}`} />
                  </td>
                )}
                {!semCliente && (
                  <td className="font-medium">
                    <Link href={link} className="block px-4 py-3">
                      {processo.cliente.nome}
                    </Link>
                  </td>
                )}
                {!semCliente && (
                  <td className="px-4 py-3">
                    <span className={classeBadgeNeutro}>
                      {LABEL_ORGAO_PROCESSO_ADMINISTRATIVO[processo.orgao]}
                    </span>
                  </td>
                )}
                {!semCliente && (
                  <td className="px-4 py-3 text-texto-secundario">
                    {LABEL_TIPO_PROCESSO_ADMINISTRATIVO[processo.tipo]}
                  </td>
                )}
                <td className="tabular-nums">
                  <Link href={link} className={`block px-4 py-3 ${semCliente ? "font-medium" : "text-texto-secundario"}`}>
                    {processo.numeroProtocolo || "—"}
                  </Link>
                </td>
                {temPeriodo && (
                  <td className="px-4 py-3 tabular-nums whitespace-nowrap">
                    {formatarPeriodo(processo.competenciaInicio, processo.competenciaFim) || "—"}
                  </td>
                )}
                <td className="px-4 py-3">
                  <Badge tier={tierStatus(processo.status)}>
                    {LABEL_STATUS_PROCESSO_ADMINISTRATIVO[processo.status]}
                  </Badge>
                </td>
                <td className="px-4 py-3 tabular-nums text-texto-secundario">
                  {formatarData(processo.dataAbertura)}
                </td>
                {temValores && (
                  <td className="px-4 py-3 tabular-nums text-right">
                    {processo.valorPedido != null ? formatarMoeda(processo.valorPedido) : "—"}
                  </td>
                )}
                {temValores && (
                  <td className="px-4 py-3 tabular-nums text-right text-texto-secundario">
                    {processo.valorReconhecido != null ? formatarMoeda(processo.valorReconhecido) : "—"}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
