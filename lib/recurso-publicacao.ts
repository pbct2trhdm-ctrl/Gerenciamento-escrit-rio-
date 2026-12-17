import type { TipoContagem } from "@/lib/prazos";

/**
 * Prazo de recurso a partir do TIPO da decisão publicada. Sentenças e acórdãos
 * quase nunca escrevem "no prazo de N dias" — o prazo vem da lei —, então a
 * leitura de "prazo de N dias" não os pegava. Aqui se reconhece a decisão pelo
 * dispositivo ("julgo procedente", "extingo o processo", "acordam") e se aplica
 * o prazo legal do recurso cabível, conforme a área e o juízo do processo.
 *
 * Em toda decisão (inclusive interlocutória) entra também o prazo dos embargos
 * de declaração, que vence antes do recurso. Na interlocutória não se cria o
 * agravo: ele só cabe nas hipóteses do CPC, art. 1.015 — o advogado decide.
 */

export type DecisaoRecorrivel = "sentenca" | "acordao" | "monocratica" | "interlocutoria";

export type PrazoRecurso = {
  decisao: DecisaoRecorrivel;
  recurso: string;
  dias: number;
  contagem: TipoContagem;
  fundamento: string;
  embargos: string;
};

/** Embargos de declaração: cabem contra qualquer decisão judicial (CPC, art. 1.022). */
export type PrazoEmbargos = { dias: number; contagem: TipoContagem; fundamento: string };

export type PrazosDaDecisao = {
  decisao: DecisaoRecorrivel;
  embargos: PrazoEmbargos;
  /** Recurso principal; nulo na interlocutória (agravo só nas hipóteses do CPC, art. 1.015). */
  recurso: PrazoRecurso | null;
};

export type ContextoProcesso = {
  area: string;
  jurisdicao: string | null;
};

const SENTENCA = [
  /\bjulg(?:o|ou|ar)\s+(?:totalmente\s+|integralmente\s+|parcialmente\s+)?(?:im)?procedente/,
  /\bjulg(?:o|ou)\s+(?:improcedentes?|procedentes?|extint[oa])/,
  /\b(?:extingo|declaro\s+extint[oa])\s+(?:o\s+(?:processo|feito)|a\s+(?:acao|execucao|punibilidade))/,
  /\bresolv(?:o|endo)\s+o\s+merito\b/,
  /\bsem\s+(?:resolucao|julgamento)\s+(?:do|de)\s+merito\b/,
  /\babsolv(?:o|er)\s+(?:o|a|os|as)\s+(?:reu|re|reus|acusad)/,
  /\bcondeno\s+(?:o|a|os|as)\s+(?:reu|re|reus|acusad)[a-z]*\b.{0,120}\bpena\b/,
  /\bjulgo\s+(?:procedente|improcedente)\s+a\s+(?:denuncia|pretensao\s+punitiva)/,
];

const ACORDAO = [/\bacordam\b/, /\bacordao\b.{0,400}\bpor\s+(?:unanimidade|maioria)\b/, /\bementa\b.{0,1500}\bpor\s+(?:unanimidade|maioria)\b/];

const MONOCRATICA = [/\bdecisao\s+monocratica\b/, /\bnego\s+(?:provimento|seguimento)\b/, /\bdou\s+(?:parcial\s+)?provimento\b/, /\bnao\s+conheco\s+do\s+recurso\b/];

/** Decisão interlocutória: o juiz decide algo (não é mero despacho de expediente). */
const INTERLOCUTORIA = [
  /^\s*decisao\b/,
  /\bdecisao\s+interlocutoria\b/,
  /\b(?:defiro|indefiro)\s+(?:o|a|os|as)\s+(?:(?:pedido|requerimento)(?!s?\s+de\s+(?:vista|prazo|dilacao|juntada|habilitacao|carga|desarquivamento|copia))|tutela|liminar|medida|gratuidade|justica\s+gratuita|penhora|bloqueio|antecipacao|desconsideracao)/,
  /\b(?:concedo|nego|revogo|mantenho)\s+(?:a|o)\s+(?:tutela|liminar|medida|antecipacao)/,
  /\b(?:rejeito|acolho)\s+(?:a|o|os|as)\s+(?:impugnacao|excecao|preliminar|embargos)/,
  /\bdeclaro\s+(?:saneado|a\s+incompetencia|a\s+nulidade)/,
  /\b(?:recebo|nao\s+recebo)\s+(?:a|o)\s+(?:denuncia|queixa)/,
];

/** Textos que só CITAM a decisão (cumprimento, trânsito em julgado, baixa) — não a publicam. */
const SO_CITACAO = [
  /\bcertifico\b.{0,80}\btransit(?:o|ou)\s+em\s+julgado\b/,
  /\bcumpra-se\s+o\s+(?:v\.?\s+)?acordao\b/,
  /\bbaixa\s+dos\s+autos\b/,
  /\bretorno\s+dos\s+autos\b/,
];

export function tipoDeDecisao(textoNormalizado: string): DecisaoRecorrivel | null {
  const t = textoNormalizado;
  const ehAcordao = ACORDAO.some((re) => re.test(t));
  const ehSentenca = SENTENCA.some((re) => re.test(t));
  const ehMonocratica = !ehAcordao && MONOCRATICA.some((re) => re.test(t)) && /\b(relator|relatora|desembargador|desembargadora|ministro|ministra)\b/.test(t);
  const ehInterlocutoria = INTERLOCUTORIA.some((re) => re.test(t));
  if (!ehAcordao && !ehSentenca && !ehMonocratica && !ehInterlocutoria) return null;
  if (SO_CITACAO.some((re) => re.test(t)) && !/\b(?:julgo|extingo|acordam|condeno|absolvo|defiro|indefiro)\b/.test(t)) return null;
  if (ehAcordao) return "acordao";
  if (ehMonocratica) return "monocratica";
  if (ehSentenca) return "sentenca";
  return "interlocutoria";
}

function recursoCabivel(decisao: Exclude<DecisaoRecorrivel, "interlocutoria">, processo: ContextoProcesso): PrazoRecurso {
  const juizado = processo.jurisdicao === "JUIZADO_ESPECIAL";

  if (processo.area === "PENAL") {
    if (decisao === "sentenca") {
      return juizado
        ? { decisao, recurso: "Apelação (Juizado Especial Criminal)", dias: 10, contagem: "DIAS_CORRIDOS", fundamento: "Lei 9.099/95, art. 82, § 1º", embargos: "Embargos de declaração: 5 dias (Lei 9.099/95, art. 83, § 1º)." }
        : { decisao, recurso: "Apelação criminal (interposição)", dias: 5, contagem: "DIAS_CORRIDOS", fundamento: "CPP, art. 593; razões em 8 dias (art. 600)", embargos: "Embargos de declaração: 2 dias (CPP, art. 382)." };
    }
    return { decisao, recurso: decisao === "acordao" ? "Recurso especial / extraordinário" : "Agravo regimental", dias: decisao === "acordao" ? 15 : 5, contagem: "DIAS_CORRIDOS", fundamento: decisao === "acordao" ? "CPP, art. 638; CPC, art. 1.003, § 5º (prazo corrido no processo penal)" : "Regimento interno do tribunal — confira", embargos: "Embargos de declaração: 2 dias (CPP, art. 619)." };
  }

  if (processo.area === "TRABALHISTA") {
    return {
      decisao,
      recurso: decisao === "sentenca" ? "Recurso ordinário" : decisao === "acordao" ? "Recurso de revista" : "Agravo interno",
      dias: 8,
      contagem: "DIAS_UTEIS",
      fundamento: decisao === "sentenca" ? "CLT, arts. 775 e 895" : decisao === "acordao" ? "CLT, arts. 775 e 896" : "CLT, art. 775; regimento interno",
      embargos: "Embargos de declaração: 5 dias (CLT, art. 897-A).",
    };
  }

  if (processo.area === "ELEITORAL") {
    return { decisao, recurso: "Recurso eleitoral", dias: 3, contagem: "DIAS_CORRIDOS", fundamento: "Código Eleitoral, art. 258", embargos: "Embargos de declaração: 3 dias (Código Eleitoral, art. 275)." };
  }

  if (juizado) {
    return decisao === "sentenca"
      ? { decisao, recurso: "Recurso inominado", dias: 10, contagem: "DIAS_UTEIS", fundamento: "Lei 9.099/95, arts. 12-A e 42", embargos: "Embargos de declaração: 5 dias (Lei 9.099/95, art. 49)." }
      : { decisao, recurso: decisao === "acordao" ? "Recurso extraordinário / pedido de uniformização" : "Agravo interno", dias: 15, contagem: "DIAS_UTEIS", fundamento: decisao === "acordao" ? "CPC, art. 1.003, § 5º; Lei 10.259/01, art. 14 / Lei 12.153/09, art. 18 — confira o cabimento" : "CPC, art. 1.021", embargos: "Embargos de declaração: 5 dias (Lei 9.099/95, art. 49)." };
  }

  return {
    decisao,
    recurso: decisao === "sentenca" ? "Apelação" : decisao === "acordao" ? "Recurso especial / extraordinário" : "Agravo interno",
    dias: 15,
    contagem: "DIAS_UTEIS",
    fundamento: decisao === "sentenca" ? "CPC, arts. 1.003, § 5º, e 1.009" : decisao === "acordao" ? "CPC, arts. 1.003, § 5º, 1.029 e seguintes" : "CPC, arts. 1.003, § 5º, e 1.021",
    embargos: "Embargos de declaração: 5 dias (CPC, art. 1.023).",
  };
}

/** Prazo dos embargos de declaração conforme a área e o juízo. */
export function prazoDeEmbargos(processo: ContextoProcesso): PrazoEmbargos {
  const juizado = processo.jurisdicao === "JUIZADO_ESPECIAL";
  if (processo.area === "PENAL") {
    return juizado
      ? { dias: 5, contagem: "DIAS_CORRIDOS", fundamento: "Lei 9.099/95, art. 83, § 1º" }
      : { dias: 2, contagem: "DIAS_CORRIDOS", fundamento: "CPP, arts. 382 e 619" };
  }
  if (processo.area === "TRABALHISTA") return { dias: 5, contagem: "DIAS_UTEIS", fundamento: "CLT, art. 897-A" };
  if (processo.area === "ELEITORAL") return { dias: 3, contagem: "DIAS_CORRIDOS", fundamento: "Código Eleitoral, art. 275, § 1º" };
  if (juizado) return { dias: 5, contagem: "DIAS_UTEIS", fundamento: "Lei 9.099/95, art. 49" };
  return { dias: 5, contagem: "DIAS_UTEIS", fundamento: "CPC, art. 1.023" };
}

/** Embargos de declaração e recurso cabível contra a decisão publicada (ou null, se não for decisão). */
export function prazosDaDecisao(textoNormalizado: string, processo: ContextoProcesso): PrazosDaDecisao | null {
  const decisao = tipoDeDecisao(textoNormalizado);
  if (!decisao) return null;
  return {
    decisao,
    embargos: prazoDeEmbargos(processo),
    recurso: decisao === "interlocutoria" ? null : recursoCabivel(decisao, processo),
  };
}
