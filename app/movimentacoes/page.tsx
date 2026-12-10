import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { LABEL_TIPO_ANDAMENTO, formatarData } from "@/lib/formatacao";
import { EmptyState } from "@/components/empty-state";
import { classeBadgeNeutro, classeTituloPagina } from "@/lib/estilos";

function seteDiasAtras(): Date {
  return new Date(Date.now() - 7 * 86_400_000);
}

/** Movimentações importadas do DataJud nos últimos 7 dias, de todos os processos. */
export default async function MovimentacoesPage() {
  const desde = seteDiasAtras();
  const andamentos = await prisma.andamento.findMany({
    where: { origem: "DATAJUD", criadoEm: { gte: desde } },
    orderBy: [{ data: "desc" }, { criadoEm: "desc" }],
    include: { processo: { select: { id: true, numeroProcesso: true, cliente: { select: { nome: true } } } } },
  });

  return (
    <div className="max-w-5xl">
      <h1 className={`${classeTituloPagina} mb-1`}>Movimentações novas</h1>
      <p className="mb-6 text-texto-secundario">Registradas pelo DataJud (CNJ) nos últimos 7 dias.</p>
      {andamentos.length === 0 ? (
        <EmptyState mensagem="Nenhuma movimentação nova do DataJud nos últimos 7 dias." />
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-borda-suave bg-superficie">
          {andamentos.map((a) => (
            <li key={a.id} className="px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="tabular-nums font-semibold">{formatarData(a.data)}</span>
                <span className={classeBadgeNeutro}>{LABEL_TIPO_ANDAMENTO[a.tipo]}</span>
                {a.processo && (
                  <Link href={`/processos/${a.processo.id}?aba=andamentos`} className="text-texto-secundario hover:underline">
                    {a.processo.cliente.nome} · <span className="font-mono text-xs">{a.processo.numeroProcesso}</span>
                  </Link>
                )}
              </div>
              <p className="mt-1">{a.descricao}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
