import { prisma } from "@/lib/prisma";
import { ordenarPorNome } from "@/lib/ordenacao";
import { LoteAdministrativoForm } from "@/components/lote-administrativo-form";
import { criarProcessosAdministrativosEmLote } from "@/lib/actions/processos-administrativos";
import { classeTituloPagina } from "@/lib/estilos";
import { LinkVoltar } from "@/components/link-voltar";
import { hojeIsoLocal } from "@/lib/datas";

export default async function LoteProcessosAdministrativosPage({
  searchParams,
}: {
  searchParams: Promise<{ clienteId?: string }>;
}) {
  const { clienteId } = await searchParams;
  const clientes = await prisma.cliente
    .findMany({ orderBy: { nome: "asc" }, select: { id: true, nome: true, cpfCnpj: true } })
    .then(ordenarPorNome);

  return (
    <div>
      <LinkVoltar href="/processos-administrativos" label="Voltar para Processos Administrativos" />
      <h1 className={`${classeTituloPagina} mb-2`}>Cadastrar vários requerimentos</h1>
      <p className="mb-6 max-w-2xl text-sm text-texto-secundario">
        Para quando o mesmo cliente tem muitos pedidos iguais no mesmo órgão — por exemplo, dezenas de pedidos de
        restituição na Receita Federal. Cada linha vira um requerimento, e a lista os mostra agrupados.
      </p>
      <LoteAdministrativoForm
        clientes={clientes}
        clienteIdPadrao={clienteId}
        hoje={hojeIsoLocal()}
        action={criarProcessosAdministrativosEmLote}
      />
    </div>
  );
}
