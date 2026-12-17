import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { consultarNoPje, LABEL_POLO_MNI } from "@/lib/mni-processo";
import { ErroMni, type ProcessoMni } from "@/lib/mni";
import { aplicarDadosDoPje } from "@/lib/actions/mni";
import { formatarMoeda } from "@/lib/formatacao";
import { LinkVoltar } from "@/components/link-voltar";
import { classeBotaoSecundario, classeCard, classeTituloPagina, classeTituloSecao } from "@/lib/estilos";

export const dynamic = "force-dynamic";

const DATA_HORA = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Belem" });
const DATA = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Belem" });

export default async function PjeProcessoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ aplicado?: string }>;
}) {
  const { id } = await params;
  const { aplicado } = await searchParams;
  const processo = await prisma.processo.findUnique({
    where: { id },
    select: { id: true, numeroProcesso: true, tribunal: true, valorCausa: true, vara: true, cliente: { select: { nome: true } } },
  });
  if (!processo) notFound();

  let dados: ProcessoMni | null = null;
  let erro: string | null = null;
  try {
    dados = await consultarNoPje(id);
  } catch (e) {
    erro = e instanceof ErroMni ? e.message : "Erro inesperado na consulta ao PJe.";
    if (!(e instanceof ErroMni)) console.error("MNI:", e);
  }

  const documentos = dados ? [...dados.documentos].sort((a, b) => (b.dataHora?.getTime() ?? 0) - (a.dataHora?.getTime() ?? 0)) : [];
  const podeAplicar =
    dados && ((processo.valorCausa == null && dados.valorCausa) || (!processo.vara && dados.orgaoJulgador));

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <LinkVoltar href={`/processos/${id}`} label="Voltar para o processo" />
        <h1 className={classeTituloPagina}>Consulta no PJe</h1>
        <p className="mt-1 text-sm text-texto-secundario">
          {processo.cliente.nome} · {processo.numeroProcesso ?? "sem número"} · pelo MNI do CNJ (só leitura, não registra ciência)
        </p>
      </div>

      {erro && (
        <div className="rounded-xl border border-critico/30 bg-critico-fundo px-4 py-3 text-sm text-critico">
          <p className="font-semibold">Não foi possível consultar.</p>
          <p className="mt-1">{erro}</p>
          {/Configurações|Cadastre o endereço/.test(erro) && (
            <Link href="/configuracoes#mni" className="mt-2 inline-block underline">
              Abrir Configurações → PJe (MNI)
            </Link>
          )}
        </div>
      )}

      {aplicado && <p className="text-sm text-tranquilo">Cadastro do processo atualizado com os dados do PJe.</p>}

      {dados && (
        <>
          <section className={`${classeCard} grid gap-3 text-sm sm:grid-cols-2`}>
            <div>
              <p className="text-texto-secundario">Órgão julgador</p>
              <p>{dados.orgaoJulgador ?? "—"}</p>
            </div>
            <div>
              <p className="text-texto-secundario">Valor da causa</p>
              <p className="tabular-nums">{dados.valorCausa != null ? formatarMoeda(dados.valorCausa) : "—"}</p>
            </div>
            <div>
              <p className="text-texto-secundario">Ajuizamento</p>
              <p>{dados.dataAjuizamento ? DATA.format(dados.dataAjuizamento) : "—"}</p>
            </div>
            <div>
              <p className="text-texto-secundario">Sigilo</p>
              <p>{dados.nivelSigilo ? `Nível ${dados.nivelSigilo}` : "Público"}</p>
            </div>
            {podeAplicar && (
              <form action={aplicarDadosDoPje.bind(null, id)} className="sm:col-span-2">
                <input type="hidden" name="valorCausa" value={dados.valorCausa ?? ""} />
                <input type="hidden" name="orgaoJulgador" value={dados.orgaoJulgador ?? ""} />
                <button className={classeBotaoSecundario}>Completar o cadastro com estes dados</button>
                <span className="ml-2 text-xs text-texto-secundario">Só preenche o que está em branco (valor da causa e vara).</span>
              </form>
            )}
          </section>

          <section>
            <h2 className={`${classeTituloSecao} mb-2`}>Partes</h2>
            <ul className={`${classeCard} divide-y divide-slate-100 p-0 text-sm`}>
              {dados.partes.map((p, i) => (
                <li key={i} className="px-4 py-2.5">
                  <span className="text-xs text-texto-secundario">{LABEL_POLO_MNI[p.polo ?? ""] ?? p.polo}</span>
                  <p className="font-medium">{p.nome}</p>
                  {p.advogados.length > 0 && (
                    <p className="text-xs text-texto-secundario">
                      Adv.: {p.advogados.map((a) => `${a.nome ?? ""}${a.oab ? ` (${a.oab})` : ""}`).join("; ")}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className={`${classeTituloSecao} mb-2`}>Documentos · {documentos.length}</h2>
            {documentos.length === 0 ? (
              <p className="text-sm text-texto-secundario">O tribunal não devolveu a lista de documentos nesta consulta.</p>
            ) : (
              <ul className={`${classeCard} divide-y divide-slate-100 p-0 text-sm`}>
                {documentos.map((d) => (
                  <li key={d.idDocumento} className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 ${d.vinculadoA ? "pl-8" : ""}`}>
                    <span className="w-28 shrink-0 tabular-nums text-texto-secundario">{d.dataHora ? DATA_HORA.format(d.dataHora) : "—"}</span>
                    <span className="min-w-0 flex-1">{d.descricao || d.tipo || "Documento"}</span>
                    {d.nivelSigilo ? (
                      <span className="text-xs text-texto-secundario">sigiloso</span>
                    ) : (
                      <a href={`/api/processos/${id}/pje/${encodeURIComponent(d.idDocumento)}`} target="_blank" rel="noopener" className="text-accent underline">
                        Abrir
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-1 text-xs text-texto-secundario">Cada documento aberto fica guardado também na pasta do processo (Documentos do processo).</p>
          </section>
        </>
      )}
    </div>
  );
}
