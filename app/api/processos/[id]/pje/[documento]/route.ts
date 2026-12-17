import { documentoDoPje } from "@/lib/mni-processo";
import { ErroMni } from "@/lib/mni";

/** Documento do processo baixado do PJe pelo MNI (abre no navegador e fica guardado na pasta do processo). */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string; documento: string }> }) {
  const { id, documento } = await params;
  try {
    const { bytes, mimetype, nome } = await documentoDoPje(id, documento);
    // HTML vindo do tribunal é servido como texto, nunca executado dentro do sistema.
    const tipo = mimetype === "text/html" ? "text/plain; charset=utf-8" : mimetype;
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": tipo,
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(nome)}`,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox",
      },
    });
  } catch (erro) {
    const mensagem = erro instanceof ErroMni ? erro.message : "Erro inesperado ao baixar o documento.";
    if (!(erro instanceof ErroMni)) console.error("MNI documento:", erro);
    const escapar = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
    return new Response(
      `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Documento do PJe</title>
<body style="font-family:system-ui,sans-serif;max-width:560px;margin:48px auto;padding:0 16px;color:#13303f;background:#f5f3ef">
<h1 style="font-size:1.3rem">Não foi possível baixar o documento</h1><p>${escapar(mensagem)}</p>
<p><a href="/processos/${encodeURIComponent(id)}/pje" style="color:#1f4b61">Voltar</a></p></body></html>`,
      { status: 502, headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  }
}
