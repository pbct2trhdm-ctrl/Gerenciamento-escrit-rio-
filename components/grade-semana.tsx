import Link from "next/link";
import type { ItemAgenda } from "@/lib/agenda";
import { isoDeDia, somarDias } from "@/lib/agenda";
import { horarioItem } from "@/components/item-agenda";
import { tituloPrazo } from "@/lib/exibicao-prazo";

const ALTURA_HORA = 56; // px por hora
const DIA_SEMANA = new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: "UTC" });

const COR_TIPO: Record<ItemAgenda["tipo"], string> = {
  REUNIAO: "border-reuniao bg-reuniao-fundo text-reuniao",
  DILIGENCIA: "border-diligencia bg-diligencia-fundo text-diligencia",
  AUDIENCIA: "border-audiencia bg-audiencia-fundo text-audiencia",
};

type PrazoDaSemana = { id: string; tipo: string; observacoes: string | null; dataFinal: Date; processo: { cliente: { nome: string } } };

const horaDecimal = (d: Date) => d.getUTCHours() + d.getUTCMinutes() / 60;

/** Distribui compromissos que se sobrepõem em colunas lado a lado. */
function emFaixas(itens: ItemAgenda[]) {
  const fim = (i: ItemAgenda) => (i.fim ? i.fim.getTime() : i.inicio.getTime() + 60 * 60_000);
  const ordenados = [...itens].sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
  const grupos: ItemAgenda[][] = [];
  let atual: ItemAgenda[] = [];
  let fimGrupo = 0;
  for (const item of ordenados) {
    if (atual.length && item.inicio.getTime() >= fimGrupo) {
      grupos.push(atual);
      atual = [];
    }
    atual.push(item);
    fimGrupo = Math.max(fimGrupo, fim(item));
  }
  if (atual.length) grupos.push(atual);

  return grupos.flatMap((grupo) => {
    const faixas: number[] = [];
    const posicoes = grupo.map((item) => {
      let faixa = faixas.findIndex((f) => f <= item.inicio.getTime());
      if (faixa === -1) faixa = faixas.push(0) - 1;
      faixas[faixa] = fim(item);
      return { item, faixa };
    });
    return posicoes.map((p) => ({ ...p, total: faixas.length }));
  });
}

/**
 * Agenda da semana em grade (segunda a domingo × horas), com reuniões,
 * diligências e audiências em blocos e, no topo, os prazos que vencem em cada dia.
 * Ideia da Agenda do Rito (github.com/matheusmongarde/rito, MIT).
 */
export function GradeSemana({
  segunda,
  hoje,
  agora,
  itens,
  prazos,
}: {
  segunda: Date;
  hoje: Date;
  /** Hora local atual em decimal (ex.: 14.5), para a linha de "agora". */
  agora: number;
  itens: ItemAgenda[];
  prazos: PrazoDaSemana[];
}) {
  const ativos = itens.filter((i) => i.status !== "CANCELADO");
  const horas = ativos.map((i) => horaDecimal(i.inicio));
  const inicio = Math.min(8, ...horas.map(Math.floor));
  const fimDia = Math.max(19, ...ativos.map((i) => Math.ceil(horaDecimal(i.fim ?? new Date(i.inicio.getTime() + 3_600_000)))));
  const totalHoras = fimDia - inicio;
  const dias = Array.from({ length: 7 }, (_, n) => somarDias(segunda, n));

  return (
    <div className="overflow-x-auto rounded-2xl border border-borda-suave bg-superficie shadow-xs">
      <div className="min-w-[760px]">
        {/* Cabeçalho dos dias e prazos do dia */}
        <div className="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] border-b border-slate-100">
          <div />
          {dias.map((d) => {
            const ehHoje = d.getTime() === hoje.getTime();
            const prazosDia = prazos.filter((p) => p.dataFinal >= d && p.dataFinal < somarDias(d, 1));
            return (
              <div key={d.toISOString()} className={`border-l border-slate-100 px-2 py-2 ${ehHoje ? "bg-pastel-pessego/40" : ""}`}>
                <Link href={`/agenda?data=${isoDeDia(d)}`} className="flex items-baseline gap-1.5 hover:underline">
                  <span className={`text-xs uppercase tracking-wide ${ehHoje ? "font-semibold text-coral" : "text-texto-secundario"}`}>
                    {DIA_SEMANA.format(d).replace(".", "")}
                  </span>
                  <span className={`text-lg font-semibold tabular-nums ${ehHoje ? "text-coral" : ""}`}>{d.getUTCDate()}</span>
                </Link>
                <div className="mt-1 space-y-1">
                  {prazosDia.slice(0, 3).map((p) => (
                    <Link
                      key={p.id}
                      href={`/prazos/${p.id}`}
                      title={`${tituloPrazo(p).titulo} · ${p.processo.cliente.nome}`}
                      className="block truncate rounded-md bg-critico-fundo px-1.5 py-0.5 text-[11px] font-medium text-critico hover:underline"
                    >
                      Prazo: {tituloPrazo(p).titulo}
                    </Link>
                  ))}
                  {prazosDia.length > 3 && <span className="block text-[11px] text-critico">+{prazosDia.length - 3} prazos</span>}
                </div>
              </div>
            );
          })}
        </div>

        {/* Grade de horas */}
        <div className="relative grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]" style={{ height: totalHoras * ALTURA_HORA }}>
          <div className="relative">
            {Array.from({ length: totalHoras }, (_, h) => (
              <span
                key={h}
                className="absolute right-2 -translate-y-2 text-[11px] tabular-nums text-texto-secundario"
                style={{ top: h * ALTURA_HORA }}
              >
                {h === 0 ? "" : `${String(inicio + h).padStart(2, "0")}h`}
              </span>
            ))}
          </div>
          {dias.map((d) => {
            const ehHoje = d.getTime() === hoje.getTime();
            const doDia = ativos.filter((i) => i.inicio >= d && i.inicio < somarDias(d, 1));
            return (
              <div
                key={d.toISOString()}
                className={`relative border-l border-slate-100 ${ehHoje ? "bg-pastel-pessego/20" : ""}`}
                style={{
                  backgroundImage: `repeating-linear-gradient(to bottom, transparent 0 ${ALTURA_HORA - 1}px, var(--color-slate-100) ${ALTURA_HORA - 1}px ${ALTURA_HORA}px)`,
                }}
              >
                {ehHoje && agora >= inicio && agora <= fimDia && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 z-10 border-t-2 border-coral"
                    style={{ top: (agora - inicio) * ALTURA_HORA }}
                  >
                    <span className="absolute -left-1 -top-[5px] h-2 w-2 rounded-full bg-coral" />
                  </span>
                )}
                {emFaixas(doDia).map(({ item, faixa, total }) => {
                  const topo = (horaDecimal(item.inicio) - inicio) * ALTURA_HORA;
                  const duracao = item.fim ? (item.fim.getTime() - item.inicio.getTime()) / 3_600_000 : 1;
                  return (
                    <Link
                      key={`${item.origem}-${item.id}`}
                      href={item.href}
                      title={`${horarioItem(item)} · ${item.titulo}${item.cliente ? ` · ${item.cliente.nome}` : ""}`}
                      className={`absolute overflow-hidden rounded-lg border-l-[3px] px-1.5 py-1 text-[11px] leading-tight shadow-xs transition-shadow hover:z-20 hover:shadow-md ${COR_TIPO[item.tipo]} ${
                        item.status === "REALIZADO" ? "opacity-60" : ""
                      }`}
                      style={{
                        top: topo + 1,
                        height: Math.max(duracao * ALTURA_HORA - 2, 26),
                        left: `calc(${(faixa / total) * 100}% + 2px)`,
                        width: `calc(${100 / total}% - 4px)`,
                      }}
                    >
                      <span className="block font-semibold tabular-nums">{horarioItem(item)}</span>
                      <span className="block truncate font-medium text-texto-principal">{item.titulo}</span>
                      {item.cliente && <span className="block truncate text-texto-secundario">{item.cliente.nome}</span>}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
