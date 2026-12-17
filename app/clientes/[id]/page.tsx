import { normalizarTelefoneWhatsapp } from "@/lib/whatsapp";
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
  formatarMoeda,
  LABEL_ORGAO_PROCESSO_ADMINISTRATIVO,
  LABEL_TIPO_PROCESSO_ADMINISTRATIVO,
} from "@/lib/formatacao";
import { LABEL_TRIBUNAL } from "@/lib/tribunais";
import { documentoValido } from "@/lib/documento";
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
      processosAdministrativos: {
        select: { orgao: true, tipo: true, status: true, valorPedido: true, valorReconhecido: true },
      },
      lembretes: { orderBy: { enviadoEm: "desc" }, take: 5 },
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

  // Administrativos resumidos por órgão + tipo (um cliente pode ter dezenas de requerimentos).
  const resumoAdministrativos = [
    ...cliente.processosAdministrativos
      .reduce((mapa, p) => {
        const chave = `${p.orgao}|${p.tipo}`;
        const atual = mapa.get(chave) ?? { orgao: p.orgao, tipo: p.tipo, qtd: 0, emAndamento: 0, pedido: 0, reconhecido: 0 };
        atual.qtd++;
        if (p.status === "A_PROTOCOLAR" || p.status === "EM_ANALISE" || p.status === "EXIGENCIA_PENDENTE" || p.status === "RECURSO_INTERPOSTO") atual.emAndamento++;
        atual.pedido += p.valorPedido ?? 0;
        atual.reconhecido += p.valorReconhecido ?? 0;
        return mapa.set(chave, atual);
      }, new Map<string, { orgao: string; tipo: string; qtd: number; emAndamento: number; pedido: number; reconhecido: number }>())
      .values(),
  ];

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
          {cliente.cpfCnpj && !documentoValido(cliente.cpfCnpj, cliente.tipo) && (
            <p className="text-xs text-red-700">{cliente.tipo === "PJ" ? "CNPJ" : "CPF"} com dígito inválido — confira.</p>
          )}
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
        <div className="col-span-2 border-t border-borda-suave pt-3">
          <p className="text-texto-secundario">Lembretes por WhatsApp</p>
          {cliente.lembretesWhatsapp ? (
            <p>
              Autorizados
              {cliente.lembretesAutorizadosEm &&
                ` em ${cliente.lembretesAutorizadosEm.toLocaleDateString("pt-BR", { timeZone: "America/Belem" })}`}
              {!normalizarTelefoneWhatsapp(cliente.telefone) && (
                <span className="ml-1 text-xs text-red-700">— mas o telefone do cadastro não é um celular válido.</span>
              )}
            </p>
          ) : (
            <p>Não autorizados (marque no cadastro, se o cliente concordar).</p>
          )}
          {cliente.lembretes.length > 0 && (
            <ul className="mt-2 space-y-1 text-xs">
              {cliente.lembretes.map((l) => (
                <li key={l.id} title={l.mensagem}>
                  <span className={l.status === "ENVIADO" ? "text-tranquilo" : "text-critico"}>
                    {l.status === "ENVIADO" ? "Enviado" : "Não enviado"}
                  </span>{" "}
                  em {l.enviadoEm.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Belem" })} · {l.chave.startsWith("audiencia") ? "audiência" : "reunião"}
                  {l.erro && <span className="text-texto-secundario"> ({l.erro})</span>}
                </li>
              ))}
            </ul>
          )}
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

      <div className="mt-10 flex items-center justify-between mb-3">
        <h2 className={classeTituloSecao}>Processos administrativos</h2>
        <div className="flex gap-2">
          <Link href={`/processos-administrativos/comparar?clienteId=${cliente.id}`} className={classeBotaoSecundario}>
            Comparar com demonstrativo
          </Link>
          <Link href={`/processos-administrativos/lote?clienteId=${cliente.id}`} className={classeBotaoSecundario}>
            Cadastrar vários
          </Link>
          <Link href={`/processos-administrativos/novo?clienteId=${cliente.id}`} className={classeBotaoSecundario}>
            Novo
          </Link>
        </div>
      </div>
      {resumoAdministrativos.length === 0 ? (
        <p className="text-sm text-texto-secundario">Nenhum processo administrativo.</p>
      ) : (
        <ul className="space-y-2">
          {resumoAdministrativos.map((g) => (
            <li key={`${g.orgao}|${g.tipo}`}>
              <Link
                href={`/processos-administrativos?clienteId=${cliente.id}&orgao=${g.orgao}`}
                className={`flex flex-wrap items-center justify-between gap-2 ${classeCardHover}`}
              >
                <div>
                  <p className="font-medium">
                    {LABEL_ORGAO_PROCESSO_ADMINISTRATIVO[g.orgao]} · {LABEL_TIPO_PROCESSO_ADMINISTRATIVO[g.tipo]}
                  </p>
                  <p className="text-sm text-texto-secundario">
                    {g.qtd} {g.qtd === 1 ? "requerimento" : "requerimentos"}
                    {g.emAndamento > 0 && ` · ${g.emAndamento} em andamento`}
                  </p>
                </div>
                {(g.pedido > 0 || g.reconhecido > 0) && (
                  <p className="text-sm tabular-nums text-texto-secundario text-right">
                    {g.pedido > 0 && <>Pedido {formatarMoeda(g.pedido)}</>}
                    {g.reconhecido > 0 && <span className="block">Reconhecido {formatarMoeda(g.reconhecido)}</span>}
                  </p>
                )}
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
