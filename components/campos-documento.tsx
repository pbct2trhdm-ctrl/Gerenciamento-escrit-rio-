"use client";

import { useState } from "react";
import { erroDocumento, mascaraCpfCnpj, type TipoPessoa } from "@/lib/documento";
import { classeInput, classeLabel } from "@/lib/estilos";

/** Tipo (PF/PJ) e CPF/CNPJ com validação dos dígitos e máscara automática. */
export function CamposDocumento({ tipoInicial, documentoInicial }: { tipoInicial: TipoPessoa; documentoInicial: string }) {
  const [tipo, setTipo] = useState<TipoPessoa>(tipoInicial);
  const [documento, setDocumento] = useState(documentoInicial);
  const [tocado, setTocado] = useState(false);
  const erro = erroDocumento(documento, tipo);

  return (
    <>
      <div>
        <label className={classeLabel} htmlFor="tipo">
          Tipo
        </label>
        <select
          id="tipo"
          name="tipo"
          value={tipo}
          onChange={(e) => setTipo(e.target.value === "PJ" ? "PJ" : "PF")}
          className={classeInput}
        >
          <option value="PF">Pessoa Física</option>
          <option value="PJ">Pessoa Jurídica</option>
        </select>
      </div>

      <div>
        <label className={classeLabel} htmlFor="cpfCnpj">
          {tipo === "PJ" ? "CNPJ" : "CPF"}
        </label>
        <input
          id="cpfCnpj"
          name="cpfCnpj"
          value={documento}
          onChange={(e) => {
            setDocumento(e.target.value);
            e.currentTarget.setCustomValidity(erroDocumento(e.target.value, tipo) ?? "");
          }}
          onBlur={(e) => {
            setTocado(true);
            if (!erroDocumento(documento, tipo) && documento.trim()) setDocumento(mascaraCpfCnpj(documento, tipo));
            e.currentTarget.setCustomValidity(erro ?? "");
          }}
          onInvalid={() => setTocado(true)}
          placeholder={tipo === "PJ" ? "00.000.000/0000-00" : "000.000.000-00"}
          aria-invalid={Boolean(tocado && erro)}
          aria-describedby="cpfCnpj-ajuda"
          className={`${classeInput} ${tocado && erro ? "border-red-400" : ""}`}
        />
        <p id="cpfCnpj-ajuda" className={`mt-1 text-xs ${tocado && erro ? "text-red-700" : "text-texto-secundario"}`}>
          {tocado && erro ? erro : tipo === "PJ" ? "Aceita também o CNPJ com letras (formato novo da Receita)." : "Opcional."}
        </p>
      </div>
    </>
  );
}
