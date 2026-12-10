"use client";

import { BuscaRapida } from "@/components/busca-rapida";
import { SinoAvisos } from "@/components/sino-avisos";
import { useAvisos } from "@/components/avisos-contexto";
import { NOME_ADVOGADO, OAB_ADVOGADO } from "@/lib/escritorio";

const iniciais = NOME_ADVOGADO.split(" ")
  .filter((parte) => parte.length > 2)
  .map((parte) => parte[0])
  .slice(0, 2)
  .join("");

/** Barra do topo no computador: busca rápida, avisos e identificação do advogado. */
export function BarraSuperior() {
  const { avisos } = useAvisos();
  return (
    <header className="sticky top-0 z-30 hidden items-center gap-4 bg-fundo/85 px-8 py-3 backdrop-blur md:flex">
      <div className="w-full max-w-md">
        <BuscaRapida id="busca-topo" />
      </div>
      <div className="ml-auto flex items-center gap-3">
        <SinoAvisos avisos={avisos} />
        <div className="flex items-center gap-2.5 rounded-full border border-borda-suave bg-superficie py-1 pl-1 pr-4 shadow-xs">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-pastel-pessego text-xs font-semibold text-texto-principal">
            {iniciais}
          </span>
          <span className="leading-tight">
            <span className="block text-sm font-semibold">{NOME_ADVOGADO}</span>
            <span className="block text-[11px] text-texto-secundario">{OAB_ADVOGADO}</span>
          </span>
        </div>
      </div>
    </header>
  );
}
