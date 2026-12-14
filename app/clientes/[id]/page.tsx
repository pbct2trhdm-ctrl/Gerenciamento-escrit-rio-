import Link from "next/link";
import { incluirOutrosClientes } from "@/lib/clientes-processo";
import { SecaoDocumentos } from "@/components/secao-documentos";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import {
  LABEL_TIPO_CLIENTE,
  LABEL_STATUS_PROCESSO,
  formatarArea,
  formatarData,
  formatarVaraComarca,
} from "@/lib/formatacao";
import { LABEL_TRIBUNAL } from "@/lib/tribunais";
import { excluirCliente } from "@/lib/actions/clientes";
import { tierStatus } from "@/lib/urgencia";
import { Badge } from "@/components/badge";
import { EmptyState } from "@/components/empty-state";
import { LinkVoltar } from "@/components/link-voltar";
import {
  classeBotaoPrimario,
  classeBotaoSecundario,
  classeBotaoPerigo,
  classeCard,
  classeCardHover,
  classeTituloPagina,
  classeTituloSecao,
} from "@/lib/estilos";

export default async function ClienteDetalhePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const cliente = await prisma.cliente.findUnique({
    where: { id },
    include: {
      processos: { orderBy: { criadoEm: "desc" }, include: incluirOutrosClientes },
      processosCompartilhados: {
        include: { processo: { include: { cliente: { select: { id: true, nome: true } }, ...incluirOutrosClientes } } },
      },
    },
  });

  if (!cliente) {
    notFound();
  }
  // Processos do cliente: os em que é o principal e os compartilhados com outro cliente.
  const processosDoCliente = [
    ...cliente.processos.map((p) => ({ ...p, principal: true, nomePrincipal: cliente.nome })),
    ...cliente.processosCompartilhados.map(({ processo: p }) => ({ ...p, principal: false, nomePrincipal: p.cliente.nome })),
  ].sort((a, b) => b.criadoEm.getTime() - a.criadoEm.getTime());

  return (
    <div className="max-w-6xl">
      <LinkVoltar href="/clientes" label="Voltar para Clientes" />
      <div className="flex items-center justify-between mb-1">
        <h1 className={classeTituloPagina}>{cliente.nome}</h1>
        <div className="flex gap-2">
          <Link href={`/clientes/${cliente.id}/editar`} className={classeBotaoSecundario}>
            Editar
          </Link>
          <form action={excluirCliente.bind(null, cliente.id)}>
            <button type="submit" className={classeBotaoPerigo}>
              Excluir
            </button>
          </form>
        </div>
      </div>
      <p className="text-texto-secundario mb-6">{LABEL_TIPO_CLIENTE[cliente.tipo]}</p>

      <div className={`grid grid-cols-2 gap-4 mb-8 text-sm ${classeCard}`}>
        <div>
          <p className="text-texto-secundario">CPF/CNPJ</p>
          <p className="tabular-nums">{cliente.cpfCnpj || "—"}</p>
        </div>
        <div>
          <p className="text-texto-secundario">Telefone</p>
          <p className="tabular-nums">{cliente.telefone || "—"}</p>
        </div>
        <div>
          <p className="text-texto-secundario">Email</p>
          <p>{cliente.email || "—"}</p>
        </div>
        <div>
          <p className="text-texto-secundario">Observações</p>
          <p className="whitespace-pre-wrap">{cliente.observacoes || "—"}</p>
        </div>
      </div>

      <div className="flex items-center justify-between mb-3">
        <h2 className={classeTituloSecao}>Processos vinculados</h2>
        <Link href={`/processos/novo?clienteId=${cliente.id}`} className={classeBotaoPrimario}>
          Novo processo
        </Link>
      </div>

      {processosDoCliente.length === 0 ? (
        <EmptyState
          mensagem="Nenhum processo vinculado."
          acaoHref={`/processos/novo?clienteId=${cliente.id}`}
          acaoLabel="Adicionar o primeiro processo"
        />
      ) : (
        <ul className="space-y-2">
          {processosDoCliente.map((processo) => (
            <li key={processo.id}>
              <Link href={`/processos/${processo.id}`} className={`block ${classeCardHover}`}>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">
                      {processo.numeroProcesso ?? "Sem número"}
                    </p>
                    {(processo.outrosClientes.length > 0 || !processo.principal) && (
                      <p className="text-xs text-texto-secundario">
                        Com{" "}
                        {[processo.nomePrincipal, ...processo.outrosClientes.map((o) => o.cliente.nome)]
                          .filter((nome) => nome !== cliente.nome)
                          .join(", ")}
                      </p>
                    )}
                    <p className="text-sm text-texto-secundario">
                      {formatarArea(processo.area, processo.areaOutraDescricao)}
                      {processo.tribunal ? ` · ${LABEL_TRIBUNAL[processo.tribunal]}` : ""} ·{" "}
                      {formatarVaraComarca(processo.vara, processo.comarca)}
                    </p>
                  </div>
                  <div className="text-right">
                    <Badge tier={tierStatus(processo.status)}>
                      {LABEL_STATUS_PROCESSO[processo.status]}
                    </Badge>
                    <p className="text-xs text-texto-secundario mt-1 tabular-nums">
                      {formatarData(processo.criadoEm)}
                    </p>
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-10">
        <SecaoDocumentos alvo={{ tipo: "cliente", id: cliente.id }} />
      </div>
    </div>
  );
}
