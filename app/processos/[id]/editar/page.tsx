import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { ordenarPorNome } from "@/lib/ordenacao";
import { ProcessoForm } from "@/components/processo-form";
import { atualizarProcesso } from "@/lib/actions/processos";
import { classeTituloPagina } from "@/lib/estilos";
import { LinkVoltar } from "@/components/link-voltar";

export default async function EditarProcessoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [processo, clientes] = await Promise.all([
    prisma.processo.findUnique({ where: { id }, include: { outrosClientes: { select: { clienteId: true } } } }),
    prisma.cliente.findMany({
      orderBy: { nome: "asc" },
      select: { id: true, nome: true, cpfCnpj: true },
    }).then(ordenarPorNome),
  ]);

  if (!processo) {
    notFound();
  }

  return (
    <div>
      <LinkVoltar href={`/processos/${id}`} label="Voltar" />
      <h1 className={`${classeTituloPagina} mb-6`}>Editar processo</h1>
      <ProcessoForm
        processo={processo}
        clientes={clientes}
        outrosClientesIds={processo.outrosClientes.map((o) => o.clienteId)}
        action={atualizarProcesso.bind(null, id)}
      />
    </div>
  );
}
