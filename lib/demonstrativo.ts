import { lerValorEmReais, formatarMoeda } from "@/lib/formatacao";

/**
 * Demonstrativo de pedido administrativo colado de planilha: algumas linhas
 * "chave;valor" (cliente, cpf, total_pedido…) e depois uma tabela com
 * cabeçalho (competencia;…;valor_pedido;risco_prescricao). Separadores
 * aceitos: ponto e vírgula ou tabulação (colado do Excel).
 */

export type LinhaDemonstrativo = {
  competencia: string;
  valorPedido: number | null;
  riscoPrescricao: boolean;
  colunas: Record<string, string>;
};

export type Demonstrativo = {
  dados: Record<string, string>;
  cabecalho: string[];
  linhas: LinhaDemonstrativo[];
};

/** "Valor Pedido" / "valor_pedido" / "Competência" → "valor_pedido" / "competencia". */
export function chaveNormalizada(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

const SIM = new Set(["sim", "s", "x", "true", "1", "yes"]);

export function lerDemonstrativo(texto: string): Demonstrativo {
  const dados: Record<string, string> = {};
  let cabecalho: string[] = [];
  const linhas: LinhaDemonstrativo[] = [];

  for (const bruta of texto.split(/\r?\n/)) {
    if (!bruta.trim()) continue;
    const campos = bruta.split(/[;\t]/).map((c) => c.trim());
    if (cabecalho.length === 0) {
      if (campos.length >= 3) {
        cabecalho = campos.map(chaveNormalizada);
      } else if (campos.length === 2 && campos[0]) {
        dados[chaveNormalizada(campos[0])] = campos[1];
      }
      continue;
    }
    if (campos.length < 2 || campos.every((c) => !c)) continue;
    const colunas: Record<string, string> = {};
    cabecalho.forEach((chave, i) => (colunas[chave] = campos[i] ?? ""));
    const competencia = colunas.competencia ?? campos[0];
    const valorTexto = colunas.valor_pedido ?? colunas.valor ?? colunas.valor_restituir ?? "";
    const risco = colunas.risco_prescricao ?? colunas.prescricao ?? "";
    linhas.push({
      competencia,
      valorPedido: lerValorEmReais(valorTexto),
      riscoPrescricao: SIM.has(chaveNormalizada(risco)),
      colunas,
    });
  }
  return { dados, cabecalho, linhas };
}

const PALAVRAS: Record<string, string> = {
  nit: "NIT",
  cnpj: "CNPJ",
  cpf: "CPF",
  inss: "INSS",
  cameta: "Cametá",
  mocajuba: "Mocajuba",
  remuneracao: "remuneração",
  contribuicao: "contribuição",
  prescricao: "prescrição",
  credito: "crédito",
  competencia: "competência",
  numero: "número",
  restituicao: "restituição",
};

/** "nit_cameta" → "NIT Cametá"; "total_sem_risco_prescricao" → "Total sem risco de prescrição". */
export function rotuloCampo(chave: string): string {
  const texto = chave
    .replace(/risco_prescricao/, "risco_de_prescricao")
    .replace(/^13_salario$/, "13º salário")
    .split("_")
    .map((p) => PALAVRAS[p] ?? p)
    .join(" ");
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** "2021-11" → "11/2021"; "2021-13" → "13º/2021". */
export function formatarCompetenciaPedido(competencia: string): string {
  const m = competencia.match(/^(\d{4})-(\d{1,2})$/);
  if (!m) return competencia;
  return m[2] === "13" ? `13º/${m[1]}` : `${m[2].padStart(2, "0")}/${m[1]}`;
}

/** Mostra um campo do demonstrativo: números viram reais, exceto códigos (NIT, CNPJ, CPF…). */
export function exibirValorCampo(chave: string, valor: string): string {
  if (chave === "tipo" && valor === "13_salario") return "13º salário";
  if (/^(competencia|nit|cnpj|cpf|protocolo|numero)/.test(chave)) return valor;
  if (/^-?\d+([.,]\d{1,2})?$/.test(valor.trim())) {
    const numero = lerValorEmReais(valor);
    if (numero != null) return formatarMoeda(numero);
  }
  if (chave.includes("risco") || chave.includes("prescricao")) {
    const v = chaveNormalizada(valor);
    if (v === "sim") return "Sim";
    if (v === "nao") return "Não";
  }
  return valor;
}

/**
 * Data estimada em que o direito à restituição da competência prescreve:
 * 5 anos do recolhimento (CTN art. 168, I; LC 118/2005, art. 3º), supondo o
 * recolhimento no vencimento — dia 20 do mês seguinte (Lei 8.212/91, art. 30,
 * I, "b"), antecipado se cair em fim de semana; o 13º vence em 20 de dezembro.
 * É estimativa: a data real é a do pagamento da guia.
 */
export function prescricaoEstimada(competencia: string): Date | null {
  const m = competencia.match(/^(\d{4})-(\d{1,2})$/);
  if (!m) return null;
  const ano = Number(m[1]);
  const mes = Number(m[2]);
  if (mes < 1 || mes > 13) return null;
  const venc = mes === 13 ? new Date(Date.UTC(ano, 11, 20)) : new Date(Date.UTC(ano, mes, 20));
  while (venc.getUTCDay() === 0 || venc.getUTCDay() === 6) venc.setUTCDate(venc.getUTCDate() - 1);
  return new Date(Date.UTC(venc.getUTCFullYear() + 5, venc.getUTCMonth(), venc.getUTCDate()));
}

/** Situação de prescrição das competências de um pedido ainda não protocolado. */
export function situacaoPrescricao(
  competencias: { competencia: string; valorPedido: number | null }[],
  hoje: Date
) {
  const datadas = competencias
    .map((c) => ({ ...c, limite: prescricaoEstimada(c.competencia) }))
    .filter((c): c is typeof c & { limite: Date } => c.limite !== null);
  const prescritas = datadas.filter((c) => c.limite.getTime() < hoje.getTime());
  const futuras = datadas.filter((c) => c.limite.getTime() >= hoje.getTime());
  const proximoLimite = futuras.length ? new Date(Math.min(...futuras.map((c) => c.limite.getTime()))) : null;
  const venceNoProximo = proximoLimite ? futuras.filter((c) => c.limite.getTime() === proximoLimite.getTime()) : [];
  const soma = (l: { valorPedido: number | null }[]) => l.reduce((a, c) => a + (c.valorPedido ?? 0), 0);
  return {
    prescritas,
    valorPrescrito: soma(prescritas),
    proximoLimite,
    venceNoProximo,
    valorProximo: soma(venceNoProximo),
  };
}

/* ───────────── Período de um requerimento (competência inicial e final) ───────────── */

export type Periodo = { inicio: string; fim: string };

/** "2021-11" → 202111; o 13º ("2021-13") fica depois de dezembro. */
export function chaveCompetencia(competencia: string): number | null {
  const m = competencia.match(/^(\d{4})-(\d{1,2})$/);
  if (!m) return null;
  const mes = Number(m[2]);
  return mes >= 1 && mes <= 13 ? Number(m[1]) * 100 + mes : null;
}

const MESES: Record<string, number> = {
  jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12,
};

function comp(ano: number, mes: number): string {
  return `${ano}-${String(mes).padStart(2, "0")}`;
}

/**
 * Acha as competências citadas num texto: "11/2021", "13º/2021", "13º salário de 2021",
 * "nov/2021", "novembro de 2021", "2021-11" (não pega números de protocolo).
 * Devolve na ordem em que aparecem, com a posição de cada uma.
 */
function competenciasNoTexto(texto: string): { comp: string; pos: number; fimPos: number }[] {
  const t = texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const achados: { comp: string; pos: number; fimPos: number }[] = [];
  const padroes: [RegExp, (m: RegExpMatchArray) => string | null][] = [
    // 13º salário / décimo terceiro de 2021, 13º/2021, 13o 2021
    [/(?:13\s*[ºo°]?\s*(?:salario)?|decimo\s+terceiro(?:\s+salario)?)\s*(?:\/|de|-)?\s*((?:19|20)\d{2})(?!\d)/g, (m) => comp(Number(m[1]), 13)],
    // nov/2021, novembro de 2021
    [/\b(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*\.?\s*(?:\/|de|-)?\s*((?:19|20)\d{2})(?!\d)/g, (m) => comp(Number(m[2]), MESES[m[1]])],
    // 11/2021
    [/(?<![\d./])(\d{1,2})\s*\/\s*((?:19|20)\d{2})(?![\d/-])/g, (m) => (Number(m[1]) >= 1 && Number(m[1]) <= 13 ? comp(Number(m[2]), Number(m[1])) : null)],
    // 2021-11
    [/(?<![\d./-])((?:19|20)\d{2})-(\d{2})(?![\d/-])/g, (m) => (Number(m[2]) >= 1 && Number(m[2]) <= 13 ? comp(Number(m[1]), Number(m[2])) : null)],
  ];
  const ocupado: [number, number][] = [];
  for (const [re, converter] of padroes) {
    for (const m of t.matchAll(re)) {
      const ini = m.index ?? 0;
      const fim = ini + m[0].length;
      if (ocupado.some(([a, b]) => ini < b && fim > a)) continue;
      const c = converter(m);
      if (!c) continue;
      ocupado.push([ini, fim]);
      achados.push({ comp: c, pos: ini, fimPos: fim });
    }
  }
  return achados.sort((a, b) => a.pos - b.pos);
}

/**
 * Período citado num texto livre (resumo, observações): uma competência
 * ("11/2021"), um intervalo ("01/2022 a 12/2022") ou um ano inteiro
 * ("exercício 2022", "ano de 2022" → 01/2022 a 13º/2022). Vários avulsos → do
 * menor ao maior.
 */
export function detectarPeriodo(texto: string | null | undefined): Periodo | null {
  if (!texto) return null;
  const achados = competenciasNoTexto(texto);
  if (achados.length === 0) {
    const ano = texto
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .match(/\b(?:ano(?:\s+de)?|exercicio|ano-calendario|ano calendario)\s+((?:19|20)\d{2})\b/);
    return ano ? { inicio: comp(Number(ano[1]), 1), fim: comp(Number(ano[1]), 13) } : null;
  }
  const chaves = achados.map((a) => chaveCompetencia(a.comp)!);
  const min = achados[chaves.indexOf(Math.min(...chaves))].comp;
  const max = achados[chaves.indexOf(Math.max(...chaves))].comp;
  return { inicio: min, fim: max };
}

/** Lê o período digitado no formulário ("11/2021", "01/2022 a 12/2022", "2022"). */
export function lerPeriodoDigitado(texto: string | null | undefined): Periodo | null {
  const t = (texto ?? "").trim();
  if (!t) return null;
  const soAno = t.match(/^((?:19|20)\d{2})$/);
  if (soAno) return { inicio: comp(Number(soAno[1]), 1), fim: comp(Number(soAno[1]), 13) };
  return detectarPeriodo(t);
}

/** "11/2021", "01/2022 a 13º/2022". */
export function formatarPeriodo(inicio: string | null | undefined, fim: string | null | undefined): string {
  if (!inicio) return "";
  const a = formatarCompetenciaPedido(inicio);
  return !fim || fim === inicio ? a : `${a} a ${formatarCompetenciaPedido(fim)}`;
}

/** Competências do demonstrativo dentro do período (inclusive). */
export function competenciasNoPeriodo<T extends { competencia: string }>(linhas: T[], periodo: Periodo): T[] {
  const a = chaveCompetencia(periodo.inicio);
  const b = chaveCompetencia(periodo.fim);
  if (a == null || b == null) return [];
  return linhas.filter((l) => {
    const k = chaveCompetencia(l.competencia);
    return k != null && k >= a && k <= b;
  });
}
