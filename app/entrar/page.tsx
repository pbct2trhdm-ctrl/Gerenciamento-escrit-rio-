import Image from "next/image";
import type { Metadata } from "next";
import { entrar } from "@/lib/actions/acesso";
import { lerAcesso } from "@/lib/acesso";
import { classeBotaoPrimario, classeInput, classeLabel } from "@/lib/estilos";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Entrar — Pastana Mota Advocacia" };

const ERROS: Record<string, string> = {
  senha: "Senha incorreta.",
  bloqueado: "Muitas tentativas erradas. Espere 15 minutos e tente de novo.",
};

export default async function EntrarPage({ searchParams }: { searchParams: Promise<{ erro?: string; volta?: string }> }) {
  const { erro, volta } = await searchParams;
  const liberado = !!lerAcesso();

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm rounded-2xl border border-borda-suave bg-superficie p-6 shadow-xs">
        <Image src="/logo.png" alt="Pastana Mota Advocacia" width={1200} height={166} priority className="mx-auto mb-6 h-auto w-56" />
        {liberado ? (
          <form action={entrar} className="space-y-4">
            <input type="hidden" name="volta" value={volta ?? ""} />
            <div>
              <label className={classeLabel} htmlFor="senha">
                Senha do sistema
              </label>
              <input id="senha" name="senha" type="password" required autoFocus autoComplete="current-password" className={classeInput} />
            </div>
            {erro && ERROS[erro] && (
              <p role="alert" className="text-sm text-critico">
                {ERROS[erro]}
              </p>
            )}
            <button className={`${classeBotaoPrimario} w-full`}>Entrar</button>
            <p className="text-xs text-texto-secundario">A sessão vale por 30 dias neste aparelho.</p>
          </form>
        ) : (
          <div className="space-y-2 text-sm">
            <p className="font-semibold">O acesso pela internet ainda não foi liberado.</p>
            <p className="text-texto-secundario">
              No computador do escritório, abra Configurações → Acesso de fora do escritório e defina uma senha.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
