import Link from "next/link";
import { calcularJurimetria, type Linha } from "@/lib/jurimetria";
import { formatarMoeda, LABEL_ORGAO_PROCESSO_ADMINISTRATIVO } from "@/lib/formatacao";
import { LABEL_TRIBUNAL } from "@/lib/tribunais";
import { classeTituloPagina } from "@/lib/estilos";

export const dynamic = "force-dynamic";

const classeCartao = "rounded-2xl border border-borda-suave bg-superficie p-4 shadow-xs";

function Numero({ titulo, valor, contexto }: { titulo: string; valor: string; contexto?: string }) {
  return (
    <div className={classeCartao}>
      <p className="text-sm text-texto-secundario">{titulo}</p>
      <p className="mt-1 font-display text-2xl font-semibold tabular-nums">{valor}</p>
      {contexto && <p className="mt-0.5 text-xs text-texto-secundario">{contexto}</p>}
    </div>
  );
}

/** Barras horizontais de uma série só: rótulo à esquerda, número escrito ao lado (sem depender da cor). */
function Barras({
  linhas,
  formatar = (n) => String(n),
  limite = 10,
  vazio = "Sem dados ainda.",
}: {
  linhas: Linha[];
  formatar?: (n: number) => string;
  limite?: number;
  vazio?: string;
}) {
  if (!linhas.length) return <p className="text-sm text-texto-secundario">{vazio}</p>;
  const visiveis = linhas.slice(0, limite);
  const resto = linhas.slice(limite);
  const maximo = Math.max(...visiveis.map((l) => l.valor), 1);
  return (
    <div>
      <ul className="space-y-1.5 text-sm">
        {visiveis.map((l) => {
          const rotulo = l.href ? (
            <Link href={l.href} className="hover:underline">
              {l.rotulo}
            </Link>
          ) : (
            l.rotulo
          );
          return (
            <li
              key={l.rotulo}
              className="group grid grid-cols-[minmax(0,8rem)_minmax(2rem,1fr)_auto] items-center gap-3 rounded-md px-1 py-0.5 hover:bg-fundo sm:grid-cols-[minmax(0,12rem)_minmax(2rem,1fr)_auto]"
              title={`${l.rotulo}: ${formatar(l.valor)}${l.detalhe ? ` (${l.detalhe})` : ""}`}
            >
              <span className="truncate">{rotulo}</span>
              <span className="flex h-3 items-center">
                <span
                  className="h-3 rounded-r bg-accent/80 transition-colors group-hover:bg-accent"
                  style={{ width: `${(l.valor / maximo) * 100}%`, minWidth: 2 }}
                />
              </span>
              <span className="text-right tabular-nums">
                <span className="whitespace-nowrap">{formatar(l.valor)}</span>
                {l.detalhe && <span className="block text-xs leading-tight text-texto-secundario sm:ml-1.5 sm:inline">{l.detalhe}</span>}
              </span>
            </li>
          );
        })}
      </ul>
      {resto.length > 0 && (
        <p className="mt-2 text-xs text-texto-secundario">
          + {resto.length} {resto.length === 1 ? "outro" : "outros"} ({formatar(resto.reduce((t, l) => t + l.valor, 0))} no total)
        </p>
      )}
    </div>
  );
}

function Bloco({ titulo, explicacao, children }: { titulo: string; explicacao?: string; children: React.ReactNode }) {
  return (
    <section className={`min-w-0 ${classeCartao}`}>
      <h2 className="font-display text-base font-semibold">{titulo}</h2>
      {explicacao && <p className="mb-3 mt-0.5 text-xs text-texto-secundario">{explicacao}</p>}
      {!explicacao && <div className="mb-3" />}
      {children}
    </section>
  );
}

const meses = (dias: number) => {
  if (dias < 60) return `${dias} dias`;
  const m = dias / 30.44;
  return m < 24 ? `${Math.round(m)} meses` : `${(m / 12).toFixed(1).replace(".", ",")} anos`;
};

export default async function JurimetriaPage() {
  const j = await calcularJurimetria();

  return (
    <div className="max-w-6xl space-y-6">
      <header>
        <h1 className={classeTituloPagina}>Jurimetria da carteira</h1>
        <p className="mt-1 text-sm text-texto-secundario">
          Números do próprio escritório, calculados a partir dos processos, publicações e andamentos cadastrados. Quanto mais
          completo o cadastro, mais fiéis os números.
        </p>
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero titulo="Processos em andamento" valor={String(j.ativos)} contexto={`${j.encerrados} encerrados ou arquivados`} />
        <Numero
          titulo="Valor das causas em andamento"
          valor={j.valorCausas ? formatarMoeda(j.valorCausas) : "—"}
          contexto={j.semValor ? `${j.semValor} sem valor da causa cadastrado` : "Todos com valor cadastrado"}
        />
        <Numero
          titulo="Clientes com processo"
          valor={String(j.clientesComProcesso)}
          contexto={j.porCliente[0] ? `Maior: ${Math.round(j.maiorCliente * 100)}% da carteira` : undefined}
        />
        <Numero
          titulo="Tempo até a sentença (mediana)"
          valor={j.medianaSentenca ? meses(j.medianaSentenca) : "—"}
          contexto={
            j.processosComSentenca
              ? `Estimado em ${j.processosComSentenca} ${j.processosComSentenca === 1 ? "processo" : "processos"}`
              : "Nenhuma sentença registrada ainda"
          }
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Bloco titulo="Processos em andamento por área" explicacao="Ao lado, o total da área contando os encerrados.">
          <Barras linhas={j.porArea} />
        </Bloco>

        <Bloco
          titulo="Concentração por cliente"
          explicacao={
            j.maiorCliente >= 0.2
              ? `Atenção: um só cliente responde por ${Math.round(j.maiorCliente * 100)}% dos processos em andamento.`
              : "Processos em andamento de cada cliente."
          }
        >
          <Barras linhas={j.porCliente} />
        </Bloco>

        <Bloco titulo="Por tribunal" explicacao="Processos em andamento.">
          <Barras
            linhas={j.porTribunal.map((l) => ({ ...l, rotulo: LABEL_TRIBUNAL[l.rotulo]?.split(" — ")[0] ?? l.rotulo }))}
            vazio="Nenhum processo com tribunal cadastrado."
          />
        </Bloco>

        <Bloco titulo="Por comarca" explicacao="Processos em andamento.">
          <Barras linhas={j.porComarca} vazio="Nenhum processo com comarca cadastrada." />
        </Bloco>

        <Bloco
          titulo="Tempo até a sentença, por área"
          explicacao="Mediana entre o primeiro registro do processo (andamento, publicação ou cadastro) e a primeira sentença. É uma estimativa: processos cadastrados já perto da sentença puxam o número para baixo."
        >
          <Barras linhas={j.tempoPorArea} formatar={meses} vazio="Nenhuma sentença registrada ainda." />
        </Bloco>

        <Bloco titulo="Ano de ajuizamento" explicacao="Pelo número CNJ de todos os processos (inclui encerrados).">
          <Barras linhas={j.porAno} limite={12} vazio="Nenhum processo com número CNJ." />
        </Bloco>

        <Bloco
          titulo="Resultado de mérito, por área"
          explicacao={`Sentenças procedentes/improcedentes e condenações/absolvições cujo polo do cliente está cadastrado (${j.decisoes} decisões no acervo).`}
        >
          {j.meritoPorArea.length === 0 ? (
            <p className="text-sm text-texto-secundario">
              Ainda não há decisões de mérito com o polo do cliente cadastrado.{" "}
              <Link href="/decisoes" className="text-accent underline">
                Ver o acervo
              </Link>
            </p>
          ) : (
            <ul className="space-y-2.5 text-sm">
              {j.meritoPorArea.map((m) => (
                <li key={m.area} title={`${m.area}: ${m.favor} a favor, ${m.contra} contra`}>
                  <div className="flex justify-between gap-3">
                    <span>{m.area}</span>
                    <span className="tabular-nums">
                      <strong>{Math.round((m.favor / m.total) * 100)}%</strong> a favor{" "}
                      <span className="text-xs text-texto-secundario">
                        ({m.favor} de {m.total})
                      </span>
                    </span>
                  </div>
                  <div className="mt-1 flex h-2.5 gap-0.5 overflow-hidden rounded">
                    {m.favor > 0 && <span className="bg-tranquilo" style={{ flexGrow: m.favor }} />}
                    {m.contra > 0 && <span className="bg-critico/70" style={{ flexGrow: m.contra }} />}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Bloco>

        <Bloco titulo="Processos administrativos por órgão" explicacao="Valor pedido e valor reconhecido (quando cadastrados).">
          {j.administrativos.length === 0 ? (
            <p className="text-sm text-texto-secundario">Nenhum processo administrativo.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-texto-secundario">
                  <tr>
                    <th className="py-1 pr-3 font-medium">Órgão</th>
                    <th className="py-1 pr-3 text-right font-medium">Qtd.</th>
                    <th className="py-1 pr-3 text-right font-medium">Pedido</th>
                    <th className="py-1 pr-3 text-right font-medium">Reconhecido</th>
                    <th className="py-1 text-right font-medium">Deferidos</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {j.administrativos.map((a) => (
                    <tr key={a.orgao}>
                      <td className="py-1.5 pr-3">{LABEL_ORGAO_PROCESSO_ADMINISTRATIVO[a.orgao] ?? a.orgao}</td>
                      <td className="py-1.5 pr-3 text-right">{a.n}</td>
                      <td className="py-1.5 pr-3 text-right">{a.pedido ? formatarMoeda(a.pedido) : "—"}</td>
                      <td className="py-1.5 pr-3 text-right">{a.reconhecido ? formatarMoeda(a.reconhecido) : "—"}</td>
                      <td className="py-1.5 text-right">
                        {a.deferidos + a.indeferidos ? `${a.deferidos} de ${a.deferidos + a.indeferidos} decididos` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Bloco>
      </div>
    </div>
  );
}
