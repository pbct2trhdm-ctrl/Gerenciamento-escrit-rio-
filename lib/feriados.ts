import { prisma } from "@/lib/prisma";
import { isoDia, type FeriadosExtras } from "@/lib/prazos";

/** Feriados locais cadastrados (Configurações → Feriados locais), para a contagem dos prazos. */
export async function carregarFeriadosLocais(): Promise<FeriadosExtras> {
  const feriados = await prisma.feriadoLocal.findMany({ select: { data: true } });
  return new Set(feriados.map((f) => isoDia(f.data)));
}

/**
 * Sugestões para o Pará/Belém. Datas fixas de lei; o calendário oficial do
 * TJPA (portaria anual) pode ter outras suspensões — confira antes de salvar.
 */
export function sugestoesFeriadosPara(ano: number): { data: string; descricao: string; abrangencia: string }[] {
  return [
    { data: `${ano}-01-12`, descricao: "Aniversário de Belém", abrangencia: "Belém" },
    { data: `${ano}-08-15`, descricao: "Adesão do Pará à Independência", abrangencia: "Pará" },
    { data: `${ano}-12-08`, descricao: "Nossa Senhora da Conceição", abrangencia: "Belém" },
  ];
}
