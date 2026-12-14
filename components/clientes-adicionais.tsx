"use client";

import { useState } from "react";
import { classeInput, classeLabel } from "@/lib/estilos";

type ClienteOpcao = { id: string; nome: string; cpfCnpj: string | null };

/**
 * Outros clientes do escritório no mesmo processo (todos no mesmo polo do
 * cliente principal). Cada escolhido vira um campo oculto "outrosClientes".
 */
export function ClientesAdicionais({
  clientes,
  iniciais,
  principalId,
}: {
  clientes: ClienteOpcao[];
  iniciais: string[];
  principalId: string;
}) {
  const [escolhidos, setEscolhidos] = useState<string[]>(iniciais);
  const disponiveis = clientes.filter((c) => c.id !== principalId && !escolhidos.includes(c.id));
  const visiveis = escolhidos.filter((id) => id !== principalId);

  return (
    <div>
      <label className={classeLabel} htmlFor="adicionar-cliente">
        Outros clientes no mesmo processo <span className="font-normal text-texto-secundario">(opcional)</span>
      </label>
      {visiveis.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2">
          {visiveis.map((id) => {
            const cliente = clientes.find((c) => c.id === id);
            return (
              <li
                key={id}
                className="inline-flex items-center gap-1.5 rounded-full border border-borda-suave bg-slate-50 py-1 pl-3 pr-1 text-sm"
              >
                <input type="hidden" name="outrosClientes" value={id} />
                {cliente?.nome ?? "Cliente"}
                <button
                  type="button"
                  onClick={() => setEscolhidos((atual) => atual.filter((x) => x !== id))}
                  aria-label={`Tirar ${cliente?.nome ?? "cliente"} do processo`}
                  className="grid h-6 w-6 place-items-center rounded-full text-texto-secundario hover:bg-slate-200 hover:text-critico"
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <select
        id="adicionar-cliente"
        value=""
        onChange={(e) => e.target.value && setEscolhidos((atual) => [...atual, e.target.value])}
        className={classeInput}
      >
        <option value="">+ Adicionar cliente…</option>
        {disponiveis.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nome}
            {c.cpfCnpj ? ` (${c.cpfCnpj})` : ""}
          </option>
        ))}
      </select>
      <p className="mt-1 text-xs text-texto-secundario">
        Todos ficam no mesmo polo (campo &quot;Seu cliente é&quot;). O processo aparece na ficha de cada um; a pasta e as
        atualizações ficam com o cliente principal.
      </p>
    </div>
  );
}
