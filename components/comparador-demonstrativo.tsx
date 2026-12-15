"use client";

import { useMemo, useState } from "react";
import {
  lerDemonstrativo,
  lerPeriodoDigitado,
  competenciasNoPeriodo,
  formatarCompetenciaPedido,
  chaveCompetencia,
} from "@/lib/demonstrativo";
import { formatarMoeda, LABEL_STATUS_PROCESSO_ADMINISTRATIVO } from "@/lib/formatacao";
import { classeInput, classeInputAuto, classeLabel, classeBotaoPrimario, classeBotaoSecundario } from "@/lib/estilos";

export type RequerimentoComparacao = {
  id: string;
  protocolo: string | null;
  status: string;
  tipo: string;
  valorPedido: number | null;
  periodo: string;
  origemPeriodo: "cadastrado" | "detectado" | null;
};

type Competencia = { competencia: string; valorPedido: number | null };

export function ComparadorDemonstrativo({
  clienteId,
  requerimentos,
  demonstrativoImportado,
  action,
}: {
  clienteId: string;
  requerimentos: RequerimentoComparacao[];
  demonstrativoImportado: Competencia[];
  action: (formData: FormData) => void;
}) {
  const [texto, setTexto] = useState("");
  const [periodos, setPeriodos] = useState<Record<string, string>>(
    Object.fromEntries(requerimentos.map((r) => [r.id, r.periodo]))
  );
  const [marcados, setMarcados] = useState<Record<string, boolean | undefined>>({});

  const competencias: Competencia[] = useMemo(() => {
    if (texto.trim()) return lerDemonstrativo(texto).linhas;
    return demonstrativoImportado;
  }, [texto, demonstrativoImportado]);

  const linhas = requerimentos.map((r) => {
    const periodo = lerPeriodoDigitado(periodos[r.id]);
    const comps = periodo ? competenciasNoPeriodo(competencias, periodo) : [];
    const valor = comps.length ? Math.round(comps.reduce((a, c) => a + (c.valorPedido ?? 0), 0) * 100) / 100 : null;
    const igual = valor != null && r.valorPedido != null && Math.abs(valor - r.valorPedido) < 0.01;
    const situacao = !periodo
      ? "sem-periodo"
      : valor == null
        ? "fora"
        : r.valorPedido == null
          ? "novo"
          : igual
            ? "igual"
            : "diferente";
    const padrao = situacao === "novo" || situacao === "diferente" || (situacao === "igual" && r.origemPeriodo !== "cadastrado");
    return { r, periodo, comps, valor, situacao, aplicar: marcados[r.id] ?? padrao };
  });

  // Cobertura: competências sem requerimento e as que aparecem em mais de um.
  const cobertura = new Map<string, number>();
  for (const l of linhas) for (const c of l.comps) cobertura.set(c.competencia, (cobertura.get(c.competencia) ?? 0) + 1);
  const semRequerimento = competencias.filter((c) => !cobertura.has(c.competencia));
  const repetidas = competencias.filter((c) => (cobertura.get(c.competencia) ?? 0) > 1);
  const totalDemonstrativo = competencias.reduce((a, c) => a + (c.valorPedido ?? 0), 0);
  const totalCadastrado = requerimentos.reduce((a, r) => a + (r.valorPedido ?? 0), 0);
  const totalCalculado = linhas.reduce((a, l) => a + (l.valor ?? 0), 0);
  const listar = (l: Competencia[]) =>
    l
      .slice()
      .sort((a, b) => (chaveCompetencia(a.competencia) ?? 0) - (chaveCompetencia(b.competencia) ?? 0))
      .map((c) => formatarCompetenciaPedido(c.competencia))
      .join(", ");

  const rotulo: Record<string, [string, string]> = {
    "sem-periodo": ["Informe o período", "text-amber-800"],
    fora: ["Nenhuma competência do demonstrativo nesse período", "text-amber-800"],
    novo: ["Sem valor cadastrado", "text-texto-principal"],
    igual: ["Confere", "text-emerald-800"],
    diferente: ["Valor diferente", "text-red-800"],
  };

  return (
    <div className="space-y-6">
      <div className="max-w-3xl">
        <label className={classeLabel} htmlFor="texto">
          Demonstrativo (planilha)
        </label>
        <textarea
          id="texto"
          rows={texto ? 8 : 4}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder={
            demonstrativoImportado.length
              ? `Usando o demonstrativo já importado (${demonstrativoImportado.length} competências). Para usar outro, cole aqui.`
              : "Cole aqui o texto da planilha: linhas campo;valor e a tabela competencia;…;valor_pedido"
          }
          className={`${classeInput} font-mono text-xs`}
        />
        <p className="mt-1 text-sm text-texto-secundario">
          {competencias.length} competências · total {formatarMoeda(totalDemonstrativo)}
        </p>
      </div>

      {competencias.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-3 text-sm">
          <div className="rounded-xl border border-borda-suave bg-superficie px-4 py-3">
            <p className="text-texto-secundario">Total do demonstrativo</p>
            <p className="text-lg font-semibold tabular-nums">{formatarMoeda(totalDemonstrativo)}</p>
          </div>
          <div className="rounded-xl border border-borda-suave bg-superficie px-4 py-3">
            <p className="text-texto-secundario">Soma pelos períodos dos requerimentos</p>
            <p className="text-lg font-semibold tabular-nums">{formatarMoeda(totalCalculado)}</p>
          </div>
          <div className="rounded-xl border border-borda-suave bg-superficie px-4 py-3">
            <p className="text-texto-secundario">Restituição pedida hoje cadastrada</p>
            <p className="text-lg font-semibold tabular-nums">{formatarMoeda(totalCadastrado)}</p>
          </div>
        </div>
      )}

      {semRequerimento.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="font-semibold">
            {semRequerimento.length} competência(s) do demonstrativo sem requerimento —{" "}
            {formatarMoeda(semRequerimento.reduce((a, c) => a + (c.valorPedido ?? 0), 0))}
          </p>
          <p className="mt-1">{listar(semRequerimento)}</p>
          <p className="mt-1 text-xs">
            Ou o período desses requerimentos não foi informado, ou ainda não foram pedidas (atenção à prescrição).
          </p>
        </div>
      )}
      {repetidas.length > 0 && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          <p className="font-semibold">Competências em mais de um requerimento: {listar(repetidas)}</p>
          <p className="mt-1 text-xs">Confira os períodos — o valor dessas competências está sendo contado duas vezes.</p>
        </div>
      )}

      <form action={action}>
        <input type="hidden" name="clienteId" value={clienteId} />
        <div className="overflow-x-auto rounded-2xl border border-borda-suave bg-superficie">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wider text-texto-secundario">
                <th className="px-3 py-3 font-medium">Gravar</th>
                <th className="px-3 py-3 font-medium">Protocolo</th>
                <th className="px-3 py-3 font-medium">Período</th>
                <th className="px-3 py-3 font-medium text-right">Cadastrado</th>
                <th className="px-3 py-3 font-medium text-right">Pelo demonstrativo</th>
                <th className="px-3 py-3 font-medium">Situação</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map(({ r, comps, valor, situacao, aplicar }) => (
                <tr key={r.id} className="border-b border-slate-100 last:border-0 align-top">
                  <td className="px-3 py-2">
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name={`valor_${r.id}`} value={valor ?? ""} />
                    <input
                      type="checkbox"
                      name={`aplicar_${r.id}`}
                      checked={aplicar}
                      disabled={valor == null && !lerPeriodoDigitado(periodos[r.id])}
                      onChange={(e) => setMarcados((m) => ({ ...m, [r.id]: e.target.checked }))}
                      aria-label={`Gravar ${r.protocolo ?? "requerimento"}`}
                    />
                  </td>
                  <td className="px-3 py-2">
                    <a href={`/processos-administrativos/${r.id}`} target="_blank" className="font-medium underline-offset-2 hover:underline">
                      {r.protocolo || "Sem protocolo"}
                    </a>
                    <p className="text-xs text-texto-secundario">{LABEL_STATUS_PROCESSO_ADMINISTRATIVO[r.status]}</p>
                  </td>
                  <td className="px-3 py-2">
                    <input
                      name={`periodo_${r.id}`}
                      value={periodos[r.id] ?? ""}
                      onChange={(e) => setPeriodos((p) => ({ ...p, [r.id]: e.target.value }))}
                      placeholder="ex.: 11/2021"
                      className={`${classeInputAuto} w-44`}
                    />
                    {r.origemPeriodo === "detectado" && periodos[r.id] === r.periodo && (
                      <p className="mt-0.5 text-xs text-texto-secundario">lido do resumo/observações</p>
                    )}
                    {comps.length > 1 && (
                      <p className="mt-0.5 text-xs text-texto-secundario">{comps.length} competências</p>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {r.valorPedido != null ? formatarMoeda(r.valorPedido) : "—"}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums font-medium">{valor != null ? formatarMoeda(valor) : "—"}</td>
                  <td className={`px-3 py-2 text-xs ${rotulo[situacao][1]}`}>{rotulo[situacao][0]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="submit" className={classeBotaoPrimario}>
            Gravar período e restituição pedida dos marcados ({linhas.filter((l) => l.aplicar).length})
          </button>
          <button
            type="button"
            className={classeBotaoSecundario}
            onClick={() => setMarcados(Object.fromEntries(linhas.map((l) => [l.r.id, l.valor != null])))}
          >
            Marcar todos com valor
          </button>
        </div>
      </form>
    </div>
  );
}
