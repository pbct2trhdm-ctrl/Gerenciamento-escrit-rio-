import Link from "next/link";
import { prazosParaRecalcular } from "@/lib/recalculo-prazos";
import { aplicarRecalculoPrazos } from "@/lib/actions/prazos";
import { formatarData } from "@/lib/formatacao";
import { BotaoEnvio } from "@/components/botao-envio";
import { LinkVoltar } from "@/components/link-voltar";
import { classeBotaoPrimario, classeTituloPagina } from "@/lib/estilos";

export default async function RecalcularPrazosPage({ searchParams }: { searchParams: Promise<{ alterados?: string }> }) {
  const { alterados } = await searchParams;
  const itens = await prazosParaRecalcular();

  return (
    <div className="max-w-5xl">
      <LinkVoltar href="/prazos" label="Voltar para Prazos" />
      <h1 className={`${classeTituloPagina} mb-1`}>Recalcular prazos</h1>
      <p className="mb-6 text-texto-secundario">
        A contagem agora considera a suspensão de 20/12 a 20/01 (CPC, art. 220), o recesso sem expediente de 20/12 a
        06/01 e os feriados locais cadastrados. Estes prazos pendentes foram calculados antes e têm outro vencimento
        pelas regras atuais. Confira e aplique.
      </p>

      {alterados && (
        <div className="mb-6 rounded-2xl border border-tranquilo/30 bg-tranquilo-fundo px-4 py-3 text-sm text-tranquilo">
          {alterados} prazo(s) atualizado(s).
        </div>
      )}

      {itens.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-superficie/60 px-4 py-6 text-center text-sm text-texto-secundario">
          Nenhum prazo pendente precisa de recálculo.
        </p>
      ) : (
        <form action={aplicarRecalculoPrazos} className="space-y-4">
          <div className="overflow-x-auto rounded-2xl border border-borda-suave bg-superficie">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wider text-texto-secundario">
                  <th className="px-4 py-3" />
                  <th className="px-4 py-3 font-medium">Prazo</th>
                  <th className="px-4 py-3 font-medium whitespace-nowrap">Contagem</th>
                  <th className="px-4 py-3 font-medium whitespace-nowrap">Vencimento atual</th>
                  <th className="px-4 py-3 font-medium whitespace-nowrap">Vencimento correto</th>
                </tr>
              </thead>
              <tbody>
                {itens.map((i) => (
                  <tr key={i.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-4 py-3">
                      <input type="checkbox" name="prazoId" value={i.id} defaultChecked aria-label={`Recalcular ${i.titulo}`} />
                    </td>
                    <td className="px-4 py-3">
                      <Link href={`/prazos/${i.id}`} className="font-medium hover:underline">
                        {i.titulo}
                      </Link>
                      <span className="block text-xs text-texto-secundario">
                        {i.cliente} · <span className="font-mono">{i.numeroProcesso ?? "sem número"}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-texto-secundario">
                      {i.dias} {i.contagem === "DIAS_UTEIS" ? "dias úteis" : "dias corridos"}
                      {i.dataBaseNova.getTime() !== i.dataBaseAtual.getTime() && (
                        <span className="block text-xs">início {formatarData(i.dataBaseAtual)} → {formatarData(i.dataBaseNova)}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap tabular-nums text-texto-secundario line-through">
                      {formatarData(i.dataFinalAtual)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-semibold tabular-nums text-tranquilo">
                      {formatarData(i.dataFinalNova)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <BotaoEnvio className={classeBotaoPrimario} textoAguardando="Atualizando…">
            Aplicar nos prazos marcados
          </BotaoEnvio>
        </form>
      )}
    </div>
  );
}
