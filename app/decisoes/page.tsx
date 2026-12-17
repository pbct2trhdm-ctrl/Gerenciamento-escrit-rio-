import Link from "next/link";
import { carregarAcervo } from "@/lib/acervo-dados";
import { LABEL_RESULTADO, LABEL_TIPO_DECISAO, RESULTADOS, type ResultadoDecisao } from "@/lib/acervo";
import { normalizarTexto } from "@/lib/prazo-publicacao";
import { formatarArea, formatarData, LABEL_AREA } from "@/lib/formatacao";
import { LABEL_TRIBUNAL } from "@/lib/tribunais";
import { classeBotaoSecundario, classeInputAuto, classeTituloPagina } from "@/lib/estilos";
import { EmptyState } from "@/components/empty-state";

export const dynamic = "force-dynamic";

const POR_PAGINA = 50;

const COR_RESULTADO: Partial<Record<ResultadoDecisao, string>> = {
  procedente: "border-tranquilo/30 bg-tranquilo-fundo text-tranquilo",
  provido: "border-tranquilo/30 bg-tranquilo-fundo text-tranquilo",
  deferido: "border-tranquilo/30 bg-tranquilo-fundo text-tranquilo",
  absolvicao: "border-tranquilo/30 bg-tranquilo-fundo text-tranquilo",
  improcedente: "border-critico/30 bg-critico-fundo text-critico",
  desprovido: "border-critico/30 bg-critico-fundo text-critico",
  indeferido: "border-critico/30 bg-critico-fundo text-critico",
  condenacao: "border-critico/30 bg-critico-fundo text-critico",
  nao_conhecido: "border-critico/30 bg-critico-fundo text-critico",
};
const COR_NEUTRA = "border-slate-200 bg-slate-50 text-texto-secundario";

/** Destaca as palavras buscadas no trecho (comparando sem acento). */
function Destaque({ texto, termos }: { texto: string; termos: string[] }) {
  if (!termos.length) return <>{texto}</>;
  const normalizado = normalizarTexto(texto);
  const marcas: [number, number][] = [];
  for (const termo of termos) {
    let i = normalizado.indexOf(termo);
    while (i >= 0) {
      marcas.push([i, i + termo.length]);
      i = normalizado.indexOf(termo, i + termo.length);
    }
  }
  if (!marcas.length || normalizado.length !== texto.length) return <>{texto}</>;
  marcas.sort((a, b) => a[0] - b[0]);
  const partes: React.ReactNode[] = [];
  let pos = 0;
  marcas.forEach(([ini, fim], n) => {
    if (ini < pos) return;
    partes.push(texto.slice(pos, ini));
    partes.push(
      <mark key={n} className="rounded-sm bg-atencao-fundo text-texto-principal">
        {texto.slice(ini, fim)}
      </mark>
    );
    pos = fim;
  });
  partes.push(texto.slice(pos));
  return <>{partes}</>;
}

export default async function DecisoesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tipo?: string; resultado?: string; area?: string; tribunal?: string; ano?: string; pagina?: string }>;
}) {
  const { q = "", tipo = "", resultado = "", area = "", tribunal = "", ano = "", pagina = "1" } = await searchParams;
  const todas = await carregarAcervo();

  // Palavras entre aspas valem como expressão exata; as demais, cada uma por si.
  const termos = [...q.matchAll(/"([^"]+)"|(\S+)/g)].map((m) => normalizarTexto(m[1] ?? m[2]).trim()).filter((t) => t.length >= 2);

  const filtradas = todas.filter(
    (d) =>
      termos.every((t) => d.textoBusca.includes(t)) &&
      (!tipo || d.tipo === tipo) &&
      (!resultado || (resultado === "sem" ? d.resultado === null : d.resultado === resultado)) &&
      (!area || d.area === area) &&
      (!tribunal || d.tribunal === tribunal) &&
      (!ano || String(d.data.getUTCFullYear()) === ano)
  );

  const contagem = new Map<string, number>();
  for (const d of filtradas) contagem.set(d.resultado ?? "sem", (contagem.get(d.resultado ?? "sem") ?? 0) + 1);
  const favoraveis = filtradas.filter((d) => d.favoravel === true).length;
  const desfavoraveis = filtradas.filter((d) => d.favoravel === false).length;

  const areas = [...new Set(todas.map((d) => d.area).filter((a): a is string => !!a))];
  const tribunais = [...new Set(todas.map((d) => d.tribunal).filter((t): t is string => !!t))].sort();
  const anos = [...new Set(todas.map((d) => d.data.getUTCFullYear()))].sort((a, b) => b - a);

  const paginaAtual = Math.max(1, Number(pagina) || 1);
  const visiveis = filtradas.slice(0, paginaAtual * POR_PAGINA);
  const parametros = (extra: Record<string, string>) => {
    const p = new URLSearchParams({ q, tipo, resultado, area, tribunal, ano, ...extra });
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    return `?${p.toString()}`;
  };

  return (
    <div className="max-w-6xl space-y-6">
      <header>
        <h1 className={classeTituloPagina}>Acervo de decisões</h1>
        <p className="mt-1 text-sm text-texto-secundario">
          Sentenças, acórdãos e decisões já recebidas pelo escritório (publicações do DJEN e andamentos cadastrados), com o
          resultado lido do dispositivo. Use para ver como um juízo costuma decidir um tema ou para achar um precedente seu.
        </p>
      </header>

      <form method="get" className="flex flex-wrap gap-2">
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder='Palavras do texto — ex.: "dano moral" bancário'
          className={`${classeInputAuto} min-w-[240px] flex-1`}
        />
        <select name="tipo" defaultValue={tipo} className={classeInputAuto} aria-label="Tipo de decisão">
          <option value="">Todos os tipos</option>
          {Object.entries(LABEL_TIPO_DECISAO).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <select name="resultado" defaultValue={resultado} className={classeInputAuto} aria-label="Resultado">
          <option value="">Todos os resultados</option>
          {RESULTADOS.map((r) => (
            <option key={r} value={r}>
              {LABEL_RESULTADO[r]}
            </option>
          ))}
          <option value="sem">Resultado não identificado</option>
        </select>
        {areas.length > 1 && (
          <select name="area" defaultValue={area} className={classeInputAuto} aria-label="Área">
            <option value="">Todas as áreas</option>
            {areas.map((a) => (
              <option key={a} value={a}>
                {LABEL_AREA[a] ?? a}
              </option>
            ))}
          </select>
        )}
        {tribunais.length > 1 && (
          <select name="tribunal" defaultValue={tribunal} className={classeInputAuto} aria-label="Tribunal">
            <option value="">Todos os tribunais</option>
            {tribunais.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        )}
        {anos.length > 1 && (
          <select name="ano" defaultValue={ano} className={classeInputAuto} aria-label="Ano">
            <option value="">Todos os anos</option>
            {anos.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        )}
        <button className={classeBotaoSecundario}>Pesquisar</button>
        {(q || tipo || resultado || area || tribunal || ano) && (
          <Link href="/decisoes" className="self-center text-sm text-accent underline">
            Limpar
          </Link>
        )}
      </form>

      {todas.length === 0 ? (
        <EmptyState
          mensagem="Nenhuma decisão ainda. As sentenças, acórdãos e decisões que chegarem pelo DJEN (ou forem cadastradas como andamento) aparecem aqui automaticamente."
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold">
              {filtradas.length} {filtradas.length === 1 ? "decisão" : "decisões"}
            </span>
            {[...contagem.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([r, n]) => (
                <Link
                  key={r}
                  href={parametros({ resultado: r })}
                  className={`rounded-full border px-2 py-0.5 text-xs ${r === "sem" ? COR_NEUTRA : (COR_RESULTADO[r as ResultadoDecisao] ?? COR_NEUTRA)}`}
                >
                  {r === "sem" ? "Não identificado" : LABEL_RESULTADO[r as ResultadoDecisao]}: {n}
                </Link>
              ))}
            {favoraveis + desfavoraveis > 0 && (
              <span className="text-texto-secundario">
                · Mérito favorável ao cliente: {favoraveis} de {favoraveis + desfavoraveis} (
                {Math.round((favoraveis / (favoraveis + desfavoraveis)) * 100)}%)
              </span>
            )}
          </div>

          <ul className="space-y-3">
            {visiveis.map((d) => (
              <li key={d.chave} className="rounded-2xl border border-borda-suave bg-superficie p-4 shadow-xs">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-semibold tabular-nums">{formatarData(d.data)}</span>
                  <span className={`rounded-full border px-2 py-0.5 text-xs ${COR_NEUTRA}`}>{LABEL_TIPO_DECISAO[d.tipo]}</span>
                  {d.resultado && (
                    <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${COR_RESULTADO[d.resultado] ?? COR_NEUTRA}`}>
                      {LABEL_RESULTADO[d.resultado]}
                    </span>
                  )}
                  {d.favoravel !== null && (
                    <span className={`text-xs font-medium ${d.favoravel ? "text-tranquilo" : "text-critico"}`}>
                      {d.favoravel ? "a favor do cliente" : "contra o cliente"}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-texto-secundario">
                  {d.cliente ?? "Sem processo vinculado"}
                  {d.numeroProcesso && ` · ${d.numeroProcesso}`}
                  {d.area && ` · ${formatarArea(d.area, d.areaOutraDescricao)}`}
                  {d.tribunal && ` · ${LABEL_TRIBUNAL[d.tribunal]?.split(" — ")[0] ?? d.tribunal}`}
                  {d.orgao && ` · ${d.orgao}`}
                </p>
                <p className="mt-2 text-sm leading-relaxed">
                  <Destaque texto={d.resumo} termos={termos} />
                </p>
                <div className="mt-2 flex gap-4 text-sm">
                  <Link href={d.href} className="text-accent underline">
                    {d.origem === "publicacao" ? "Ver a publicação inteira" : "Ver no processo"}
                  </Link>
                  {d.origem === "publicacao" && d.processoId && (
                    <Link href={`/processos/${d.processoId}`} className="text-accent underline">
                      Abrir o processo
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>

          {visiveis.length < filtradas.length && (
            <Link href={parametros({ pagina: String(paginaAtual + 1) })} scroll={false} className={classeBotaoSecundario}>
              Mostrar mais ({filtradas.length - visiveis.length} restantes)
            </Link>
          )}
        </>
      )}
    </div>
  );
}
