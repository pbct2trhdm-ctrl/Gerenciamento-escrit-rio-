import Link from "next/link";
import {
  pontosDeAtencao,
  rotuloDecisao,
  DIAS_PARADO,
  DIAS_PARADO_CRITICO,
  DIAS_PARADO_ADM,
  DIAS_PUBLICACAO_ESQUECIDA,
  DIAS_DECISAO_SEM_PRAZO,
  type Gravidade,
} from "@/lib/atencao";
import { formatarData, LABEL_STATUS_PROCESSO_ADMINISTRATIVO } from "@/lib/formatacao";
import { classeTituloPagina } from "@/lib/estilos";
import { identificarPrazoNovamente } from "@/lib/actions/publicacoes";

export const dynamic = "force-dynamic";

const COR: Record<Gravidade, string> = {
  critico: "border-critico/30 bg-critico-fundo text-critico",
  atencao: "border-atencao/30 bg-atencao-fundo text-atencao",
};

function Selo({ gravidade, children }: { gravidade: Gravidade; children: React.ReactNode }) {
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-xs font-medium ${COR[gravidade]}`}>
      {children}
    </span>
  );
}

function Bloco({
  id,
  titulo,
  explicacao,
  total,
  children,
}: {
  id: string;
  titulo: string;
  explicacao: string;
  total: number;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-20">
      <h2 className="font-display text-lg font-semibold">
        {titulo} <span className="text-texto-secundario">· {total}</span>
      </h2>
      <p className="mb-2 text-sm text-texto-secundario">{explicacao}</p>
      {total === 0 ? (
        <p className="rounded-xl border border-borda-suave bg-superficie px-3 py-2.5 text-sm text-texto-secundario">
          Nada aqui. 👍
        </p>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-borda-suave bg-superficie text-sm">
          {children}
        </ul>
      )}
    </section>
  );
}

export default async function AtencaoPage() {
  const pontos = await pontosDeAtencao();

  return (
    <div className="space-y-8">
      <header>
        <h1 className={classeTituloPagina}>O que pede atenção</h1>
        <p className="mt-1 text-sm text-texto-secundario">
          Pontos que não aparecem como prazo, mas que costumam virar problema se ninguém olhar.{" "}
          {pontos.total === 0 ? "Tudo em ordem." : `${pontos.total} ${pontos.total === 1 ? "ponto" : "pontos"} no total.`}
        </p>
        <nav className="mt-3 flex flex-wrap gap-2 text-sm">
          {[
            ["#decisoes", "Decisões sem prazo", pontos.decisoesSemPrazo.length],
            ["#publicacoes", "Publicações não lidas", pontos.publicacoesEsquecidas.length],
            ["#parados", "Processos parados", pontos.parados.length],
            ["#administrativos", "Administrativos parados", pontos.administrativosParados.length],
            ["#incompletos", "Cadastro incompleto", pontos.incompletos.length],
          ].map(([href, rotulo, n]) => (
            <a key={href} href={href as string} className="rounded-full border border-borda-suave bg-superficie px-3 py-1 hover:bg-fundo">
              {rotulo} <strong className="tabular-nums">{n}</strong>
            </a>
          ))}
        </nav>
      </header>

      <Bloco
        id="decisoes"
        titulo="Decisões sem prazo"
        explicacao={`Sentenças, acórdãos e decisões publicadas nos últimos ${DIAS_DECISAO_SEM_PRAZO} dias, em processos ativos, sem nenhum prazo ligado a elas (nem de embargos).`}
        total={pontos.decisoesSemPrazo.length}
      >
        {pontos.decisoesSemPrazo.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
            <Selo gravidade="critico">{rotuloDecisao(d.decisao)}</Selo>
            <Link href={`/publicacoes/${d.id}`} className="min-w-0 flex-1 hover:underline">
              <span className="font-medium">{d.cliente}</span>{" "}
              <span className="text-texto-secundario">
                · {d.numeroProcesso ?? "sem número"} · publicada em {formatarData(d.dataPublicacao)}
              </span>
            </Link>
            <form action={identificarPrazoNovamente.bind(null, d.id)}>
              <button className="text-xs font-medium text-accent underline">Gerar os prazos</button>
            </form>
          </li>
        ))}
      </Bloco>

      <Bloco
        id="publicacoes"
        titulo="Publicações não lidas"
        explicacao={`Publicações que chegaram há mais de ${DIAS_PUBLICACAO_ESQUECIDA} dias e ainda não foram abertas.`}
        total={pontos.publicacoesEsquecidas.length}
      >
        {pontos.publicacoesEsquecidas.map((p) => (
          <li key={p.id}>
            <Link href={`/publicacoes/${p.id}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-fundo">
              <Selo gravidade={p.dias > 10 ? "critico" : "atencao"}>há {p.dias} dias</Selo>
              <span className="font-medium tabular-nums">{formatarData(p.dataPublicacao)}</span>
              <span className="truncate text-texto-secundario">{p.cliente ?? "Sem processo vinculado"}</span>
            </Link>
          </li>
        ))}
      </Bloco>

      <Bloco
        id="parados"
        titulo="Processos parados"
        explicacao={`Processos ativos sem andamento, publicação ou movimento no DataJud há ${DIAS_PARADO} dias ou mais (vermelho: ${DIAS_PARADO_CRITICO}+). Processos com prazo aberto ficam de fora. Vale consultar o andamento ou peticionar pedindo impulso.`}
        total={pontos.parados.length}
      >
        {pontos.parados.map((p) => (
          <li key={p.id}>
            <Link href={`/processos/${p.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 hover:bg-fundo">
              <Selo gravidade={p.gravidade}>{p.dias} dias parado</Selo>
              <span className="font-medium">{p.cliente}</span>
              <span className="text-texto-secundario">
                {p.numeroProcesso ?? "sem número"} · {p.origem} em {formatarData(p.ultimaMovimentacao)}
              </span>
            </Link>
          </li>
        ))}
      </Bloco>

      <Bloco
        id="administrativos"
        titulo="Processos administrativos parados"
        explicacao={`Em análise, com exigência ou em recurso, sem andamento há ${DIAS_PARADO_ADM} dias ou mais (vermelho: 1 ano). Pode caber pedido de andamento ou mandado de segurança por demora (Lei 9.784/99, art. 49; Lei 11.457/07, art. 24).`}
        total={pontos.administrativosParados.length}
      >
        {pontos.administrativosParados.map((a) => (
          <li key={a.id}>
            <Link
              href={`/processos-administrativos/${a.id}`}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 hover:bg-fundo"
            >
              <Selo gravidade={a.gravidade}>{a.dias} dias</Selo>
              <span className="font-medium">{a.cliente}</span>
              <span className="text-texto-secundario">
                {a.numeroProtocolo ?? "sem protocolo"} ·{" "}
                {LABEL_STATUS_PROCESSO_ADMINISTRATIVO[a.status as keyof typeof LABEL_STATUS_PROCESSO_ADMINISTRATIVO]} · desde{" "}
                {formatarData(a.ultimaMovimentacao)}
              </span>
            </Link>
          </li>
        ))}
      </Bloco>

      <Bloco
        id="incompletos"
        titulo="Cadastro incompleto"
        explicacao="Processos ativos sem número, tribunal ou polo do cliente. Sem isso, o sistema não consegue ligar publicações, consultar o DataJud nem saber se o prazo é seu ou da outra parte."
        total={pontos.incompletos.length}
      >
        {pontos.incompletos.map((p) => (
          <li key={p.id}>
            <Link href={`/processos/${p.id}/editar`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 hover:bg-fundo">
              <span className="font-medium">{p.cliente}</span>
              <span className="text-texto-secundario">falta: {p.falta.join(", ")}</span>
            </Link>
          </li>
        ))}
      </Bloco>
    </div>
  );
}
