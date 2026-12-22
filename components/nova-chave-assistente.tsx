"use client";

import { useActionState, useState } from "react";
import { criarChaveDeAssistente, type ResultadoNovaChave } from "@/lib/actions/assistentes";
import { classeBotaoPrimario, classeBotaoSecundario, classeInput, classeLabel } from "@/lib/estilos";

/** Cria a chave de um assistente e mostra o endereço do conector (uma única vez). */
export function NovaChaveAssistente({ enderecoPublico }: { enderecoPublico: string | null }) {
  const [resultado, acao, enviando] = useActionState<ResultadoNovaChave, FormData>(criarChaveDeAssistente, null);
  const [copiado, setCopiado] = useState(false);
  // Resultado já dispensado com "Concluído": volta a mostrar o formulário.
  const [dispensado, setDispensado] = useState<ResultadoNovaChave>(null);

  if (resultado?.endereco && resultado !== dispensado) {
    const claude = resultado.nome?.toLowerCase().includes("claude");
    return (
      <div className="space-y-3 rounded-lg border border-tranquilo/40 bg-fundo p-4" role="status">
        <p className="font-medium text-tranquilo">
          Conector criado para {resultado.nome} ({resultado.podeAgir ? "consulta e ações" : "só consulta"}).
        </p>
        <p className="text-xs text-texto-secundario">
          Copie agora: por segurança, este endereço não aparece de novo. Quem tiver o endereço completo acessa os dados do
          escritório — não mande por e-mail nem WhatsApp.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <code className="min-w-0 flex-1 break-all rounded border border-borda-suave bg-superficie px-2 py-1.5 text-xs">
            {resultado.endereco}
          </code>
          <button
            type="button"
            className={classeBotaoSecundario}
            onClick={async () => {
              await navigator.clipboard.writeText(resultado.endereco!);
              setCopiado(true);
            }}
          >
            {copiado ? "Copiado" : "Copiar"}
          </button>
        </div>
        {resultado.endereco.includes("SEU-ENDERECO") && (
          <p className="text-xs text-atencao">
            Troque &quot;https://SEU-ENDERECO&quot; pelo endereço público do sistema (o do Cloudflare Tunnel, veja ACESSO-REMOTO.md).
          </p>
        )}
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          {claude ? (
            <>
              <li>No claude.ai (ou no app do Claude), abra Configurações → Conectores.</li>
              <li>Clique em &quot;Adicionar conector personalizado&quot;, dê o nome &quot;Escritório&quot; e cole o endereço.</li>
              <li>Ative o conector. O Claude Duet usa os conectores da sua conta Claude.</li>
            </>
          ) : (
            <>
              <li>No MUSE, abra Conectores.</li>
              <li>Adicione um conector personalizado (MCP), dê o nome &quot;Escritório&quot; e cole o endereço.</li>
              <li>A Meta não revisa conectores personalizados: só cole o endereço na sua própria conta.</li>
            </>
          )}
          <li>Teste pedindo: &quot;Quais prazos vencem esta semana no escritório?&quot;</li>
        </ol>
        <button
          type="button"
          className={classeBotaoSecundario}
          onClick={() => {
            setDispensado(resultado);
            setCopiado(false);
          }}
        >
          Concluído
        </button>
      </div>
    );
  }

  return (
    <form action={acao} className="grid gap-3 sm:grid-cols-2">
      <div>
        <label className={classeLabel} htmlFor="nome-assistente">
          Assistente
        </label>
        <select id="nome-assistente" name="nome" className={classeInput} defaultValue="Claude Duet">
          <option>Claude Duet</option>
          <option>MUSE (Meta)</option>
        </select>
      </div>
      <div>
        <label className={classeLabel} htmlFor="endereco-publico">
          Endereço público do sistema
        </label>
        <input
          id="endereco-publico"
          name="enderecoPublico"
          placeholder="https://escritorio.seudominio.com.br"
          defaultValue={enderecoPublico ?? ""}
          className={classeInput}
        />
      </div>
      <label className="flex items-start gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="podeAgir" defaultChecked className="mt-0.5" />
        <span>
          Permitir ações
          <span className="block text-xs text-texto-secundario">
            Marcar publicação como lida, dar baixa ou conferir prazo, criar prazo (entra &quot;a conferir&quot;), registrar
            andamento, agendar reunião e escrever rascunho de mensagem ao cliente (nunca envia). Desmarcado, o assistente só consulta.
          </span>
        </span>
      </label>
      {resultado?.erro && <p className="text-sm text-critico sm:col-span-2">{resultado.erro}</p>}
      <div className="sm:col-span-2">
        <button className={classeBotaoPrimario} disabled={enviando}>
          {enviando ? "Criando…" : "Criar conector"}
        </button>
      </div>
    </form>
  );
}
