"use client";

import { useRef, useState } from "react";
import { BotaoEnvio } from "@/components/botao-envio";
import { classeInputAuto, classeBotaoPrimario } from "@/lib/estilos";

/** Envio de arquivos para uma subpasta do cliente/processo. */
export function EnviarDocumentosForm({
  subpastas,
  action,
}: {
  subpastas: readonly string[];
  action: (formData: FormData) => Promise<void>;
}) {
  const formulario = useRef<HTMLFormElement>(null);
  const [quantidade, setQuantidade] = useState(0);

  return (
    <form
      ref={formulario}
      action={async (dados) => {
        await action(dados);
        formulario.current?.reset();
        setQuantidade(0);
      }}
      className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-superficie/60 p-3"
    >
      <label htmlFor="arquivos-documentos" className="sr-only">
        Arquivos
      </label>
      <input
        id="arquivos-documentos"
        name="arquivos"
        type="file"
        multiple
        required
        onChange={(e) => setQuantidade(e.target.files?.length ?? 0)}
        className="w-full min-w-0 text-sm sm:w-auto sm:flex-1 file:mr-3 file:rounded-lg file:border file:border-slate-300 file:bg-superficie file:px-3 file:py-1.5 file:text-sm file:text-texto-principal hover:file:bg-fundo"
      />
      <label htmlFor="subpasta-documentos" className="sr-only">
        Pasta de destino
      </label>
      <select id="subpasta-documentos" name="subpasta" required defaultValue="" className={`${classeInputAuto} min-w-0 flex-1 sm:flex-none`}>
        <option value="" disabled>
          Guardar em…
        </option>
        {subpastas.map((s) => (
          <option key={s || "raiz"} value={s || "."}>
            {s || "Pasta principal"}
          </option>
        ))}
      </select>
      <BotaoEnvio className={classeBotaoPrimario} textoAguardando="Enviando…">
        {quantidade > 1 ? `Enviar ${quantidade} arquivos` : "Enviar"}
      </BotaoEnvio>
    </form>
  );
}
