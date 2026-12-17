import type { DecisaoRecorrivel } from "@/lib/recurso-publicacao";

/**
 * Acervo de decisões: o resultado (dispositivo) de cada decisão já recebida,
 * para pesquisar como o juízo costuma decidir. Ideia adaptada do Rito
 * (https://github.com/matheusmongarde/rito, licença MIT).
 *
 * Todas as funções recebem o texto já normalizado (sem acento, minúsculo).
 */

export type ResultadoDecisao =
  | "procedente"
  | "parcialmente_procedente"
  | "improcedente"
  | "extinto_sem_merito"
  | "homologado"
  | "provido"
  | "parcialmente_provido"
  | "desprovido"
  | "nao_conhecido"
  | "condenacao"
  | "absolvicao"
  | "deferido"
  | "parcialmente_deferido"
  | "indeferido";

export const LABEL_RESULTADO: Record<ResultadoDecisao, string> = {
  procedente: "Procedente",
  parcialmente_procedente: "Parcialmente procedente",
  improcedente: "Improcedente",
  extinto_sem_merito: "Extinto sem mérito",
  homologado: "Homologado (acordo/desistência)",
  provido: "Recurso provido",
  parcialmente_provido: "Recurso parcialmente provido",
  desprovido: "Recurso desprovido",
  nao_conhecido: "Recurso não conhecido",
  condenacao: "Condenação",
  absolvicao: "Absolvição",
  deferido: "Deferido",
  parcialmente_deferido: "Deferido em parte",
  indeferido: "Indeferido",
};

export const RESULTADOS = Object.keys(LABEL_RESULTADO) as ResultadoDecisao[];

export const LABEL_TIPO_DECISAO: Record<DecisaoRecorrivel, string> = {
  sentenca: "Sentença",
  acordao: "Acórdão",
  monocratica: "Decisão monocrática",
  interlocutoria: "Decisão interlocutória",
};

/** Ordem importa: o mais específico primeiro ("parcialmente procedente" antes de "procedente"). */
const REGRAS: [ResultadoDecisao, RegExp][] = [
  ["nao_conhecido", /\bnao\s+(?:conheco|conhecer|conheceram|se\s+conhece)\s+d[oa]s?\s+(?:recurso|apelo|agravo|embargos|apelacao)/],
  ["parcialmente_provido", /\b(?:dou|dar|deram|da-se|dando)\s+parcial\s+provimento\b|\bparcialmente\s+provid[oa]\b/],
  ["provido", /\b(?:dou|dar|deram|da-se|dando)\s+provimento\b|\b(?:recurso|apelacao|agravo)\s+provid[oa]\b/],
  ["desprovido", /\b(?:nego|negar|negaram|nega-se|negando)\s+(?:provimento|seguimento)\b|\b(?:recurso|apelacao|agravo)\s+(?:des|im|nao\s+)provid[oa]\b/],
  ["parcialmente_procedente", /\bjulg(?:o|ou|ar)\s+parcialmente\s+procedentes?\b|\bprocedentes?\s+em\s+parte\b/],
  ["improcedente", /\bjulg(?:o|ou|ar)\s+(?:totalmente\s+|integralmente\s+)?improcedentes?\b/],
  ["procedente", /\bjulg(?:o|ou|ar)\s+(?:totalmente\s+|integralmente\s+)?procedentes?\b/],
  ["homologado", /\bhomologo\b.{0,80}\b(?:acordo|transacao|desistencia|renuncia|calculos)\b/],
  ["extinto_sem_merito", /\bsem\s+(?:resolucao|julgamento)\s+(?:do|de)\s+merito\b|\bart\.?\s*485\b/],
  ["absolvicao", /\babsolv(?:o|er)\b/],
  ["condenacao", /\bcondeno\s+(?:o|a|os|as)\s+(?:reu|re|reus|acusad)/],
  ["parcialmente_deferido", /\bdefiro\s+(?:em\s+parte|parcialmente)\b/],
  ["indeferido", /\bindefiro\b/],
  ["deferido", /\bdefiro\b|\bconcedo\s+(?:a|o)\s+(?:tutela|liminar|medida|antecipacao)/],
];

export function resultadoDaDecisao(textoNormalizado: string): ResultadoDecisao | null {
  // Procura primeiro no dispositivo, onde o resultado de fato está; senão no texto todo.
  const dispositivo = trechoDoDispositivo(textoNormalizado);
  for (const alvo of dispositivo ? [dispositivo, textoNormalizado] : [textoNormalizado]) {
    for (const [resultado, re] of REGRAS) if (re.test(alvo)) return resultado;
  }
  return null;
}

const INICIO_DISPOSITIVO =
  /\b(?:ante\s+o\s+exposto|diante\s+do\s+exposto|pelo\s+exposto|isto\s+posto|em\s+face\s+do\s+exposto|posto\s+isso|do\s+exposto|dispositivo|acordam|decido|ante\s+o\s+que\s+foi\s+exposto)\b/g;

/** Trecho a partir do último "Ante o exposto" / "Acordam" etc. (ou nulo se não houver). */
export function trechoDoDispositivo(textoNormalizado: string): string | null {
  let ultimo = -1;
  for (const m of textoNormalizado.matchAll(INICIO_DISPOSITIVO)) ultimo = m.index ?? ultimo;
  return ultimo >= 0 ? textoNormalizado.slice(ultimo) : null;
}

/** Posição do dispositivo no texto ORIGINAL (a normalização mantém o tamanho quase igual). */
export function resumoDoDispositivo(textoOriginal: string, textoNormalizado: string, tamanho = 420): string {
  const original = textoOriginal.normalize("NFC").replace(/\s+/g, " ");
  let ultimo = -1;
  for (const m of textoNormalizado.matchAll(INICIO_DISPOSITIVO)) ultimo = m.index ?? ultimo;
  if (ultimo < 0) return original.length > tamanho ? `${original.slice(0, tamanho)}…` : original;
  // Sem acentos combinados (NFC) e com os espaços colapsados, o índice no texto
  // normalizado é o mesmo do original.
  const inicio = Math.max(0, Math.min(ultimo, original.length - 1));
  const trecho = original.slice(inicio, inicio + tamanho);
  return `${inicio > 0 ? "… " : ""}${trecho}${inicio + tamanho < original.length ? "…" : ""}`;
}

/** Resultado favorável ao cliente? Só quando dá para dizer com segurança (polo conhecido). */
export function favoravelAoCliente(resultado: ResultadoDecisao | null, polo: string | null): boolean | null {
  if (!resultado || !polo) return null;
  const autor = polo === "ATIVO";
  switch (resultado) {
    case "procedente":
      return autor;
    case "improcedente":
      return !autor;
    case "absolvicao":
      return !autor;
    case "condenacao":
      return autor;
    default:
      return null;
  }
}
