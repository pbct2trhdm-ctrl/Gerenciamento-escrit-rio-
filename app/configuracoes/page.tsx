import { prisma } from "@/lib/prisma";
import { SecaoDatajud } from "@/components/secao-datajud";
import { SecaoFeriados } from "@/components/secao-feriados";
import {
  LABEL_STATUS_NOTIFICACAO,
  LABEL_TIPO_PRAZO,
  formatarData,
} from "@/lib/formatacao";
import { NotificacaoConfigForm } from "@/components/notificacao-config-form";
import { ConfiguracaoPublicacoesForm } from "@/components/configuracao-publicacoes-form";
import { salvarConfiguracaoNotificacoes } from "@/lib/actions/notificacoes";
import { salvarConfiguracaoPublicacoes } from "@/lib/actions/publicacoes";
import { Badge } from "@/components/badge";
import { iaConfigurada } from "@/lib/ia-atualizacao";
import { emailConfigurado } from "@/lib/email";
import { EmptyState } from "@/components/empty-state";
import { versaoEmUso } from "@/lib/versao";
import { classeCard, classeTituloPagina, classeTituloSecao, classeBotaoPrimario, classeBotaoSecundario } from "@/lib/estilos";
import { BotaoEnvio } from "@/components/botao-envio";
import { salvarConfiguracaoPastas } from "@/lib/actions/documentos";
import { sugerirRaiz, pastasDoOneDrive } from "@/lib/pastas";
import { SeletorPastaOneDrive } from "@/components/seletor-pasta-onedrive";
import Link from "next/link";
import { SecaoAcesso } from "@/components/secao-acesso";
import { SecaoMni } from "@/components/secao-mni";
import { SecaoAssistentes } from "@/components/secao-assistentes";

export default async function ConfiguracoesPage({
  searchParams,
}: {
  searchParams: Promise<{ pastas?: string; motivo?: string; clientes?: string; processos?: string; copiados?: string; falhas?: string; datajud?: string; consultados?: string; importados?: string; acesso?: string; mni?: string; assistentes?: string }>;
}) {
  const retornoPastas = await searchParams;
  const pastasOneDrive = pastasDoOneDrive();
  const [configuracao, notificacoes, configuracaoPublicacoes, configuracaoPastas] = await Promise.all([
    prisma.configuracaoNotificacao.findUnique({ where: { id: 1 } }),
    prisma.notificacao.findMany({
      orderBy: { dataEnvio: "desc" },
      take: 20,
      include: { prazo: { include: { processo: { include: { cliente: true } } } } },
    }),
    prisma.configuracaoPublicacoes.findUnique({ where: { id: 1 } }),
    prisma.configuracaoPastas.findUnique({ where: { id: 1 } }),
  ]);

  return (
    <div className="max-w-3xl">
      <h1 className={`${classeTituloPagina} mb-2`}>Configurações</h1>
      <VersaoSistema />

      <h2 className={`${classeTituloSecao} mb-3`}>Notificações de prazo por WhatsApp</h2>
      <p className="text-sm text-texto-secundario mb-4">
        Uma vez por dia, no horário abaixo, o sistema verifica os prazos pendentes e
        envia um aviso de WhatsApp para os que estiverem a X dias do vencimento
        (a antecedência configurada aqui, ou a sobrescrita em cada prazo).
      </p>
      <div className={`${classeCard} mb-10`}>
        <NotificacaoConfigForm
          configuracao={configuracao}
          action={salvarConfiguracaoNotificacoes}
        />
      </div>

      <h2 className={`${classeTituloSecao} mb-3`}>Publicações (DJEN)</h2>
      <p className="text-sm text-texto-secundario mb-4">
        Uma vez por dia, no horário abaixo, o sistema busca novas publicações no Diário
        de Justiça Eletrônico Nacional para a OAB/seccional informadas, tenta vincular
        automaticamente a um processo cadastrado e avisa por WhatsApp (configuração
        acima) quando houver publicações novas.
      </p>
      <div className={`${classeCard} mb-10`}>
        <ConfiguracaoPublicacoesForm
          configuracao={configuracaoPublicacoes}
          action={salvarConfiguracaoPublicacoes}
        />
      </div>

      <SecaoFeriados />

      <h2 id="pastas" className={`${classeTituloSecao} mb-3 scroll-mt-6`}>Pasta do Escritório (OneDrive)</h2>
      <p className="text-sm text-texto-secundario mb-4">
        Escolha a pasta do OneDrive onde ficam as pastas dos seus clientes. Se ela já tiver pastas de
        clientes, o sistema as usa como estão (sem renomear nem mover) e você confirma em
        &quot;Vincular pastas&quot; qual pasta é de qual cliente. Os documentos passam a aparecer na
        ficha de cada cliente e processo.
      </p>
      {retornoPastas.pastas === "erro" && (
        <div className="mb-4 rounded-lg border border-critico/30 bg-critico-fundo px-4 py-3 text-sm text-critico">
          {retornoPastas.motivo}
        </div>
      )}
      <div className={`${classeCard} mb-10 space-y-4`}>
        <form action={salvarConfiguracaoPastas} className="space-y-3">
          {pastasOneDrive.length > 0 && (
            <SeletorPastaOneDrive pastas={pastasOneDrive} atual={configuracaoPastas?.caminho ?? null} />
          )}
          <div>
            <label htmlFor="caminho-pastas" className="block text-sm font-medium">
              Caminho da pasta
            </label>
            <input
              id="caminho-pastas"
              name="caminho"
              required
              defaultValue={configuracaoPastas?.caminho ?? sugerirRaiz()}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-superficie px-3 py-2 font-mono text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-accent"
            />
            <p className="mt-1 text-xs text-texto-secundario">
              Para colar o caminho: no Finder, clique na pasta, aperte <kbd>⌥ Option</kbd> + <kbd>⌘ Command</kbd> +{" "}
              <kbd>C</kbd> e cole aqui.
            </p>
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="criarFaltantes" defaultChecked={false} className="mt-0.5" />
            <span>
              Criar agora pastas para os clientes que não tiverem uma
              <span className="block text-xs text-texto-secundario">
                Deixe desmarcado para primeiro ligar as pastas que já existem.
              </span>
            </span>
          </label>
          <BotaoEnvio className={classeBotaoPrimario} textoAguardando="Lendo as pastas…">
            Salvar e ver as pastas
          </BotaoEnvio>
        </form>
        {configuracaoPastas?.caminho && (
          <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
            <Link href="/configuracoes/pastas" className={classeBotaoSecundario}>
              Vincular pastas aos clientes
            </Link>
          </div>
        )}
      </div>

      <SecaoDatajud retorno={retornoPastas} />

      <SecaoMni retorno={retornoPastas.mni} />

      <SecaoAcesso retorno={retornoPastas.acesso} />

      <SecaoAssistentes retorno={retornoPastas.assistentes} />

      <h2 className={`${classeTituloSecao} mb-3`}>Atualizações ao cliente</h2>
      <p className="text-sm text-texto-secundario mb-4">
        Na tela de um processo, em &quot;Atualizar cliente&quot;, você anexa o PDF e a IA
        redige a mensagem para o cliente. O WhatsApp usa o provedor configurado acima. A
        IA e o e-mail são configurados no arquivo <code>.env</code> do app (instruções em{" "}
        <code>.env.example</code>). Depois de editar, reinicie o app.
      </p>
      <div className={`${classeCard} mb-10 text-sm space-y-3`}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-medium">IA para redigir as mensagens</p>
            <p className="text-xs text-texto-secundario">ANTHROPIC_API_KEY</p>
          </div>
          <Badge tier={iaConfigurada() ? "tranquilo" : "atencao"}>
            {iaConfigurada() ? "Configurada" : "Não configurada"}
          </Badge>
        </div>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-medium">E-mail (Gmail)</p>
            <p className="text-xs text-texto-secundario">
              GMAIL_USUARIO e GMAIL_SENHA_APP (senha de app do Google)
            </p>
          </div>
          <Badge tier={emailConfigurado() ? "tranquilo" : "atencao"}>
            {emailConfigurado() ? "Configurado" : "Não configurado"}
          </Badge>
        </div>
      </div>

      <h2 className={`${classeTituloSecao} mb-3`}>Últimos envios</h2>
      {notificacoes.length === 0 ? (
        <EmptyState mensagem="Nenhuma notificação enviada ainda." />
      ) : (
        <ul className="space-y-2">
          {notificacoes.map((notificacao) => (
            <li key={notificacao.id} className={`text-sm ${classeCard}`}>
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <p className="font-medium">
                    {notificacao.prazo.processo.cliente.nome} ·{" "}
                    {LABEL_TIPO_PRAZO[notificacao.prazo.tipo] ?? notificacao.prazo.tipo}
                  </p>
                  <p className="text-xs text-texto-secundario tabular-nums">
                    {formatarData(notificacao.dataEnvio)} ·{" "}
                    {notificacao.prazo.processo.numeroProcesso ?? "sem número"}
                  </p>
                </div>
                <Badge tier={notificacao.status === "ENVIADO" ? "tranquilo" : "critico"}>
                  {LABEL_STATUS_NOTIFICACAO[notificacao.status]}
                </Badge>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function VersaoSistema() {
  const versao = versaoEmUso();
  return (
    <p className="mb-6 text-xs text-texto-secundario">
      {versao
        ? `Versão em uso: ${versao.data} · ${versao.descricao} (${versao.codigo})`
        : "Versão em uso: não identificada."}
    </p>
  );
}
