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
