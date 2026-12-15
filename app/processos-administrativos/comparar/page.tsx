import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { ordenarPorNome } from "@/lib/ordenacao";
import { detectarPeriodo, formatarPeriodo, chaveCompetencia } from "@/lib/demonstrativo";
import { aplicarComparacaoDemonstrativo } from "@/lib/actions/processos-administrativos";
import { ComparadorDemonstrativo, type RequerimentoComparacao } from "@/components/comparador-demonstrativo";
import { LinkVoltar } from "@/components/link-voltar";
import { classeInputAuto, classeBotaoSecundario, classeTituloPagina } from "@/lib/estilos";

export default async function CompararDemonstrativoPage({
  searchParams,
}: {
  searchParams: Promise<{ clienteId?: string }>;
}) {
  const { clienteId } = await searchParams;
  const clientes = await prisma.cliente
    .findMany({
      where: { processosAdministrativos: { some: {} } },
      select: { id: true, nome: true, _count: { select: { processosAdministrativos: true } } },
    })
    .then(ordenarPorNome);

  const cliente = clienteId ? clientes.find((c) => c.id === clienteId) : undefined;
  const processos = cliente
    ? await prisma.processoAdministrativo.findMany({
        where: { clienteId: cliente.id },
        include: { competencias: { orderBy: { ordem: "asc" }, select: { competencia: true, valorPedido: true } } },
        orderBy: { dataAbertura: "asc" },
      })
    : [];

  const comDemonstrativo = processos.filter((p) => p.competencias.length > 0);
  const requerimentos: RequerimentoComparacao[] = processos
    .filter((p) => p.competencias.length === 0)
    .map((p) => {
      const detectado = p.competenciaInicio ? null : detectarPeriodo(`${p.resumo ?? ""}\n${p.observacoes ?? ""}`);
      const inicio = p.competenciaInicio ?? detectado?.inicio ?? null;
      const fim = p.competenciaFim ?? detectado?.fim ?? null;
      return {
        id: p.id,
        protocolo: p.numeroProtocolo,
        status: p.status,
        tipo: p.tipo,
        valorPedido: p.valorPedido,
        periodo: formatarPeriodo(inicio, fim),
        origemPeriodo: (p.competenciaInicio ? "cadastrado" : detectado ? "detectado" : null) as RequerimentoComparacao["origemPeriodo"],
        ordem: inicio ? chaveCompetencia(inicio) ?? Infinity : Infinity,
      };
    })
    .sort((a, b) => a.ordem - b.ordem);

  return (
    <div className="max-w-6xl">
      <LinkVoltar href="/processos-administrativos" label="Voltar para Processos Administrativos" />
      <h1 className={`${classeTituloPagina} mb-2`}>Comparar requerimentos com o demonstrativo</h1>
      <p className="mb-6 max-w-3xl text-sm text-texto-secundario">
        Para cada requerimento já cadastrado, o sistema pega o período (o informado no cadastro ou o que achar no resumo e
        nas observações), soma as competências do demonstrativo nesse período e mostra a diferença para a
        restituição pedida cadastrada. Corrija os períodos que precisar e grave.
      </p>

      <form method="get" className="mb-6 flex flex-wrap gap-3">
        <select name="clienteId" defaultValue={cliente?.id ?? ""} className={classeInputAuto}>
          <option value="" disabled>
            Selecione o cliente
          </option>
          {clientes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome} ({c._count.processosAdministrativos})
            </option>
          ))}
        </select>
        <button type="submit" className={classeBotaoSecundario}>
          Abrir
        </button>
      </form>

      {cliente && (
        <>
          {comDemonstrativo.map((p) => (
            <p key={p.id} className="mb-4 text-sm text-texto-secundario">
              Demonstrativo importado em{" "}
              <Link href={`/processos-administrativos/${p.id}`} className="underline">
                {p.numeroProtocolo ?? "pedido sem protocolo"}
              </Link>
              {p.status === "A_PROTOCOLAR" &&
                " (A protocolar). Se esses requerimentos já foram protocolados, esse cadastro é duplicado: depois de gravar, pode excluí-lo."}
            </p>
          ))}
          {requerimentos.length === 0 ? (
            <p className="text-sm">Este cliente não tem requerimentos (sem demonstrativo) para comparar.</p>
          ) : (
            <ComparadorDemonstrativo
              clienteId={cliente.id}
              requerimentos={requerimentos}
              demonstrativoImportado={comDemonstrativo[0]?.competencias ?? []}
              action={aplicarComparacaoDemonstrativo}
            />
          )}
        </>
      )}
    </div>
  );
}
