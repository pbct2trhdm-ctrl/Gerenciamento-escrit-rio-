import Link from "next/link";
import { incluirOutrosClientes, nomesDosClientes } from "@/lib/clientes-processo";
import { prisma } from "@/lib/prisma";
import {
  LABEL_AREA,
  AREAS_PROCESSO,
  LABEL_STATUS_PROCESSO,
  GRAUS_PROCESSO,
  LABEL_GRAU_PROCESSO,
  LABEL_GRAU_CURTO,
  formatarArea,
} from "@/lib/formatacao";
import { LABEL_TRIBUNAL, TODOS_TRIBUNAIS } from "@/lib/tribunais";
import type { Prisma } from "@/app/generated/prisma/client";
import { tierStatus } from "@/lib/urgencia";
import { Badge } from "@/components/badge";
import { EmptyState } from "@/components/empty-state";
import { FiltroComarcaVara } from "@/components/filtro-comarca-vara";
import { ProximoPrazo } from "@/components/proximo-prazo";
import {
  classeInputAuto,
  classeBotaoPrimario,
  classeBotaoSecundario,
  classeTituloPagina,
  classeBadgeNeutro,
} from "@/lib/estilos";

export default async function ProcessosPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    status?: string;
    area?: string;
    tribunal?: string;
    comarca?: string;
    vara?: string;
    grau?: string;
  }>;
}) {
  const { q, status, area, tribunal, comarca, vara, grau } = await searchParams;

  const where: Prisma.ProcessoWhereInput = {};
  if (q) {
    where.OR = [
      { numeroProcesso: { contains: q } },
      { cliente: { nome: { contains: q } } },
      { outrosClientes: { some: { cliente: { nome: { contains: q } } } } },
      { comarca: { contains: q } },
      { vara: { contains: q } },
    ];
  }
  if (["ATIVO", "SUSPENSO", "ARQUIVADO", "ENCERRADO"].includes(status ?? "")) {
    where.status = status as Prisma.ProcessoWhereInput["status"];
  }
  if ((AREAS_PROCESSO as readonly string[]).includes(area ?? "")) {
    where.area = area as Prisma.ProcessoWhereInput["area"];
  }
  if (TODOS_TRIBUNAIS.includes(tribunal ?? "")) {
    where.tribunal = tribunal as Prisma.ProcessoWhereInput["tribunal"];
  }
  if ((GRAUS_PROCESSO as readonly string[]).includes(grau ?? "")) {
    where.grau = grau as Prisma.ProcessoWhereInput["grau"];
  }
  if (comarca) {
    where.comarca = comarca;
  }
  if (vara) {
    where.vara = vara;
  }

  const [processos, tribunaisEmUso, comarcaVaraEmUso] = await Promise.all([
    prisma.processo.findMany({
      where,
      orderBy: { criadoEm: "desc" },
      include: {
        cliente: true,
        ...incluirOutrosClientes,
        prazos: {
          where: { status: "PENDENTE" },
          orderBy: { dataFinal: "asc" },
          take: 1,
          select: { id: true, dataFinal: true, tipo: true },
        },
      },
    }),
    prisma.processo.findMany({
      where: { tribunal: { not: null } },
      distinct: ["tribunal"],
      select: { tribunal: true },
    }),
    prisma.processo.findMany({
      where: { OR: [{ comarca: { not: null } }, { vara: { not: null } }] },
      distinct: ["comarca", "vara"],
      select: { comarca: true, vara: true },
    }),
  ]);

  const opcoesTribunal = tribunaisEmUso
    .map((p) => p.tribunal)
    .filter((t): t is Exclude<typeof t, null> => t !== null)
    .sort((a, b) => LABEL_TRIBUNAL[a].localeCompare(LABEL_TRIBUNAL[b]));

  return (
    <div className="max-w-6xl">
      <div className="flex items-center justify-between mb-6">
        <h1 className={classeTituloPagina}>Processos</h1>
        <Link href="/processos/novo" className={classeBotaoPrimario}>
          Novo processo
        </Link>
      </div>

      <form className="flex flex-wrap gap-3 mb-6" method="get">
        <input
          type="text"
          name="q"
          placeholder="Buscar por número, cliente, comarca ou vara"
          defaultValue={q ?? ""}
          className={`${classeInputAuto} flex-1 min-w-[200px]`}
        />
        <select name="status" defaultValue={status ?? ""} className={classeInputAuto}>
          <option value="">Todos os status</option>
          <option value="ATIVO">Ativo</option>
          <option value="SUSPENSO">Suspenso</option>
          <option value="ARQUIVADO">Arquivado</option>
          <option value="ENCERRADO">Encerrado</option>
        </select>
        <select name="grau" defaultValue={grau ?? ""} className={classeInputAuto}>
          <option value="">Todos os graus</option>
          {GRAUS_PROCESSO.map((codigo) => (
            <option key={codigo} value={codigo}>
              {LABEL_GRAU_PROCESSO[codigo]}
            </option>
          ))}
        </select>
        <button type="submit" className={classeBotaoSecundario}>
          Filtrar
        </button>
        <details className="group w-full" open={Boolean(area || tribunal || comarca || vara)}>
          <summary className="cursor-pointer list-none text-sm text-accent [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">Mais filtros (área, tribunal, comarca, vara)</span>
            <span className="hidden group-open:inline">Menos filtros</span>
          </summary>
          <div className="mt-3 flex flex-wrap gap-3">
                <select name="area" defaultValue={area ?? ""} className={classeInputAuto}>
              <option value="">Todas as áreas</option>
              {AREAS_PROCESSO.map((codigo) => (
                <option key={codigo} value={codigo}>
                  {LABEL_AREA[codigo]}
                </option>
              ))}
            </select>
            {opcoesTribunal.length > 0 && (
              <select name="tribunal" defaultValue={tribunal ?? ""} className={classeInputAuto}>
                <option value="">Todos os tribunais</option>
                {opcoesTribunal.map((codigo) => (
                  <option key={codigo} value={codigo}>
                    {LABEL_TRIBUNAL[codigo]}
                  </option>
                ))}
              </select>
            )}
            {comarcaVaraEmUso.length > 0 && (
              <FiltroComarcaVara
                pares={comarcaVaraEmUso}
                comarcaSelecionada={comarca ?? ""}
                varaSelecionada={vara ?? ""}
              />
            )}
          </div>
        </details>
      </form>

      {processos.length === 0 ? (
        <EmptyState
          mensagem="Nenhum processo encontrado."
          acaoHref="/processos/novo"
          acaoLabel="Adicionar o primeiro processo"
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-borda-suave bg-superficie">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wider text-texto-secundario">
                <th className="px-4 py-3 font-medium">Número</th>
                <th className="px-4 py-3 font-medium">Cliente</th>
                <th className="hidden px-4 py-3 font-medium lg:table-cell">Área</th>
                <th className="hidden px-4 py-3 font-medium xl:table-cell">Tribunal</th>
                <th className="px-4 py-3 font-medium">Grau</th>
                <th className="px-4 py-3 font-medium whitespace-nowrap">Próximo prazo</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {processos.map((processo) => (
                <tr
                  key={processo.id}
                  className="border-b border-slate-100 last:border-0 transition-colors hover:bg-fundo"
                >
                  <td className="font-mono text-[13px] font-medium whitespace-nowrap">
                    <Link href={`/processos/${processo.id}`} className="block px-4 py-3">
                      {processo.numeroProcesso ?? "Sem número"}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-texto-secundario">
                    {processo.cliente.nome}
                    {processo.outrosClientes.length > 0 && (
                      <span
                        title={nomesDosClientes(processo).join(", ")}
                        className="ml-1.5 inline-flex items-center rounded-full bg-slate-100 px-1.5 text-xs font-semibold text-texto-principal"
                      >
                        +{processo.outrosClientes.length}
                      </span>
                    )}
                  </td>
                  <td className="hidden px-4 py-3 text-texto-secundario lg:table-cell">
                    {formatarArea(processo.area, processo.areaOutraDescricao)}
                  </td>
                  <td className="hidden px-4 py-3 text-texto-secundario xl:table-cell">
                    {processo.tribunal ? LABEL_TRIBUNAL[processo.tribunal] : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`${classeBadgeNeutro} whitespace-nowrap ${
                        processo.grau === "PRIMEIRO_GRAU" ? "" : "!border-accent/40 !bg-accent/10 !text-accent"
                      }`}
                    >
                      {LABEL_GRAU_CURTO[processo.grau]}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <ProximoPrazo prazo={processo.prazos[0]} />
                  </td>
                  <td className="px-4 py-3">
                    <Badge tier={tierStatus(processo.status)}>
                      {LABEL_STATUS_PROCESSO[processo.status]}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
