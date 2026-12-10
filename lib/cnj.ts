/**
 * Número único de processo do CNJ (Resolução CNJ 65/2008):
 * NNNNNNN-DD.AAAA.J.TR.OOOO. O próprio número diz em que índice do DataJud o
 * processo está (segmento J + tribunal TR).
 *
 * Adaptado do Rito (github.com/matheusmongarde/rito, api/src/cnj.js — licença MIT,
 * © 2026 Matheus Bueno Mongarde e contribuidores do Rito).
 */

// TR da Justiça Estadual: UFs em ordem alfabética do nome do estado (01 = Acre … 27 = Tocantins).
const UFS = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI",
  "RJ", "RN", "RS", "RO", "RR", "SC", "SE", "SP", "TO"];

export const apenasDigitos = (v: string | null | undefined) => (v ?? "").replace(/\D/g, "");

/** Dígito verificador esperado (ISO 7064, módulo 97). */
function digitoVerificador(n: string, ano: string, j: string, tr: string, origem: string): string {
  const resto = BigInt(`${n}${ano}${j}${tr}${origem}00`) % BigInt(97);
  return String(BigInt(98) - resto).padStart(2, "0");
}

/** Índice do DataJud para segmento + tribunal (null = fora da API pública, como STF e CNJ). */
export function indiceDataJud(segmento: number, tr: string): string | null {
  const t = Number(tr);
  const uf = UFS[t - 1];
  switch (segmento) {
    case 3: return "stj";
    case 4: return t >= 1 && t <= 6 ? `trf${t}` : null;
    case 5: return t === 0 ? "tst" : t >= 1 && t <= 24 ? `trt${t}` : null;
    case 6: return t === 0 ? "tse" : uf ? (uf === "DF" ? "tre-dft" : `tre-${uf.toLowerCase()}`) : null;
    case 7: return "stm";
    case 8: return uf ? (uf === "DF" ? "tjdft" : `tj${uf.toLowerCase()}`) : null;
    case 9: return ({ 13: "tjmmg", 21: "tjmrs", 26: "tjmsp" } as Record<number, string>)[t] ?? null;
    default: return null;
  }
}

/** Lê e confere um número CNJ. Devolve os 20 dígitos e o índice do DataJud, ou o motivo do erro. */
export function lerNumeroCnj(entrada: string | null | undefined):
  | { limpo: string; indice: string | null }
  | { erro: string } {
  const d = apenasDigitos(entrada);
  if (d.length !== 20) return { erro: "O número precisa ter 20 dígitos (NNNNNNN-DD.AAAA.J.TR.OOOO)." };
  const [n, dv, ano, j, tr, origem] = [d.slice(0, 7), d.slice(7, 9), d.slice(9, 13), d.slice(13, 14), d.slice(14, 16), d.slice(16, 20)];
  if (digitoVerificador(n, ano, j, tr, origem) !== dv) return { erro: "O dígito verificador do número não confere." };
  return { limpo: d, indice: indiceDataJud(Number(j), tr) };
}
