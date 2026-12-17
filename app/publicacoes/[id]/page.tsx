import Link from "next/link";
import { nomeDoPrazo } from "@/lib/exibicao-prazo";
import { BotaoParteContraria } from "@/components/botao-parte-contraria";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { ordenarProcessosPorCliente } from "@/lib/ordenacao";
import {
  LABEL_STATUS_VINCULO_PUBLICACAO,
  LABEL_TIPO_PRAZO,
  LABEL_CONTAGEM,
  LABEL_MODALIDADE_AUDIENCIA,
  formatarData,
  formatarDataHorario,
} from "@/lib/formatacao";
import { marcarPublicacaoComoLida } from "@/lib/publicacoes";
import {
  vincularPublicacaoManualmente,
  definirPrazoDaPublicacao,
  marcarPublicacaoSemPrazo,
  marcarPublicacaoParteContraria,
  identificarPrazoNovamente,
} from "@/lib/actions/publicacoes";
import { dataPublicacaoEfetiva } from "@/lib/prazo-publicacao";
import { SeloAConferir, BotaoConfirmarPrazo } from "@/components/prazo-a-conferir";
import { BotaoEnvio } from "@/components/botao-envio";
import { tierStatus } from "@/lib/urgencia";
import { Badge } from "@/components/badge";
import { VincularPublicacaoForm } from "@/components/vincular-publicacao-form";
import { LinkVoltar } from "@/components/link-voltar";
import {
  classeCard,
  classeTituloPagina,
  classeTituloSecao,
  classeInput,
  classeLabel,
  classeBotaoPrimario,
  classeBotaoSecundario,
  classeBadgeNeutro,
} from "@/lib/estilos";

export default async function PublicacaoDetalhePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const publicacao = await prisma.publicacao.findUnique({
    where: { id },
    include: {
      processo: { include: { cliente: true } },
      prazos: { orderBy: { dataFinal: "asc" } },
    },
  });

  if (!publicacao) {
    notFound();
  }

  await marcarPublicacaoComoLida(id);

  const processos = publicacao.processoId
    ? []
    : await prisma.processo.findMany({
        orderBy: { criadoEm: "desc" },
        select: { id: true, numeroProcesso: true, cliente: { select: { nome: true } } },
      }).then(ordenarProcessosPorCliente);

  return (
    <div className="max-w-3xl">
      <LinkVoltar href="/publicacoes" label="Voltar para Publicações" />
      <div className="flex items-center justify-between mb-1">
        <h1 className={classeTituloPagina}>{publicacao.tribunalOrgao}</h1>
        <Badge tier={tierStatus(publicacao.statusVinculo)}>
          {LABEL_STATUS_VINCULO_PUBLICACAO[publicacao.statusVinculo]}
        </Badge>
      </div>
      <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="text-texto-secundario tabular-nums">{formatarData(publicacao.dataPublicacao)}</p>
        <a
          href={`/api/publicacoes/${publicacao.id}/certidao`}
          target="_blank"
          rel="noopener"
          className="text-sm font-medium text-accent underline"
          title="Comprovante oficial do DJEN de que a comunicação foi disponibilizada (PDF). Fica guardado no sistema e na pasta do processo."
        >
          {publicacao.certidaoCaminho ? "Abrir a certidão do DJEN (PDF)" : "Baixar a certidão oficial do DJEN (PDF)"}
        </a>
        {publicacao.certidaoBaixadaEm && (
          <span className="text-xs text-texto-secundario">guardada em {formatarData(publicacao.certidaoBaixadaEm)}</span>
        )}
      </div>

      <div className={`text-sm space-y-4 mb-6 ${classeCard}`}>
        <div>
          <p className="text-texto-secundario">Número de processo identificado</p>
          <p className="tabular-nums">{publicacao.numeroProcessoIdentificado ?? "—"}</p>
        </div>
        <div>
          <p className="text-texto-secundario">Texto da publicação</p>
          <p className="whitespace-pre-wrap">{publicacao.textoPublicacao}</p>
        </div>
      </div>

      {publicacao.processo && (
        <div className="mb-6">
          <h2 className={`${classeTituloSecao} mb-3`}>Prazo e audiência</h2>
          {publicacao.prazos.length > 0 ? (
            <ul className="space-y-2">
              {publicacao.prazos.map((prazo) => (
                <li key={prazo.id} className={`text-sm ${classeCard}`}>
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link href={`/prazos/${prazo.id}`} className="font-medium text-accent underline">
                        {prazo.tipo === "AUDIENCIA"
                          ? `Audiência · ${formatarDataHorario(prazo.dataFinal)}`
                          : `${nomeDoPrazo(prazo)} · vence em ${formatarData(prazo.dataFinal)}`}
                      </Link>
                      {prazo.aConferir && <SeloAConferir />}
                      {prazo.status === "PARTE_CONTRARIA" && (
                        <span className={classeBadgeNeutro}>Da parte contrária</span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {prazo.aConferir && <BotaoConfirmarPrazo prazoId={prazo.id} />}
                      {prazo.tipo !== "AUDIENCIA" && <BotaoParteContraria prazoId={prazo.id} status={prazo.status} />}
                    </div>
                  </div>
                  <p className="mt-1 text-xs text-texto-secundario">
                    {prazo.tipo === "AUDIENCIA"
                      ? `${prazo.modalidadeAudiencia ? `${LABEL_MODALIDADE_AUDIENCIA[prazo.modalidadeAudiencia]}. ` : ""}${prazo.observacoes ?? ""} Para corrigir, abra a audiência e clique em Editar.`
                      : `${prazo.dias} dias (${prazo.contagem ? LABEL_CONTAGEM[prazo.contagem] : "—"}) contados a partir da publicação em ${prazo.dataBase ? formatarData(prazo.dataBase) : "—"}. Para corrigir, abra o prazo e clique em Editar.`}
                  </p>
                </li>
              ))}
            </ul>
          ) : null}
          {publicacao.prazos.some((p) => p.tipo === "RECURSO" && p.status === "PENDENTE" && p.observacoes?.includes("Gerado automaticamente: a publicação parece ser")) &&
            !publicacao.prazos.some((p) => p.observacoes?.startsWith("Embargos de declaração")) && (
              <form action={identificarPrazoNovamente.bind(null, publicacao.id)} className="mt-3">
                <BotaoEnvio className={classeBotaoSecundario} textoAguardando="Criando…">
                  Acrescentar o prazo dos embargos de declaração
                </BotaoEnvio>
              </form>
            )}
          {publicacao.prazos.length > 0 ? null : publicacao.prazoADefinir || publicacao.observacaoPrazo ? (
            <div className="rounded-lg border border-atencao/40 bg-atencao-fundo p-4 text-sm">
              <p className="font-semibold text-atencao">
                {publicacao.observacaoPrazo ?? "Prazo não identificado no texto."}
              </p>
              <p className="mt-1 text-atencao">
                {publicacao.observacaoPrazo
                  ? "Se o prazo também for do seu cliente, cadastre-o abaixo."
                  : "Informe o prazo para cadastrá-lo, ou marque que esta publicação não abre prazo."}
                Publicação considerada feita em{" "}
                {formatarData(dataPublicacaoEfetiva(publicacao.dataPublicacao))} (1º dia útil
                após a disponibilização); a contagem começa no dia útil seguinte.
              </p>
              <form
                action={definirPrazoDaPublicacao.bind(null, publicacao.id)}
                className="mt-4 grid grid-cols-3 gap-3 items-end"
              >
                <div>
                  <label className={classeLabel} htmlFor="dias">Dias</label>
                  <input id="dias" name="dias" type="number" min={1} max={365} required className={classeInput} />
                </div>
                <div>
                  <label className={classeLabel} htmlFor="contagem">Contagem</label>
                  <select id="contagem" name="contagem" defaultValue="DIAS_UTEIS" className={classeInput}>
                    <option value="DIAS_UTEIS">Dias úteis</option>
                    <option value="DIAS_CORRIDOS">Dias corridos</option>
                  </select>
                </div>
                <div>
                  <label className={classeLabel} htmlFor="tipo">Tipo</label>
                  <select id="tipo" name="tipo" defaultValue="MANIFESTACAO" className={classeInput}>
                    <option value="MANIFESTACAO">{LABEL_TIPO_PRAZO.MANIFESTACAO}</option>
                    <option value="PETICAO">{LABEL_TIPO_PRAZO.PETICAO}</option>
                    <option value="RECURSO">{LABEL_TIPO_PRAZO.RECURSO}</option>
                    <option value="OUTRO">{LABEL_TIPO_PRAZO.OUTRO}</option>
                  </select>
                </div>
                <div className="col-span-3">
                  <label className={classeLabel} htmlFor="observacoes">Observações (opcional)</label>
                  <input id="observacoes" name="observacoes" placeholder="Ex.: contrarrazões à apelação" className={classeInput} />
                </div>
                <label className="col-span-3 flex items-start gap-2 text-sm text-texto-principal">
                  <input type="checkbox" name="daParteContraria" className="mt-0.5" />
                  <span>
                    É prazo da parte contrária
                    <span className="block text-xs text-texto-secundario">
                      Cadastra só para acompanhar: não entra nas urgências, no sino nem nos avisos.
                    </span>
                  </span>
                </label>
                <div className="col-span-3">
                  <BotaoEnvio className={classeBotaoPrimario} textoAguardando="Cadastrando…">
                    Cadastrar prazo
                  </BotaoEnvio>
                </div>
              </form>
              <div className="mt-3 flex flex-wrap gap-2">
                <form action={marcarPublicacaoParteContraria.bind(null, publicacao.id)}>
                  <BotaoEnvio className={classeBotaoSecundario} textoAguardando="Salvando…">
                    O prazo é da parte contrária
                  </BotaoEnvio>
                </form>
                <form action={identificarPrazoNovamente.bind(null, publicacao.id)}>
                  <BotaoEnvio className={classeBotaoSecundario} textoAguardando="Lendo…">
                    Tentar identificar de novo
                  </BotaoEnvio>
                </form>
                <form action={marcarPublicacaoSemPrazo.bind(null, publicacao.id)}>
                  <BotaoEnvio className={classeBotaoSecundario} textoAguardando="Salvando…">
                    Esta publicação não abre prazo
                  </BotaoEnvio>
                </form>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3 text-sm text-texto-secundario">
              <span>Nenhum prazo vinculado a esta publicação.</span>
              <form action={identificarPrazoNovamente.bind(null, publicacao.id)}>
                <BotaoEnvio className={classeBotaoSecundario} textoAguardando="Lendo…">
                  Tentar identificar o prazo
                </BotaoEnvio>
              </form>
            </div>
          )}
        </div>
      )}

      {publicacao.processo ? (
        <p className="text-sm">
          Vinculada ao processo:{" "}
          <Link href={`/processos/${publicacao.processo.id}`} className="text-accent underline">
            {publicacao.processo.cliente.nome} ·{" "}
            {publicacao.processo.numeroProcesso ?? "sem número"}
          </Link>
        </p>
      ) : (
        <div>
          <p className="text-sm text-texto-secundario mb-2">
            Nenhum processo cadastrado corresponde ao número identificado nesta publicação.
          </p>
          <VincularPublicacaoForm
            processos={processos}
            action={vincularPublicacaoManualmente.bind(null, publicacao.id)}
          />
        </div>
      )}
    </div>
  );
}
