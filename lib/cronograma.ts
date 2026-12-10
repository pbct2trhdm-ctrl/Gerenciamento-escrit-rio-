import { prisma } from "@/lib/prisma";

/**
 * Cronograma previsto do processo: etapas típicas com duração em dias
 * corridos. Cada etapa termina `duracaoDias` depois do fim da anterior (ou do
 * início dela, se for paralela). Etapa concluída vale pela data em que
 * aconteceu; previsão ajustada à mão vale no lugar da calculada — e as
 * seguintes andam junto.
 *
 * Modelos e regra de encadeamento adaptados do Rito
 * (github.com/matheusmongarde/rito, api/src/cronograma.js — licença MIT,
 * © 2026 Matheus Bueno Mongarde e contribuidores do Rito). As durações são
 * médias de referência, não garantia.
 */

export type ModeloCronograma = { id: string; nome: string; etapas: [string, number, boolean?][] };

export const MODELOS_CRONOGRAMA: ModeloCronograma[] = [
  {
    id: "civel",
    nome: "Cível (procedimento comum)",
    etapas: [["Petição inicial protocolada", 0], ["Citação do réu", 45], ["Contestação", 15], ["Réplica", 15],
      ["Saneamento e provas", 60], ["Audiência de instrução", 90], ["Alegações finais", 15], ["Sentença", 90], ["Prazo de recurso", 15]],
  },
  {
    id: "juizado",
    nome: "Juizado Especial Cível",
    etapas: [["Petição inicial protocolada", 0], ["Audiência de conciliação", 45], ["Audiência de instrução e julgamento", 60],
      ["Sentença", 45], ["Recurso inominado", 10]],
  },
  {
    id: "trabalhista",
    nome: "Trabalhista (rito ordinário)",
    etapas: [["Reclamação distribuída", 0], ["Audiência inicial", 30], ["Perícia", 60], ["Audiência de instrução", 60],
      ["Razões finais", 10], ["Sentença", 45], ["Recurso ordinário", 8]],
  },
  {
    id: "familia",
    nome: "Família (divórcio, guarda, alimentos)",
    etapas: [["Petição inicial protocolada", 0], ["Audiência de mediação", 60], ["Contestação", 15], ["Estudo psicossocial", 60, true],
      ["Audiência de instrução", 60], ["Sentença", 60]],
  },
  {
    id: "inss",
    nome: "Previdenciário (INSS administrativo)",
    etapas: [["Requerimento no INSS", 0], ["Cumprir exigências", 30], ["Perícia médica", 45], ["Decisão do INSS", 45], ["Recurso à Junta", 30]],
  },
];

const UM_DIA = 86_400_000;
const somar = (d: Date, dias: number) => new Date(d.getTime() + dias * UM_DIA);

type EtapaBanco = {
  id: string;
  ordem: number;
  nome: string;
  duracaoDias: number;
  paralela: boolean;
  previstaFixada: Date | null;
  dataRealizada: Date | null;
  dataPrometida: Date | null;
};

export type EtapaCalculada = EtapaBanco & {
  inicioPrevisto: Date;
  /** Data em que deve terminar (a fixada, a calculada ou a realizada). */
  prevista: Date;
  situacao: "concluida" | "atrasada" | "atual" | "futura";
};

/** Calcula as datas de cada etapa a partir da primeira (data de início do cronograma). */
export function calcularCronograma(etapas: EtapaBanco[], hoje: Date): EtapaCalculada[] {
  const ordenadas = [...etapas].sort((a, b) => a.ordem - b.ordem);
  const inicio = ordenadas[0]?.previstaFixada ?? ordenadas[0]?.dataRealizada ?? hoje;
  let fimAnterior = inicio;
  let inicioAnterior = inicio;
  let atualMarcada = false;
  return ordenadas.map((e, i) => {
    const comeco = e.paralela && i > 0 ? inicioAnterior : fimAnterior;
    const calculada = somar(comeco, e.duracaoDias);
    const prevista = e.dataRealizada ?? (e.previstaFixada && e.previstaFixada >= comeco ? e.previstaFixada : calculada);
    let situacao: EtapaCalculada["situacao"] = "futura";
    if (e.dataRealizada) situacao = "concluida";
    else if (prevista < hoje) situacao = "atrasada";
    else if (!atualMarcada) {
      situacao = "atual";
      atualMarcada = true;
    }
    inicioAnterior = comeco;
    // Etapa atrasada ainda não aconteceu: as seguintes contam a partir de hoje.
    fimAnterior = !e.dataRealizada && prevista < hoje ? hoje : prevista;
    return { ...e, inicioPrevisto: comeco, prevista, situacao };
  });
}

export async function cronogramaDoProcesso(processoId: string, hoje: Date) {
  const etapas = await prisma.etapaCronograma.findMany({ where: { processoId }, orderBy: { ordem: "asc" } });
  return calcularCronograma(etapas, hoje);
}
