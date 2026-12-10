import { prisma } from "@/lib/prisma";
import { sugestoesFeriadosPara } from "@/lib/feriados";
import { isoDia } from "@/lib/prazos";
import { formatarData } from "@/lib/formatacao";
import { hojeComoData } from "@/lib/datas";
import { adicionarFeriado, adicionarSugestoesFeriados, removerFeriado } from "@/lib/actions/feriados";
import { BotaoEnvio } from "@/components/botao-envio";
import { classeBotaoPrimario, classeBotaoSecundario, classeCard, classeInputAuto, classeTituloSecao } from "@/lib/estilos";

const DIA_SEMANA = new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: "UTC" });

/**
 * Configurações → Feriados locais: dias sem expediente do tribunal, do estado
 * ou da comarca, que não contam nos prazos (além dos nacionais e do recesso).
 */
export async function SecaoFeriados() {
  const hoje = hojeComoData();
  const feriados = await prisma.feriadoLocal.findMany({ orderBy: { data: "asc" } });
  const cadastrados = new Set(feriados.map((f) => isoDia(f.data)));
  const ano = hoje.getUTCFullYear();
  const sugestoes = [...sugestoesFeriadosPara(ano), ...sugestoesFeriadosPara(ano + 1)].filter(
    (s) => !cadastrados.has(s.data) && s.data >= isoDia(hoje)
  );
  const futuros = feriados.filter((f) => f.data >= new Date(Date.UTC(ano, 0, 1)));

  return (
    <>
      <h2 id="feriados" className={`${classeTituloSecao} mb-3 scroll-mt-6`}>
        Feriados locais e suspensões
      </h2>
      <p className="mb-4 text-sm text-texto-secundario">
        A contagem dos prazos já exclui fins de semana, feriados nacionais e a suspensão de 20/12 a 20/01 (CPC,
        art. 220). Cadastre aqui os feriados do Pará, de Belém e as suspensões de expediente publicadas pelos
        tribunais (portarias do TJPA, TRT8, TRF1): eles passam a contar em todos os prazos calculados depois.
      </p>
      <div className={`${classeCard} mb-10 space-y-5`}>
        {sugestoes.length > 0 && (
          <form action={adicionarSugestoesFeriados} className="space-y-2">
            <p className="text-sm font-medium">Sugestões (confira antes de adicionar)</p>
            <ul className="space-y-1.5">
              {sugestoes.map((s) => (
                <li key={s.data}>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="sugestao" value={`${s.data}|${s.descricao}|${s.abrangencia}`} />
                    <span className="tabular-nums">{formatarData(new Date(`${s.data}T00:00:00Z`))}</span>
                    <span>{s.descricao}</span>
                    <span className="text-xs text-texto-secundario">({s.abrangencia})</span>
                  </label>
                </li>
              ))}
            </ul>
            <BotaoEnvio className={classeBotaoSecundario} textoAguardando="Adicionando…">
              Adicionar marcados
            </BotaoEnvio>
          </form>
        )}

        <form action={adicionarFeriado} className="flex flex-wrap items-end gap-2 border-t border-slate-100 pt-4">
          <div>
            <label htmlFor="feriado-data" className="block text-xs text-texto-secundario">
              Data
            </label>
            <input id="feriado-data" name="data" type="date" required className={classeInputAuto} />
          </div>
          <div className="min-w-0 flex-1 basis-48">
            <label htmlFor="feriado-descricao" className="block text-xs text-texto-secundario">
              Descrição
            </label>
            <input
              id="feriado-descricao"
              name="descricao"
              required
              placeholder="Ex.: Recírio — suspensão de expediente (Portaria TJPA)"
              className={`${classeInputAuto} w-full`}
            />
          </div>
          <div>
            <label htmlFor="feriado-abrangencia" className="block text-xs text-texto-secundario">
              Abrangência
            </label>
            <input id="feriado-abrangencia" name="abrangencia" placeholder="TJPA" className={`${classeInputAuto} w-32`} />
          </div>
          <BotaoEnvio className={classeBotaoPrimario} textoAguardando="Salvando…">
            Adicionar
          </BotaoEnvio>
        </form>

        {futuros.length === 0 ? (
          <p className="text-sm text-texto-secundario">Nenhum feriado local cadastrado.</p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-borda-suave">
            {futuros.map((f) => (
              <li key={f.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span className="w-28 shrink-0 tabular-nums">
                  {formatarData(f.data)} <span className="text-xs text-texto-secundario">{DIA_SEMANA.format(f.data)}</span>
                </span>
                <span className="min-w-0 flex-1 truncate">{f.descricao}</span>
                {f.abrangencia && <span className="text-xs text-texto-secundario">{f.abrangencia}</span>}
                <form action={removerFeriado.bind(null, f.id)}>
                  <button type="submit" className="text-xs text-texto-secundario hover:text-critico hover:underline">
                    Remover
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
