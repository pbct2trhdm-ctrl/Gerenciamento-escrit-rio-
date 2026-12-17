import { obterCertidao } from "@/lib/certidao";

/** Certidão oficial do DJEN (PDF) da publicação — baixada na primeira vez e guardada. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const { bytes, nome } = await obterCertidao(id);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(nome)}`,
      },
    });
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : "Erro desconhecido.";
    const escapar = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
    return new Response(
      `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Certidão do DJEN</title>
<body style="font-family:system-ui,sans-serif;max-width:560px;margin:48px auto;padding:0 16px;color:#13303f;background:#f5f3ef">
<h1 style="font-size:1.3rem">Não foi possível obter a certidão</h1><p>${escapar(mensagem)}</p>
<p><a href="/publicacoes/${encodeURIComponent(id)}" style="color:#1f4b61">Voltar à publicação</a></p></body></html>`,
      { status: 502, headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  }
}
