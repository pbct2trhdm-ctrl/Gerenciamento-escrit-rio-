import { prisma } from "@/lib/prisma";
import { alternarAcoesDoAssistente, revogarChaveDeAssistente } from "@/lib/actions/assistentes";
import { NovaChaveAssistente } from "@/components/nova-chave-assistente";
import { BotaoEnvio } from "@/components/botao-envio";
import { Badge } from "@/components/badge";
import { classeBotaoPerigo, classeBotaoSecundario, classeCard, classeTituloSecao } from "@/lib/estilos";
import { formatarData } from "@/lib/formatacao";

const NOMES_FERRAMENTAS: Record<string, string> = {
  resumo_do_dia: "Resumo do dia",
  listar_prazos: "Consultou prazos",
  listar_agenda: "Consultou a agenda",
  listar_publicacoes: "Consultou publicações",
  ler_publicacao: "Leu uma publicação",
  buscar_processos: "Buscou processos",
  detalhar_processo: "Abriu um processo",
  buscar_clientes: "Buscou clientes",
  marcar_publicacao_lida: "Marcou publicação como lida",
  marcar_prazo_cumprido: "Deu baixa em prazo",
  confirmar_prazo: "Conferiu prazo",
  criar_prazo: "Criou prazo",
  registrar_andamento: "Registrou andamento",
  agendar_compromisso: "Agendou compromisso",
  pede_atencao: "Consultou o que pede atenção",
  resumo_financeiro: "Consultou o financeiro",
  rascunho_atualizacao_cliente: "Escreveu rascunho ao cliente",
};

/** Data e hora reais (o registro é gravado em UTC de verdade), no horário de Belém. */
const quando = (d: Date) =>
  d.toLocaleString("pt-BR", { timeZone: "America/Belem", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Configurações → Assistentes de IA (conector MCP para Claude Duet e MUSE). */
export async function SecaoAssistentes({ retorno }: { retorno?: string }) {
  const [config, chaves, registros] = await Promise.all([
    prisma.configuracaoAssistentes.findUnique({ where: { id: 1 } }),
    prisma.chaveAssistente.findMany({ where: { revogadaEm: null }, orderBy: { criadaEm: "desc" } }),
    prisma.registroAssistente.findMany({ orderBy: { criadoEm: "desc" }, take: 30, include: { chave: { select: { nome: true } } } }),
  ]);

  return (
    <>
      <h2 id="assistentes" className={`${classeTituloSecao} mb-3 scroll-mt-6`}>
        Assistentes de IA (Claude Duet e MUSE)
      </h2>
      <p className="mb-2 text-sm text-texto-secundario">
        Liga o sistema ao Claude Duet (Anthropic) ou ao MUSE (Meta) por um conector MCP. O assistente passa a consultar
        prazos, agenda, publicações, processos e clientes — e, se você permitir, a fazer algumas ações, sempre registradas
        abaixo.
      </p>
      <p className="mb-4 text-sm text-texto-secundario">
        Precisa do sistema publicado na internet (veja <code>ACESSO-REMOTO.md</code>). Atenção ao sigilo profissional: os dados
        consultados passam pelos servidores da Anthropic ou da Meta.
      </p>
      <div className={`${classeCard} mb-10 space-y-5 text-sm`}>
        {retorno === "revogada" && (
          <p role="status" className="text-tranquilo">
            Conector desligado. O assistente perdeu o acesso na mesma hora.
          </p>
        )}

        {chaves.length > 0 && (
          <ul className="divide-y divide-borda-suave">
            {chaves.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0">
                <div className="min-w-0">
                  <p className="font-medium">
                    {c.nome} <span className="font-mono text-xs text-texto-secundario">…{c.final}</span>
                  </p>
                  <p className="text-xs text-texto-secundario">
                    Criado em {formatarData(c.criadaEm)} ·{" "}
                    {c.ultimoUsoEm ? `último uso ${quando(c.ultimoUsoEm)}` : "ainda não usado"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tier={c.podeAgir ? "atencao" : "tranquilo"}>{c.podeAgir ? "Consulta e ações" : "Só consulta"}</Badge>
                  <form action={alternarAcoesDoAssistente.bind(null, c.id)}>
                    <BotaoEnvio className={classeBotaoSecundario} textoAguardando="Salvando…">
                      {c.podeAgir ? "Deixar só consulta" : "Permitir ações"}
                    </BotaoEnvio>
                  </form>
                  <form action={revogarChaveDeAssistente.bind(null, c.id)}>
                    <BotaoEnvio
                      className={classeBotaoPerigo}
                      textoAguardando="Desligando…"
                      confirmacao={`Desligar o conector de ${c.nome}? O assistente perde o acesso na hora.`}
                    >
                      Desligar
                    </BotaoEnvio>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className={chaves.length > 0 ? "border-t border-borda-suave pt-4" : ""}>
          <p className="mb-3 font-medium">Novo conector</p>
          <NovaChaveAssistente enderecoPublico={config?.enderecoPublico ?? null} />
        </div>

        {registros.length > 0 && (
          <div className="border-t border-borda-suave pt-4">
            <p className="mb-2 font-medium">O que os assistentes fizeram (últimos 30)</p>
            <ul className="space-y-1 text-xs">
              {registros.map((r) => (
                <li key={r.id} className="flex flex-wrap gap-x-2">
                  <span className="text-texto-secundario">{quando(r.criadoEm)}</span>
                  <span className="font-medium">{r.chave.nome}</span>
                  <span className={r.acao && !r.erro ? "font-medium text-atencao" : ""}>
                    {r.erro ? "Tentou: " : ""}
                    {NOMES_FERRAMENTAS[r.ferramenta] ?? r.ferramenta}
                  </span>
                  {r.erro && <span className="text-critico">— não feito: {r.erro}</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </>
  );
}
