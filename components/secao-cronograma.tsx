import { cronogramaDoProcesso, MODELOS_CRONOGRAMA } from "@/lib/cronograma";
import { ajustarEtapa, concluirEtapa, criarCronograma, desfazerConclusao, excluirCronograma } from "@/lib/actions/cronograma";
import { hojeComoData, hojeIsoLocal } from "@/lib/datas";
import { formatarData } from "@/lib/formatacao";
import { BotaoEnvio } from "@/components/botao-envio";
import { classeBotaoPrimario, classeBotaoSecundario, classeInputAuto, classeTituloSecao } from "@/lib/estilos";

const isoDe = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");

const ESTILO_SITUACAO = {
  concluida: { ponto: "bg-tranquilo border-tranquilo", rotulo: "Concluída", texto: "text-tranquilo" },
  atrasada: { ponto: "bg-critico border-critico", rotulo: "Atrasada", texto: "text-critico" },
  atual: { ponto: "bg-coral border-coral ring-4 ring-coral/25", rotulo: "Próxima", texto: "text-coral" },
  futura: { ponto: "bg-superficie border-slate-300", rotulo: "Prevista", texto: "text-texto-secundario" },
} as const;

function modeloSugerido(area: string, jurisdicao: string | null): string {
  if (jurisdicao === "JUIZADO_ESPECIAL") return "juizado";
  if (area === "TRABALHISTA") return "trabalhista";
  if (area === "FAMILIA_SUCESSOES") return "familia";
  return "civel";
}

/** Aba Cronograma do processo: etapas previstas, concluídas e a data prometida ao cliente. */
export async function SecaoCronograma({
  processoId,
  area,
  jurisdicao,
  inicioSugerido,
}: {
  processoId: string;
  area: string;
  jurisdicao: string | null;
  inicioSugerido: Date;
}) {
  const hoje = hojeComoData();
  const etapas = await cronogramaDoProcesso(processoId, hoje);

  if (etapas.length === 0) {
    return (
      <section>
        <h2 className={`${classeTituloSecao} mb-1`}>Cronograma</h2>
        <p className="mb-4 text-sm text-texto-secundario">
          Monte a linha do tempo prevista do processo a partir de um modelo. As durações são médias de referência: ajuste as
          datas de cada etapa quando precisar e marque as concluídas. Ajuda a responder ao cliente &quot;quando sai?&quot;.
        </p>
        <form
          action={criarCronograma.bind(null, processoId)}
          className="flex flex-wrap items-end gap-3 rounded-2xl border border-dashed border-slate-300 bg-superficie/60 p-4"
        >
          <div>
            <label htmlFor="modelo-cronograma" className="block text-xs text-texto-secundario">
              Modelo
            </label>
            <select id="modelo-cronograma" name="modelo" defaultValue={modeloSugerido(area, jurisdicao)} className={classeInputAuto}>
              {MODELOS_CRONOGRAMA.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="inicio-cronograma" className="block text-xs text-texto-secundario">
              Início (1ª etapa)
            </label>
            <input id="inicio-cronograma" name="inicio" type="date" defaultValue={isoDe(inicioSugerido) || hojeIsoLocal()} className={classeInputAuto} />
          </div>
          <BotaoEnvio className={classeBotaoPrimario} textoAguardando="Montando…">
            Montar cronograma
          </BotaoEnvio>
        </form>
      </section>
    );
  }

  const concluidas = etapas.filter((e) => e.situacao === "concluida").length;
  const ultima = etapas.at(-1)!;
  const promessa = [...etapas].reverse().find((e) => e.dataPrometida);

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className={classeTituloSecao}>Cronograma</h2>
          <p className="text-sm text-texto-secundario">
            {concluidas} de {etapas.length} etapas concluídas · previsão de término {formatarData(ultima.prevista)}
            {promessa && ` · prometido ao cliente: ${promessa.nome.toLowerCase()} até ${formatarData(promessa.dataPrometida!)}`}
          </p>
        </div>
        <form action={excluirCronograma.bind(null, processoId)}>
          <BotaoEnvio
            className={`${classeBotaoSecundario} !py-1 text-xs`}
            textoAguardando="Apagando…"
            confirmacao="Apagar o cronograma deste processo para montar outro?"
          >
            Refazer cronograma
          </BotaoEnvio>
        </form>
      </div>

      <div className="mb-5 h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
        <div className="h-full rounded-full bg-tranquilo transition-[width]" style={{ width: `${(concluidas / etapas.length) * 100}%` }} />
      </div>

      <ol className="relative space-y-3 before:absolute before:bottom-3 before:left-[11px] before:top-3 before:w-0.5 before:bg-slate-200">
        {etapas.map((e) => {
          const estilo = ESTILO_SITUACAO[e.situacao];
          return (
            <li key={e.id} className="relative pl-9">
              <span className={`absolute left-1 top-4 h-4 w-4 rounded-full border-2 ${estilo.ponto}`} aria-hidden="true" />
              <div className={`rounded-2xl border bg-superficie px-4 py-3 ${e.situacao === "atual" ? "border-coral/50 shadow-sm" : "border-borda-suave"}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {e.nome}
                      {e.paralela && <span className="ml-2 text-xs font-normal text-texto-secundario">(em paralelo)</span>}
                    </p>
                    <p className="text-sm text-texto-secundario">
                      <span className={`font-medium ${estilo.texto}`}>{estilo.rotulo}</span>
                      {" · "}
                      {e.dataRealizada ? `realizada em ${formatarData(e.dataRealizada)}` : `prevista para ${formatarData(e.prevista)}`}
                      {e.previstaFixada && !e.dataRealizada && e.ordem > 0 && " (ajustada)"}
                      {e.dataPrometida && (
                        <span className="ml-2 inline-block rounded-full bg-pastel-pessego px-2 py-0.5 text-xs text-texto-principal">
                          prometida ao cliente: {formatarData(e.dataPrometida)}
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {e.dataRealizada ? (
                      <form action={desfazerConclusao.bind(null, e.id)}>
                        <button type="submit" className="text-xs text-texto-secundario hover:underline">
                          Desfazer
                        </button>
                      </form>
                    ) : (
                      <form action={concluirEtapa.bind(null, e.id)} className="flex items-center gap-1.5">
                        <label htmlFor={`data-${e.id}`} className="sr-only">
                          Data da conclusão
                        </label>
                        <input id={`data-${e.id}`} name="data" type="date" defaultValue={isoDe(hoje)} className={`${classeInputAuto} !py-1 text-xs`} />
                        <BotaoEnvio className="inline-flex items-center rounded-full border border-tranquilo/30 bg-tranquilo-fundo px-3 py-1 text-xs font-medium text-tranquilo" textoAguardando="…">
                          ✓ Concluir
                        </BotaoEnvio>
                      </form>
                    )}
                  </div>
                </div>
                {!e.dataRealizada && (
                  <details className="mt-2 text-sm">
                    <summary className="cursor-pointer text-xs text-accent">Ajustar datas</summary>
                    <form action={ajustarEtapa.bind(null, e.id)} className="mt-2 flex flex-wrap items-end gap-2">
                      <div>
                        <label htmlFor={`prevista-${e.id}`} className="block text-xs text-texto-secundario">
                          {e.ordem === 0 ? "Início do cronograma" : "Prevista (vazio = calcular)"}
                        </label>
                        <input id={`prevista-${e.id}`} name="prevista" type="date" defaultValue={isoDe(e.previstaFixada)} className={`${classeInputAuto} !py-1 text-xs`} />
                      </div>
                      <div>
                        <label htmlFor={`prometida-${e.id}`} className="block text-xs text-texto-secundario">
                          Prometida ao cliente
                        </label>
                        <input id={`prometida-${e.id}`} name="prometida" type="date" defaultValue={isoDe(e.dataPrometida)} className={`${classeInputAuto} !py-1 text-xs`} />
                      </div>
                      <BotaoEnvio className={`${classeBotaoSecundario} !py-1 text-xs`} textoAguardando="Salvando…">
                        Salvar
                      </BotaoEnvio>
                    </form>
                    <p className="mt-1 text-xs text-texto-secundario">Mudar a previsão empurra as etapas seguintes.</p>
                  </details>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
