import { notFound } from "next/navigation";
import { carregarFeriadosLocais } from "@/lib/feriados";
import { prisma } from "@/lib/prisma";
import { ordenarProcessosPorCliente } from "@/lib/ordenacao";
import { PrazoForm } from "@/components/prazo-form";
import { atualizarPrazo } from "@/lib/actions/prazos";
import { classeTituloPagina } from "@/lib/estilos";
import { LinkVoltar } from "@/components/link-voltar";

export default async function EditarPrazoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [prazo, processos] = await Promise.all([
    prisma.prazo.findUnique({ where: { id } }),
    prisma.processo.findMany({
      orderBy: { criadoEm: "desc" },
      select: { id: true, numeroProcesso: true, cliente: { select: { nome: true } } },
    }).then(ordenarProcessosPorCliente),
  ]);

  if (!prazo) {
    notFound();
  }

  return (
    <div>
      <LinkVoltar href="/prazos" label="Voltar para Prazos" />
      <h1 className={`${classeTituloPagina} mb-6`}>Editar prazo</h1>
      <PrazoForm
        feriadosLocais={[...(await carregarFeriadosLocais())]}
        prazo={prazo}
        processos={processos}
        action={atualizarPrazo.bind(null, id)}
      />
    </div>
  );
}
