import Link from "next/link";
import type { CompetenciaPedido } from "@/app/generated/prisma/client";
import { formatarData, formatarMoeda } from "@/lib/formatacao";
import { hojeComoData } from "@/lib/datas";
import { diasRestantes } from "@/lib/prazos";
import {
  rotuloCampo,
  exibirValorCampo,
  formatarCompetenciaPedido,
  prescricaoEstimada,
  situacaoPrescricao,
} from "@/lib/demonstrativo";
import { classeBotaoSecundario, classeTituloSecao } from "@/lib/estilos";

function lerColunas(json: string): Record<string, string> {
  try {
    return JSON.parse(json) as Record<string, string>;
  } catch {
    return {};
  }
}

/** Demonstrativo por competência de um pedido administrativo, com o alerta de prescrição. */
export function SecaoDemonstrativo({
  processoId,
  status,
  valorPedidoProcesso,
  competencias,
}: {
  processoId: string;
  status: string;
  valorPedidoProcesso: number | null;
  competencias: CompetenciaPedido[];
}) {
  const hoje = hojeComoData();
  const linhas = competencias.map((c) => ({ ...c, campos: lerColunas(c.colunas), limite: prescricaoEstimada(c.competencia) }));
  const colunas = [...new Set(linhas.flatMap((l) => Object.keys(l.campos)))];
  const total = linhas.reduce((a, l) => a + (l.valorPedido ?? 0), 0);
  const comRisco = linhas.filter((l) => l.riscoPrescricao);
  const valorRisco = comRisco.reduce((a, l) => a + (l.valorPedido ?? 0), 0);
  const situacao = situacaoPrescricao(linhas, hoje);
  const aProtocolar = status === "A_PROTOCOLAR";
  const diasAteLimite = situacao.proximoLimite ? diasRestantes(situacao.proximoLimite) : null;

  return (
    <div className="mt-10" id="demonstrativo">
      <div className="flex items-center justify-between mb-3">
        <h2 className={classeTituloSecao}>Demonstrativo do pedido</h2>
        <Link href={`/processos-administrativos/importar?processoId=${processoId}`} className={classeBotaoSecundario}>
          {linhas.length ? "Substituir demonstrativo" : "Importar demonstrativo"}
        </Link>
      </div>

      {linhas.length === 0 ? (
        <p className="text-sm text-texto-secundario">
          Nenhum demonstrativo. Cole a planilha do pedido (competência por competência) para guardar o cálculo e
          acompanhar a prescrição.
        </p>
      ) : (
        <>
          {aProtocolar && situacao.proximoLimite && diasAteLimite !== null && diasAteLimite <= 90 && (
            <div
              className={`mb-4 rounded-lg border px-4 py-3 text-sm ${
                diasAteLimite <= 15 ? "border-red-200 bg-red-50 text-red-900" : "border-amber-200 bg-amber-50 text-amber-900"
              }`}
            >
              <p className="font-semibold">
                Protocolar até {formatarData(situacao.proximoLimite)}
                {diasAteLimite === 0 ? " (hoje)" : ` (faltam ${diasAteLimite} dia${diasAteLimite === 1 ? "" : "s"})`}
              </p>
              <p className="mt-1">
                Nessa data prescreve{situacao.venceNoProximo.length > 1 ? "m" : ""}{" "}
                {situacao.venceNoProximo.map((c) => formatarCompetenciaPedido(c.competencia)).join(", ")} —{" "}
                {formatarMoeda(situacao.valorProximo)}. Estimativa: 5 anos do recolhimento (CTN art. 168, I; LC
                118/2005, art. 3º), supondo a guia paga no vencimento (dia 20 do mês seguinte). Confira a data real do
                pagamento.
              </p>
            </div>
          )}
          {aProtocolar && situacao.prescritas.length > 0 && (
            <p className="mb-4 text-sm text-red-800">
              Pela estimativa, já prescreveram {situacao.prescritas.length} competência(s) —{" "}
              {formatarMoeda(situacao.valorPrescrito)}.
            </p>
          )}

          <p className="mb-3 text-sm text-texto-secundario">
            {linhas.length} competências · total {formatarMoeda(total)}
            {valorPedidoProcesso != null && Math.abs(valorPedidoProcesso - total) > 0.05 && (
              <span className="text-amber-800"> (o valor do pedido cadastrado é {formatarMoeda(valorPedidoProcesso)})</span>
            )}
            {comRisco.length > 0 && (
              <>
                {" "}
                · com risco de prescrição: {comRisco.length} ({formatarMoeda(valorRisco)}) · sem risco:{" "}
                {formatarMoeda(total - valorRisco)}
              </>
            )}
          </p>

          <div className="overflow-x-auto rounded-2xl border border-borda-suave bg-superficie">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-left text-texto-secundario">
                  {colunas.map((c) => (
                    <th key={c} className="px-3 py-2 font-medium whitespace-nowrap">
                      {rotuloCampo(c)}
                    </th>
                  ))}
                  <th className="px-3 py-2 font-medium whitespace-nowrap">Prescreve em (estim.)</th>
                </tr>
              </thead>
              <tbody>
                {linhas.map((l) => {
                  const vencida = l.limite && l.limite.getTime() < hoje.getTime();
                  const proxima = l.limite && !vencida && diasRestantes(l.limite) <= 60;
                  return (
                    <tr
                      key={l.id}
                      className={`border-b border-slate-100 last:border-0 ${l.riscoPrescricao || proxima ? "bg-red-50/70" : ""}`}
                    >
                      {colunas.map((c) => (
                        <td key={c} className={`px-3 py-1.5 tabular-nums whitespace-nowrap ${c === "valor_pedido" ? "font-medium" : ""}`}>
                          {c === "competencia" ? formatarCompetenciaPedido(l.campos[c] ?? "") : exibirValorCampo(c, l.campos[c] ?? "")}
                        </td>
                      ))}
                      <td className={`px-3 py-1.5 tabular-nums whitespace-nowrap ${vencida ? "text-red-800 line-through" : proxima ? "text-red-800 font-medium" : "text-texto-secundario"}`}>
                        {l.limite ? formatarData(l.limite) : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
