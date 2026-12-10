import { prisma } from "@/lib/prisma";
import { CHAVE_PUBLICA_PADRAO } from "@/lib/datajud";
import { consultarTodosDatajud, salvarConfiguracaoDatajud } from "@/lib/actions/datajud";
import { BotaoEnvio } from "@/components/botao-envio";
import { classeBotaoPrimario, classeBotaoSecundario, classeCard, classeTituloSecao } from "@/lib/estilos";

/** Configurações → DataJud: liga/desliga a consulta automática e guarda a chave pública. */
export async function SecaoDatajud({
  retorno,
}: {
  retorno: { datajud?: string; consultados?: string; importados?: string; falhas?: string };
}) {
  const config = await prisma.configuracaoDatajud.findUnique({ where: { id: 1 } });
  const [comErro, total] = await Promise.all([
    prisma.processo.count({ where: { datajudErro: { not: null }, status: { in: ["ATIVO", "SUSPENSO"] } } }),
    prisma.processo.count({ where: { status: { in: ["ATIVO", "SUSPENSO"] }, numeroProcesso: { not: null } } }),
  ]);

  return (
    <>
      <h2 id="datajud" className={`${classeTituloSecao} mb-3 scroll-mt-6`}>
        Andamentos pelo DataJud (CNJ)
      </h2>
      <p className="mb-4 text-sm text-texto-secundario">
        Junto com a busca de publicações, o sistema consulta cada processo ativo na API pública do DataJud (até uma vez
        por dia) e registra as movimentações novas como andamentos, com o selo &quot;DataJud&quot;. Na primeira consulta
        entram só as movimentações dos últimos 30 dias. O DataJud pode atrasar alguns dias em relação ao tribunal, e
        processos em segredo de justiça não aparecem.
      </p>
      {retorno.datajud === "ok" && (
        <div className="mb-4 rounded-2xl border border-tranquilo/30 bg-tranquilo-fundo px-4 py-3 text-sm text-tranquilo">
          Consulta feita: {retorno.consultados} processo(s), {retorno.importados} movimentação(ões) nova(s)
          {Number(retorno.falhas ?? 0) > 0 && `, ${retorno.falhas} com falha (veja a mensagem em cada processo)`}.
        </div>
      )}
      {config?.ultimoErro && (
        <div className="mb-4 rounded-2xl border border-critico/30 bg-critico-fundo px-4 py-3 text-sm text-critico">
          Última rodada com erro: {config.ultimoErro}
        </div>
      )}
      <div className={`${classeCard} mb-10 space-y-4`}>
        <form action={salvarConfiguracaoDatajud} className="space-y-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="ativo" defaultChecked={config?.ativo ?? true} />
            Consultar os processos automaticamente
          </label>
          <div>
            <label htmlFor="chave-datajud" className="block text-sm font-medium">
              Chave pública do DataJud
            </label>
            <input
              id="chave-datajud"
              name="chave"
              defaultValue={config?.chave ?? CHAVE_PUBLICA_PADRAO}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-superficie px-3 py-2 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-accent"
            />
            <p className="mt-1 text-xs text-texto-secundario">
              Já vem preenchida com a chave que o CNJ divulga. Se aparecer &quot;O DataJud recusou a chave&quot;, copie a
              chave atual em datajud-wiki.cnj.jus.br/api-publica/acesso e cole aqui.
            </p>
          </div>
          <BotaoEnvio className={classeBotaoPrimario} textoAguardando="Salvando…">
            Salvar
          </BotaoEnvio>
        </form>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-sm">
          <span className="text-texto-secundario">
            {total} processo(s) ativo(s) com número
            {comErro > 0 && ` · ${comErro} com aviso na última consulta`}
            {config?.ultimaExecucao &&
              ` · última rodada em ${config.ultimaExecucao.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`}
          </span>
          <form action={consultarTodosDatajud}>
            <BotaoEnvio className={classeBotaoSecundario} textoAguardando="Consultando (pode levar 1 minuto)…">
              Consultar agora
            </BotaoEnvio>
          </form>
        </div>
      </div>
    </>
  );
}
