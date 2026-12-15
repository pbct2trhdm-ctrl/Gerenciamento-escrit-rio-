import { prisma } from "@/lib/prisma";
import {
  LABEL_ORGAO_PROCESSO_ADMINISTRATIVO,
  ORGAOS_PROCESSO_ADMINISTRATIVO,
  LABEL_TIPO_PROCESSO_ADMINISTRATIVO,
  TIPOS_POR_ORGAO_ADMINISTRATIVO,
  LABEL_STATUS_PROCESSO_ADMINISTRATIVO,
  STATUS_PROCESSO_ADMINISTRATIVO,
} from "@/lib/formatacao";
import { importarDemonstrativo } from "@/lib/actions/processos-administrativos";
import { LinkVoltar } from "@/components/link-voltar";
import { hojeIsoLocal } from "@/lib/datas";
import { classeInput, classeLabel, classeBotaoPrimario, classeTituloPagina } from "@/lib/estilos";

const ERROS: Record<string, string> = {
  vazio: "Não encontrei dados no texto colado. Confira se as colunas estão separadas por ponto e vírgula.",
  cliente: "O texto não traz o nome do cliente (linha \"cliente;NOME\").",
  processo: "Processo administrativo não encontrado.",
};

const EXEMPLO = `cliente;NOME DO CLIENTE
cpf;000.000.000-00
tipo_credito;Contribuição Previdenciária Indevida ou a Maior
justificativa;Contribuição acima do limite máximo
total_pedido;40139.63

competencia;tipo;total_descontado;contribuicao_devida;valor_pedido;risco_prescricao
2021-11;mensal;1143.82;751.99;391.83;sim
2021-13;13_salario;1125.54;751.99;373.55;sim`;

export default async function ImportarDemonstrativoPage({
  searchParams,
}: {
  searchParams: Promise<{ processoId?: string; erro?: string }>;
}) {
  const { processoId, erro } = await searchParams;
  const processo = processoId
    ? await prisma.processoAdministrativo.findUnique({
        where: { id: processoId },
        include: { cliente: { select: { nome: true } } },
      })
    : null;
  const tipos = [...new Set(Object.values(TIPOS_POR_ORGAO_ADMINISTRATIVO).flat())];

  return (
    <div>
      <LinkVoltar
        href={processo ? `/processos-administrativos/${processo.id}` : "/processos-administrativos"}
        label={processo ? "Voltar para o processo" : "Voltar para Processos Administrativos"}
      />
      <h1 className={`${classeTituloPagina} mb-2`}>Importar demonstrativo</h1>
      <p className="mb-6 max-w-2xl text-sm text-texto-secundario">
        {processo ? (
          <>
            Os dados vão para o pedido de <strong>{processo.cliente.nome}</strong>
            {processo.numeroProtocolo ? ` (${processo.numeroProtocolo})` : ""}. Um demonstrativo já importado é
            substituído pelo novo.
          </>
        ) : (
          <>
            Cole os dados do pedido (cliente, CPF, totais) e a tabela por competência. O sistema acha o cliente pelo
            CPF ou pelo nome — e o cadastra, se ainda não existir —, cria o processo administrativo e guarda o
            demonstrativo, com o alerta de prescrição de cada competência.
          </>
        )}
      </p>

      {erro && ERROS[erro] && (
        <div className="mb-4 max-w-2xl rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          {ERROS[erro]}
        </div>
      )}

      <form action={importarDemonstrativo} className="max-w-2xl space-y-4">
        {processo && <input type="hidden" name="processoId" value={processo.id} />}
        <div>
          <label className={classeLabel} htmlFor="texto">
            Dados do pedido
          </label>
          <textarea
            id="texto"
            name="texto"
            required
            rows={16}
            placeholder={EXEMPLO}
            className={`${classeInput} font-mono text-xs`}
          />
          <p className="mt-1 text-xs text-texto-secundario">
            Primeiro as linhas &quot;campo;valor&quot;; depois, a tabela com cabeçalho (a coluna{" "}
            <strong>competencia</strong> e, se houver, <strong>valor_pedido</strong> e{" "}
            <strong>risco_prescricao</strong>). Também aceita colunas coladas do Excel.
          </p>
        </div>

        {!processo && (
          <>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className={classeLabel} htmlFor="orgao">
                  Órgão
                </label>
                <select id="orgao" name="orgao" defaultValue="RECEITA_FEDERAL" className={classeInput}>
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
                <select id="tipo" name="tipo" defaultValue="RESTITUICAO" className={classeInput}>
                  {tipos.map((codigo) => (
                    <option key={codigo} value={codigo}>
                      {LABEL_TIPO_PROCESSO_ADMINISTRATIVO[codigo]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={classeLabel} htmlFor="status">
                  Situação
                </label>
                <select id="status" name="status" defaultValue="A_PROTOCOLAR" className={classeInput}>
                  {STATUS_PROCESSO_ADMINISTRATIVO.map((codigo) => (
                    <option key={codigo} value={codigo}>
                      {LABEL_STATUS_PROCESSO_ADMINISTRATIVO[codigo]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={classeLabel} htmlFor="numeroProtocolo">
                  Protocolo / PER/DCOMP (se já protocolado)
                </label>
                <input id="numeroProtocolo" name="numeroProtocolo" placeholder="Opcional" className={classeInput} />
              </div>
              <div>
                <label className={classeLabel} htmlFor="dataAbertura">
                  Data do pedido
                </label>
                <input id="dataAbertura" name="dataAbertura" type="date" defaultValue={hojeIsoLocal()} className={classeInput} />
              </div>
            </div>
          </>
        )}

        <button type="submit" className={classeBotaoPrimario}>
          Importar
        </button>
      </form>
    </div>
  );
}
