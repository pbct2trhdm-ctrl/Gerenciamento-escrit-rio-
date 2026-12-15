"use client";

import { useState } from "react";
import type { Cliente } from "@/app/generated/prisma/client";
import {
  LABEL_ORGAO_PROCESSO_ADMINISTRATIVO,
  ORGAOS_PROCESSO_ADMINISTRATIVO,
  LABEL_TIPO_PROCESSO_ADMINISTRATIVO,
  TIPOS_POR_ORGAO_ADMINISTRATIVO,
  LABEL_STATUS_PROCESSO_ADMINISTRATIVO,
  STATUS_PROCESSO_ADMINISTRATIVO,
} from "@/lib/formatacao";
import { classeInput, classeLabel, classeBotaoPrimario } from "@/lib/estilos";

export function LoteAdministrativoForm({
  clientes,
  clienteIdPadrao,
  hoje,
  action,
}: {
  clientes: Pick<Cliente, "id" | "nome" | "cpfCnpj">[];
  clienteIdPadrao?: string;
  hoje: string;
  action: (formData: FormData) => void;
}) {
  const [orgao, setOrgao] = useState<string>("RECEITA_FEDERAL");
  const [tipo, setTipo] = useState<string>("RESTITUICAO");
  const [linhas, setLinhas] = useState("");
  const tiposDisponiveis = TIPOS_POR_ORGAO_ADMINISTRATIVO[orgao] ?? [];
  const quantidade = linhas.split(/\r?\n/).filter((l) => l.trim()).length;

  return (
    <form action={action} className="max-w-2xl space-y-4">
      <div>
        <label className={classeLabel} htmlFor="clienteId">
          Cliente
        </label>
        <select id="clienteId" name="clienteId" required defaultValue={clienteIdPadrao ?? ""} className={classeInput}>
          <option value="" disabled>
            Selecione um cliente
          </option>
          {clientes.map((cliente) => (
            <option key={cliente.id} value={cliente.id}>
              {cliente.nome}
              {cliente.cpfCnpj ? ` (${cliente.cpfCnpj})` : ""}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div>
          <label className={classeLabel} htmlFor="orgao">
            Órgão
          </label>
          <select
            id="orgao"
            name="orgao"
            value={orgao}
            onChange={(e) => {
              setOrgao(e.target.value);
              const validos = TIPOS_POR_ORGAO_ADMINISTRATIVO[e.target.value] ?? [];
              if (!validos.includes(tipo)) setTipo(validos[0] ?? "");
            }}
            className={classeInput}
          >
            {ORGAOS_PROCESSO_ADMINISTRATIVO.map((codigo) => (
              <option key={codigo} value={codigo}>
                {LABEL_ORGAO_PROCESSO_ADMINISTRATIVO[codigo]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={classeLabel} htmlFor="tipo">
            Tipo
          </label>
          <select id="tipo" name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} className={classeInput}>
            {tiposDisponiveis.map((codigo) => (
              <option key={codigo} value={codigo}>
                {LABEL_TIPO_PROCESSO_ADMINISTRATIVO[codigo]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={classeLabel} htmlFor="status">
            Status
          </label>
          <select id="status" name="status" defaultValue="EM_ANALISE" className={classeInput}>
            {STATUS_PROCESSO_ADMINISTRATIVO.map((codigo) => (
              <option key={codigo} value={codigo}>
                {LABEL_STATUS_PROCESSO_ADMINISTRATIVO[codigo]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className={classeLabel} htmlFor="linhas">
          Requerimentos — um por linha
        </label>
        <textarea
          id="linhas"
          name="linhas"
          required
          rows={12}
          value={linhas}
          onChange={(e) => setLinhas(e.target.value)}
          placeholder={"10880.721234/2021-11; 12.345,67; 15/03/2021\n10880.721235/2021-56; 8.900,00; 15/03/2021\n..."}
          className={`${classeInput} font-mono text-xs`}
        />
        <p className="mt-1 text-xs text-texto-secundario">
          Em cada linha: <strong>protocolo</strong>, depois (se tiver) o <strong>valor pedido</strong> e a{" "}
          <strong>data do pedido</strong>, separados por ponto e vírgula. Também dá para copiar as colunas de uma
          planilha do Excel e colar aqui. Protocolos já cadastrados para o cliente são ignorados.
          {quantidade > 0 && (
            <strong className="ml-1 text-texto-principal">
              {quantidade} {quantidade === 1 ? "linha" : "linhas"}.
            </strong>
          )}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className={classeLabel} htmlFor="dataAbertura">
            Data do pedido (quando a linha não trouxer)
          </label>
          <input id="dataAbertura" name="dataAbertura" type="date" defaultValue={hoje} className={classeInput} />
        </div>
        <div>
          <label className={classeLabel} htmlFor="resumo">
            Resumo comum (opcional)
          </label>
          <input id="resumo" name="resumo" placeholder="Ex.: PER/DCOMP — pagamento indevido" className={classeInput} />
        </div>
      </div>

      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="criarPastas" className="mt-1" />
        <span>
          Criar uma pasta no OneDrive para cada requerimento
          <span className="block text-xs text-texto-secundario">
            Deixe desmarcado para não encher a pasta do cliente; dá para criar a pasta depois, em cada requerimento.
          </span>
        </span>
      </label>

      <button type="submit" className={classeBotaoPrimario}>
        Cadastrar {quantidade > 0 ? `${quantidade} requerimento${quantidade === 1 ? "" : "s"}` : "requerimentos"}
      </button>
    </form>
  );
}
