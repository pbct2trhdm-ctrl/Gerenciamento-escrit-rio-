import Link from "next/link";

function Seta({ escura = false }: { escura?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`grid h-10 w-10 place-items-center rounded-full transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 ${
        escura ? "bg-white/10 text-white" : "bg-base-escura text-white"
      }`}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4">
        <path d="M7 17 17 7M9 7h8v8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

export type CartaoNumero = { titulo: string; contexto: string; total: number; href: string; fundo: string };

/** Cartão grande com número, linha de contexto e seta (topo do Resumo). */
export function CartaoDestaque({ cartao }: { cartao: CartaoNumero }) {
  return (
    <Link
      href={cartao.href}
      className={`group flex min-h-32 flex-col justify-between gap-3 rounded-3xl p-3.5 transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:shadow-md sm:min-h-48 sm:p-6 ${cartao.fundo}`}
    >
      <span>
        <span className="block text-sm font-semibold leading-tight text-texto-principal sm:text-base">{cartao.titulo}</span>
        <span className="mt-0.5 hidden text-sm text-texto-secundario sm:block">{cartao.contexto}</span>
      </span>
      <span className="flex items-end justify-between gap-2">
        <span className="font-display text-4xl font-semibold leading-none tabular-nums text-texto-principal sm:text-5xl">
          {cartao.total}
        </span>
        <span className="hidden sm:block">
          <Seta />
        </span>
      </span>
    </Link>
  );
}

export type StatusDjen =
  | { situacao: "nao_configurado" }
  | { situacao: "erro"; quando: string; mensagem: string }
  | { situacao: "ativo"; ultimaBusca: string | null };

/** Coluna direita: urgências (escuro), cumpridos no mês e monitoramento do DJEN. */
export function PainelStatus({
  urgencias,
  cumpridosNoMes,
  djen,
}: {
  urgencias: number;
  cumpridosNoMes: number;
  djen: StatusDjen;
}) {
  return (
    <div className="grid gap-3">
      <Link
        href="/?filtro=hoje"
        className="group flex items-center gap-3 rounded-3xl bg-base-escura px-4 py-4 text-white shadow-lg shadow-base-escura/20"
      >
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${urgencias ? "bg-critico" : "bg-white/15"}`} aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
            <circle cx="12" cy="12" r="8" />
            <path d="M12 8v4l2.5 1.5" strokeLinecap="round" />
          </svg>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">
            {urgencias} {urgencias === 1 ? "urgência" : "urgências"}
          </span>
          <span className="block text-xs text-white/70">Prazos atrasados ou de hoje e publicações sem prazo</span>
        </span>
        <span className="text-sm text-white/80 group-hover:text-white">Ver</span>
      </Link>

      <Link
        href="/prazos?status=CUMPRIDO"
        className="flex items-center gap-3 rounded-3xl border border-borda-suave bg-superficie px-4 py-4 hover:border-accent/40"
      >
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-slate-200 text-tranquilo" aria-hidden="true">
          ✓
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">
            {cumpridosNoMes} {cumpridosNoMes === 1 ? "cumprido" : "cumpridos"}
          </span>
          <span className="block text-xs text-texto-secundario">Prazos deste mês já encerrados</span>
        </span>
        <span className="text-sm text-texto-secundario">Histórico</span>
      </Link>

      <Link
        href={djen.situacao === "nao_configurado" ? "/configuracoes" : "/publicacoes"}
        className="group relative flex min-h-28 flex-col justify-between overflow-hidden rounded-3xl bg-gradient-to-br from-base-escura to-accent px-4 py-4 text-white"
      >
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              djen.situacao === "ativo" ? "bg-emerald-400" : djen.situacao === "erro" ? "bg-red-400" : "bg-white/50"
            }`}
            aria-hidden="true"
          />
          DJEN · Publicações
        </span>
        <span className="flex items-end justify-between gap-2">
          <span className="min-w-0">
            <span className="block font-semibold">
              {djen.situacao === "ativo"
                ? "Monitoramento ativo"
                : djen.situacao === "erro"
                  ? "Última busca falhou"
                  : "Monitoramento não configurado"}
            </span>
            <span className="block truncate text-xs text-white/70">
              {djen.situacao === "ativo"
                ? djen.ultimaBusca
                  ? `Última busca: ${djen.ultimaBusca}`
                  : "Aguardando a primeira busca"
                : djen.situacao === "erro"
                  ? `${djen.quando} · ${djen.mensagem}`
                  : "Informe a OAB em Configurações"}
            </span>
          </span>
          <Seta escura />
        </span>
      </Link>
    </div>
  );
}

export type DiaSemana = { iso: string; rotulo: string; dia: number; pendentes: number; cumpridos: number; ehHoje: boolean; passado: boolean };

/** "Prazos na semana": um marcador por dia (seg a dom), altura pelo número de prazos. */
export function GraficoSemana({ dias }: { dias: DiaSemana[] }) {
  const total = dias.reduce((t, d) => t + d.pendentes + d.cumpridos, 0);
  const cumpridos = dias.reduce((t, d) => t + d.cumpridos, 0);
  const maximo = Math.max(1, ...dias.map((d) => d.pendentes));

  return (
    <section className="rounded-3xl border border-borda-suave bg-superficie p-5 shadow-xs sm:p-6" aria-labelledby="titulo-semana">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="titulo-semana" className="text-lg font-semibold tracking-tight">
            Prazos na semana
          </h2>
          <p className="text-sm text-texto-secundario">Vencimentos de segunda a domingo</p>
        </div>
        <Link href="/?filtro=semana" className="rounded-full border border-borda-suave px-3.5 py-1.5 text-sm hover:border-accent/40">
          Ver lista →
        </Link>
      </div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="rounded-2xl border border-borda-suave bg-slate-50 px-4 py-4 sm:w-48">
          <p className="font-display text-3xl font-semibold leading-none tabular-nums">{total}</p>
          <p className="mt-1 text-sm text-texto-secundario">{total === 1 ? "prazo nesta semana" : "prazos nesta semana"}</p>
          {cumpridos > 0 && (
            <span className="mt-2 inline-block rounded-full border border-tranquilo/30 bg-tranquilo-fundo px-2 py-0.5 text-xs font-medium text-tranquilo">
              {cumpridos} já {cumpridos === 1 ? "cumprido" : "cumpridos"}
            </span>
          )}
        </div>
        <ol className="grid flex-1 grid-cols-7 items-end gap-1.5 sm:gap-3" aria-label="Prazos por dia">
          {dias.map((d) => {
            const altura = d.pendentes ? 28 + Math.round((d.pendentes / maximo) * 52) : 18;
            const cor = !d.pendentes ? "bg-slate-100" : d.passado ? "bg-critico/70" : "bg-coral";
            return (
              <li key={d.iso}>
                <Link
                  href={`/agenda?data=${d.iso}`}
                  className="group flex flex-col items-center gap-1"
                  aria-label={`${d.rotulo} ${d.dia}: ${d.pendentes} prazo(s) pendente(s)`}
                >
                  <span
                    className={`grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] font-semibold tabular-nums ${
                      d.pendentes ? (d.ehHoje ? "bg-base-escura text-white" : "bg-slate-100 text-texto-principal") : "invisible"
                    }`}
                  >
                    {d.pendentes}
                  </span>
                  <span
                    className={`w-full max-w-12 rounded-full transition-transform duration-200 group-hover:scale-105 ${cor}`}
                    style={{
                      height: altura,
                      ...(d.ehHoje && d.pendentes
                        ? { backgroundImage: "repeating-linear-gradient(135deg, rgb(255 255 255 / 0.45) 0 4px, transparent 4px 9px)" }
                        : {}),
                    }}
                  />
                  <span className={`text-xs ${d.ehHoje ? "font-semibold text-coral" : "text-texto-secundario"}`}>{d.rotulo}</span>
                  <span className={`text-[11px] tabular-nums ${d.ehHoje ? "text-coral" : "text-texto-secundario/70"}`}>
                    {String(d.dia).padStart(2, "0")}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
