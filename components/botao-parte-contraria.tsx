import { marcarPrazoComoNosso, marcarPrazoDaParteContraria } from "@/lib/actions/prazos";
import { BotaoEnvio } from "@/components/botao-envio";
import { classeBotaoSecundario } from "@/lib/estilos";

/**
 * Pendente → "É da parte contrária" (sai das urgências e avisos, fica para
 * acompanhar). Da parte contrária → "É nosso" (volta a pendente).
 */
export function BotaoParteContraria({ prazoId, status, pequeno = true }: { prazoId: string; status: string; pequeno?: boolean }) {
  const tamanho = pequeno ? "!px-3 !py-1 text-xs" : "";
  if (status === "PENDENTE") {
    return (
      <form action={marcarPrazoDaParteContraria.bind(null, prazoId)}>
        <BotaoEnvio className={`${classeBotaoSecundario} ${tamanho}`} textoAguardando="Marcando…">
          É da parte contrária
        </BotaoEnvio>
      </form>
    );
  }
  if (status === "PARTE_CONTRARIA") {
    return (
      <form action={marcarPrazoComoNosso.bind(null, prazoId)}>
        <BotaoEnvio className={`${classeBotaoSecundario} ${tamanho}`} textoAguardando="Marcando…">
          É nosso (voltar a pendente)
        </BotaoEnvio>
      </form>
    );
  }
  return null;
}
