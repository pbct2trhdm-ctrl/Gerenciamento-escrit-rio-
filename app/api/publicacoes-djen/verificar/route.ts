import { verificarEImportarPublicacoes } from "@/lib/publicacoes";
import { verificarDatajud } from "@/lib/datajud";
import { completarEmbargosPendentes } from "@/lib/prazo-publicacao";

/**
 * Endpoint interno chamado periodicamente por um agendador do sistema
 * (launchd/cron — veja scripts/com.pastanamota.publicacoes.plist.example)
 * enquanto o app estiver rodando. A busca em si só age de fato depois do
 * horário configurado e no máximo uma vez por hora; chamadas fora disso são
 * no-ops seguros.
 */
export async function GET(request: Request) {
  const segredo = process.env.PUBLICACOES_CRON_SECRET;
  if (!segredo) {
    return Response.json(
      { erro: "PUBLICACOES_CRON_SECRET não configurado no .env" },
      { status: 500 }
    );
  }

  const autorizacao = request.headers.get("authorization");
  if (autorizacao !== `Bearer ${segredo}`) {
    return Response.json({ erro: "Não autorizado" }, { status: 401 });
  }

  const resumo = await verificarEImportarPublicacoes();
  // Na mesma rotina: andamentos dos processos pelo DataJud (cada processo no máximo 1 vez a cada 20 h).
  const datajud = await verificarDatajud().catch((erro) => ({
    executado: false,
    motivo: erro instanceof Error ? erro.message : "erro desconhecido",
  }));
  // Prazos de recurso gerados antes da regra dos embargos ganham o prazo dos embargos.
  const embargosCompletados = await completarEmbargosPendentes().catch(() => 0);
  return Response.json({ ...resumo, datajud, embargosCompletados });
}
