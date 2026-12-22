import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESSAO, lerAcesso, pedidoLocal, sessaoValida } from "@/lib/acesso";

/**
 * Porta de entrada do sistema. No computador do escritório e na rede local,
 * abre direto. Pela internet (Cloudflare Tunnel), exige a senha definida em
 * Configurações → Acesso de fora do escritório.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const cabecalhos = new Headers(request.headers);
  // Só o proxy marca a tela de login; nunca aceita a marca vinda de fora.
  cabecalhos.delete("x-tela-entrar");

  if (pathname === "/entrar") {
    cabecalhos.set("x-tela-entrar", "1");
    return NextResponse.next({ request: { headers: cabecalhos } });
  }

  if (pedidoLocal(request.headers) || sessaoValida(request.cookies.get(COOKIE_SESSAO)?.value)) {
    return NextResponse.next({ request: { headers: cabecalhos } });
  }

  if (pathname.startsWith("/api/")) {
    return Response.json({ erro: "Entre no sistema para continuar." }, { status: 401 });
  }
  const destino = new URL("/entrar", request.url);
  if (lerAcesso() && pathname !== "/") destino.searchParams.set("volta", `${pathname}${search}`);
  return NextResponse.redirect(destino);
}

export const config = {
  matcher: [
    // Tudo, menos arquivos estáticos, as duas rotinas internas (que têm senha própria no cabeçalho)
    // e o conector dos assistentes de IA (a chave no endereço é a senha dele).
    "/((?!_next/static|_next/image|favicon\\.ico|icon\\.png|apple-icon\\.png|logo.*\\.png|api/notificacoes/verificar|api/publicacoes-djen/verificar|api/mcp/).*)",
  ],
};
