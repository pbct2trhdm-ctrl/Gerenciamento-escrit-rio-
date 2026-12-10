"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { ResumoAvisos } from "@/lib/avisos";

const AvisosContexto = createContext<ResumoAvisos | null>(null);

/**
 * Contadores do menu e avisos do sino, compartilhados pelo menu lateral e
 * pela barra superior. Relidos a cada troca de tela e a cada 5 minutos (o
 * layout não é redesenhado pelo servidor ao navegar).
 */
export function AvisosProvider({ inicial, children }: { inicial: ResumoAvisos; children: React.ReactNode }) {
  const pathname = usePathname();
  const [avisos, setAvisos] = useState(inicial);

  useEffect(() => {
    let ativo = true;
    const atualizar = () =>
      fetch("/api/avisos", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((dados: ResumoAvisos | null) => ativo && dados && setAvisos(dados))
        .catch(() => {});
    atualizar();
    const intervalo = setInterval(atualizar, 5 * 60 * 1000);
    return () => {
      ativo = false;
      clearInterval(intervalo);
    };
  }, [pathname]);

  return <AvisosContexto.Provider value={avisos}>{children}</AvisosContexto.Provider>;
}

export function useAvisos(): ResumoAvisos {
  const avisos = useContext(AvisosContexto);
  if (!avisos) throw new Error("useAvisos fora do AvisosProvider");
  return avisos;
}
