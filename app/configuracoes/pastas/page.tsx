import Link from "next/link";
import { sugerirVinculos } from "@/lib/pastas";
import { desvincularPastaCliente, salvarVinculos, sincronizarPastasAgora } from "@/lib/actions/documentos";
import { BotaoEnvio } from "@/components/botao-envio";
import { LinkVoltar } from "@/components/link-voltar";
import {
  classeBotaoPrimario,
  classeBotaoSecundario,
  classeCard,
  classeInputAuto,
  classeTituloPagina,
  classeTituloSecao,
} from "@/lib/estilos";

/**
 * Liga as pastas que já existem no OneDrive aos clientes cadastrados. Nada é
 * renomeado ou movido: o sistema só passa a usar cada pasta como a do cliente.
 */
export default async function VincularPastasPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const retorno = await searchParams;
  const { raiz, pastasLivres, clientesSemPasta, vinculados } = await sugerirVinculos();
  const sugeridas = pastasLivres.filter((p) => p.clienteId).length;

  return (
    <div className="max-w-4xl">
      <LinkVoltar href="/configuracoes#pastas" label="Voltar para Configurações" />
      <h1 className={`${classeTituloPagina} mb-1`}>Vincular pastas</h1>
      <p className="mb-6 text-texto-secundario">
        Ligue cada pasta de cliente que já existe no seu OneDrive ao cadastro do cliente. As pastas não são
        renomeadas nem movidas.
      </p>

      {!raiz ? (
        <p className={classeCard}>
          Escolha primeiro a pasta em{" "}
          <Link href="/configuracoes#pastas" className="text-accent underline">
            Configurações → Pasta do Escritório
          </Link>
          .
        </p>
      ) : (
        <div className="space-y-8">
          <p className="truncate rounded-xl bg-slate-100 px-3 py-2 font-mono text-xs text-texto-secundario" title={raiz}>
            📁 {raiz}
          </p>

          {retorno.ok && (
            <div className="rounded-2xl border border-tranquilo/30 bg-tranquilo-fundo px-4 py-3 text-sm text-tranquilo">
              Pasta salva. {Number(retorno.vinculados ?? 0)} cliente(s) ligado(s) automaticamente a pastas com o mesmo
              nome
              {Number(retorno.copiados ?? 0) > 0 && `; ${retorno.copiados} anexo(s) do sistema copiado(s) para as pastas`}.
              {Number(retorno.falhas ?? 0) > 0 && ` ${retorno.falhas} pasta(s) não puderam ser preparadas — veja o log.`}
            </div>
          )}
          {retorno.salvos && (
            <div className="rounded-2xl border border-tranquilo/30 bg-tranquilo-fundo px-4 py-3 text-sm text-tranquilo">
              {retorno.salvos} pasta(s) vinculada(s). As pastas dos processos foram procuradas pelo número dentro de cada
              pasta de cliente.
            </div>
          )}

          <section>
            <h2 className={`${classeTituloSecao} mb-1`}>Pastas sem cliente ({pastasLivres.length})</h2>
            <p className="mb-3 text-sm text-texto-secundario">
              {sugeridas > 0
                ? `Sugeri o cliente de ${sugeridas} pasta(s) pelo nome — confira antes de salvar.`
                : "Escolha o cliente de cada pasta. Deixe em branco as que não são de clientes."}
            </p>
            {pastasLivres.length === 0 ? (
              <p className="text-sm text-texto-secundario">Todas as pastas já estão ligadas a um cliente.</p>
            ) : (
              <form action={salvarVinculos} className="space-y-3">
                <div className="overflow-hidden rounded-2xl border border-borda-suave bg-superficie">
                  <ul className="divide-y divide-slate-100">
                    {pastasLivres.map((p, i) => (
                      <li key={p.pasta} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                        <label htmlFor={`pasta-${i}`} className="min-w-0 flex-1 basis-56 truncate text-sm font-medium" title={p.pasta}>
                          📁 {p.pasta}
                        </label>
                        <select
                          id={`pasta-${i}`}
                          name={`pasta:${p.pasta}`}
                          defaultValue={p.clienteId ?? ""}
                          className={`${classeInputAuto} w-full sm:w-72 ${p.clienteId ? "border-tranquilo/50 bg-tranquilo-fundo" : ""}`}
                        >
                          <option value="">— não vincular —</option>
                          {clientesSemPasta.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.nome}
                            </option>
                          ))}
                        </select>
                      </li>
                    ))}
                  </ul>
                </div>
                <BotaoEnvio className={classeBotaoPrimario} textoAguardando="Vinculando…">
                  Salvar vínculos
                </BotaoEnvio>
              </form>
            )}
          </section>

          <section>
            <h2 className={`${classeTituloSecao} mb-1`}>Clientes sem pasta ({clientesSemPasta.length})</h2>
            {clientesSemPasta.length === 0 ? (
              <p className="text-sm text-texto-secundario">Todos os clientes têm pasta.</p>
            ) : (
              <>
                <p className="mb-3 text-sm text-texto-secundario">
                  {clientesSemPasta.map((c) => c.nome).join(" · ")}
                </p>
                <form action={sincronizarPastasAgora}>
                  <BotaoEnvio className={classeBotaoSecundario} textoAguardando="Criando…">
                    Criar pastas para estes clientes
                  </BotaoEnvio>
                </form>
                <p className="mt-2 text-xs text-texto-secundario">
                  Cria uma pasta com o nome de cada cliente (com Documentos pessoais e Contratos e honorários) e copia
                  para as pastas os anexos que já estão no sistema.
                </p>
              </>
            )}
          </section>

          <section>
            <h2 className={`${classeTituloSecao} mb-3`}>Clientes com pasta ({vinculados.length})</h2>
            {vinculados.length === 0 ? (
              <p className="text-sm text-texto-secundario">Nenhum ainda.</p>
            ) : (
              <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-borda-suave bg-superficie">
                {vinculados.map((v) => (
                  <li key={v.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
                    <Link href={`/clientes/${v.id}#documentos`} className="min-w-0 flex-1 basis-48 truncate font-medium hover:underline">
                      {v.nome}
                    </Link>
                    <span className={`min-w-0 flex-1 basis-48 truncate ${v.existe ? "text-texto-secundario" : "text-critico"}`} title={v.pasta}>
                      📁 {v.pasta}
                      {!v.existe && " — não encontrada"}
                    </span>
                    <span className="text-xs text-texto-secundario">{v.manual ? "pasta sua" : "criada pelo sistema"}</span>
                    <form action={desvincularPastaCliente.bind(null, v.id)}>
                      <button type="submit" className="text-xs text-texto-secundario hover:text-critico hover:underline">
                        Desvincular
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
