"use client";

import { classeInput } from "@/lib/estilos";

/** Lista as pastas do OneDrive e preenche o campo "Caminho da pasta" ao escolher. */
export function SeletorPastaOneDrive({ pastas, atual }: { pastas: { caminho: string; rotulo: string }[]; atual: string | null }) {
  return (
    <div>
      <label htmlFor="pasta-onedrive" className="block text-sm font-medium">
        Escolher no OneDrive
      </label>
      <select
        id="pasta-onedrive"
        defaultValue={pastas.some((p) => p.caminho === atual) ? atual! : ""}
        onChange={(e) => {
          const campo = document.getElementById("caminho-pastas") as HTMLInputElement | null;
          if (campo && e.target.value) campo.value = e.target.value;
        }}
        className={`${classeInput} mt-1`}
      >
        <option value="">Selecione a pasta com as pastas dos clientes…</option>
        {pastas.map((p) => (
          <option key={p.caminho} value={p.caminho}>
            {p.rotulo}
          </option>
        ))}
      </select>
    </div>
  );
}
