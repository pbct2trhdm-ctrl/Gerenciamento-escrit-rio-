"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import type { Aviso } from "@/lib/avisos";
import { IconeSino } from "@/components/icones";
import { useAbertura } from "@/lib/use-abertura";

const COR_NIVEL: Record<Aviso["nivel"], string> = {
  critico: "bg-critico",
  atencao: "bg-atencao",
  info: "bg-accent",
};

/**
 * Sino com a lista de avisos (prazos atrasados, publicações novas, alvarás
 * sem repasse…). O painel usa posição fixa, calculada a partir do botão,
 * para não ser cortado pelo menu lateral. Vai para o <body> (portal) porque
 * o desfoque da barra do topo prenderia o position: fixed dentro dela.
 */
export function SinoAvisos({ avisos, claro = false }: { avisos: Aviso[]; claro?: boolean }) {
  const [aberto, setAberto] = useState(false);
  const painel = useAbertura(aberto, 140);
  const botao = useRef<HTMLButtonElement>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const [posicao, setPosicao] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const id = useId();
  const urgentes = avisos.filter((a) => a.nivel !== "info").length;

  useEffect(() => {
    if (!aberto) return;
    function posicionar() {
      const r = botao.current!.getBoundingClientRect();
      const largura = Math.min(352, window.innerWidth - 16);
      setPosicao({ top: r.bottom + 8, left: Math.max(8, Math.min(r.left, window.innerWidth - largura - 8)) });
    }
    posicionar();
    window.addEventListener("resize", posicionar);
    function fechar(e: MouseEvent | KeyboardEvent) {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !caixa.current?.contains(e.target as Node) && !botao.current?.contains(e.target as Node)) {
        setAberto(false);
      }
    }
    document.addEventListener("click", fechar);
    document.addEventListener("keydown", fechar);
    return () => {
      document.removeEventListener("click", fechar);
      document.removeEventListener("keydown", fechar);
      window.removeEventListener("resize", posicionar);
    };
  }, [aberto]);

  return (
    <>
      <button
        ref={botao}
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-label={urgentes ? `Avisos: ${urgentes} pedem atenção` : "Avisos"}
        aria-expanded={aberto}
        aria-controls={id}
        className={`relative grid h-10 w-10 shrink-0 place-items-center rounded-full transition-colors ${
          claro ? "text-white hover:bg-white/10 focus-visible:outline-white" : "border border-borda-suave bg-superficie text-texto-principal shadow-xs hover:bg-slate-50"
        } ${aberto ? (claro ? "bg-white/10" : "bg-slate-100") : ""}`}
      >
        <IconeSino className="h-5 w-5" />
        {urgentes > 0 && (
          <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-critico px-1 text-[10px] font-bold leading-none text-white ring-2 ring-superficie">
            {urgentes}
          </span>
        )}
      </button>
      {painel.montado &&
        createPortal(
          <div
            ref={caixa}
            id={id}
            style={{ top: posicao.top, left: posicao.left, transformOrigin: "top left" }}
            className={`fixed z-[60] w-[min(22rem,calc(100vw-1rem))] overflow-hidden rounded-2xl border border-borda-suave bg-superficie text-texto-principal shadow-xl shadow-slate-900/15 ${
              painel.fechando ? "animar-sumir" : "animar-surgir"
            }`}
          >
            <p className="border-b border-slate-100 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-texto-secundario">
              Avisos
            </p>
            {avisos.length === 0 ? (
              <p className="px-4 py-4 text-sm text-texto-secundario">Tudo em dia. Nenhum aviso agora.</p>
            ) : (
              <ul className="max-h-[60vh] divide-y divide-slate-100 overflow-y-auto">
                {avisos.map((aviso) => (
                  <li key={aviso.chave}>
                    <Link href={aviso.href} onClick={() => setAberto(false)} className="flex gap-3 px-4 py-3 hover:bg-fundo">
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${COR_NIVEL[aviso.nivel]}`} aria-hidden="true" />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">{aviso.titulo}</span>
                        {aviso.detalhe && <span className="block truncate text-xs text-texto-secundario">{aviso.detalhe}</span>}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
