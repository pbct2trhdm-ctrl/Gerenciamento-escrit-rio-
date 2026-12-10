import { diasAte } from "@/lib/datas";

export type TipoContagem = "DIAS_UTEIS" | "DIAS_CORRIDOS";

function dataPascoa(ano: number): Date {
  // Algoritmo de Meeus/Jones/Butcher (calendário gregoriano)
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(ano, mes - 1, dia));
}

function addDias(data: Date, dias: number): Date {
  const resultado = new Date(data);
  resultado.setUTCDate(resultado.getUTCDate() + dias);
  return resultado;
}

function chaveData(data: Date): string {
  return `${data.getUTCFullYear()}-${data.getUTCMonth()}-${data.getUTCDate()}`;
}

function feriadosNacionais(ano: number): Set<string> {
  const pascoa = dataPascoa(ano);
  const feriados = [
    new Date(Date.UTC(ano, 0, 1)), // Confraternização Universal
    new Date(Date.UTC(ano, 3, 21)), // Tiradentes
    new Date(Date.UTC(ano, 4, 1)), // Dia do Trabalho
    new Date(Date.UTC(ano, 8, 7)), // Independência
    new Date(Date.UTC(ano, 9, 12)), // Nossa Senhora Aparecida
    new Date(Date.UTC(ano, 10, 2)), // Finados
    new Date(Date.UTC(ano, 10, 15)), // Proclamação da República
    new Date(Date.UTC(ano, 10, 20)), // Dia Nacional de Zumbi e da Consciência Negra
    new Date(Date.UTC(ano, 11, 25)), // Natal
    addDias(pascoa, -48), // Segunda-feira de Carnaval
    addDias(pascoa, -47), // Terça-feira de Carnaval
    addDias(pascoa, -2), // Sexta-feira Santa
    addDias(pascoa, 60), // Corpus Christi
  ];
  return new Set(feriados.map(chaveData));
}

function ehFeriado(data: Date, cache: Map<number, Set<string>>): boolean {
  const ano = data.getUTCFullYear();
  if (!cache.has(ano)) {
    cache.set(ano, feriadosNacionais(ano));
  }
  return cache.get(ano)!.has(chaveData(data));
}

function ehFimDeSemana(data: Date): boolean {
  const diaSemana = data.getUTCDay();
  return diaSemana === 0 || diaSemana === 6;
}

/** "AAAA-MM-DD" de uma data gravada (meia-noite UTC). */
export function isoDia(data: Date): string {
  return data.toISOString().slice(0, 10);
}

/** Feriados locais/suspensões cadastrados (Configurações → Feriados), como "AAAA-MM-DD". */
export type FeriadosExtras = ReadonlySet<string>;
const SEM_EXTRAS: FeriadosExtras = new Set();

/** 20/12 a 20/01: contagem dos prazos processuais suspensa (CPC, art. 220; CLT, art. 775-A). */
export function emSuspensaoDePrazos(data: Date): boolean {
  const md = isoDia(data).slice(5);
  return md >= "12-20" || md <= "01-20";
}

/** 20/12 a 06/01: recesso forense, sem expediente (Res. CNJ 244/2016). De 07/01 a 20/01 há expediente. */
export function emRecessoForense(data: Date): boolean {
  const md = isoDia(data).slice(5);
  return md >= "12-20" || md <= "01-06";
}

/**
 * Por que o dia não conta no prazo em dias úteis (ou null se conta):
 * fim de semana, feriado nacional, feriado local cadastrado ou a
 * suspensão de 20/12 a 20/01.
 */
export function motivoDiaNaoUtil(data: Date, extras: FeriadosExtras = SEM_EXTRAS): string | null {
  const dia = data.getUTCDay();
  if (dia === 0) return "domingo";
  if (dia === 6) return "sábado";
  if (ehFeriado(data, new Map())) return "feriado nacional";
  if (extras.has(isoDia(data))) return "feriado local";
  if (emSuspensaoDePrazos(data)) return "suspensão de prazos (CPC, art. 220)";
  return null;
}

/** Dia que conta na contagem em dias úteis. */
export function ehDiaUtil(data: Date, extras: FeriadosExtras = SEM_EXTRAS): boolean {
  return motivoDiaNaoUtil(data, extras) === null;
}

/** Dia com expediente forense (vale para a data de publicação e para prorrogar vencimento). */
export function temExpediente(data: Date, extras: FeriadosExtras = SEM_EXTRAS): boolean {
  return !ehFimDeSemana(data) && !ehFeriado(data, new Map()) && !extras.has(isoDia(data)) && !emRecessoForense(data);
}

/**
 * Calcula a data final de um prazo a partir da data base (o dia da
 * intimação/publicação, que não conta), quantidade de dias e contagem.
 *
 * - Dias úteis (CPC, arts. 219 e 224): só contam dias úteis; não contam fins
 *   de semana, feriados nacionais, feriados locais cadastrados e a suspensão
 *   de 20/12 a 20/01 (CPC, art. 220).
 * - Dias corridos: conta todos os dias, sem suspender no recesso (prazos
 *   materiais e penais podem correr nele; na dúvida o vencimento fica mais
 *   cedo, nunca mais tarde). Se vencer em dia sem expediente, prorroga para o
 *   próximo dia com expediente (CPC, art. 224, § 1º; CPP, art. 798, § 3º).
 */
export function calcularDataFinal(
  dataBase: Date,
  dias: number,
  contagem: TipoContagem,
  extras: FeriadosExtras = SEM_EXTRAS
): Date {
  if (contagem === "DIAS_CORRIDOS") {
    let final = addDias(dataBase, dias);
    while (!temExpediente(final, extras)) final = addDias(final, 1);
    return final;
  }

  let atual = new Date(dataBase);
  let restantes = dias;
  while (restantes > 0) {
    atual = addDias(atual, 1);
    if (ehDiaUtil(atual, extras)) {
      restantes -= 1;
    }
  }
  return atual;
}

export function diasRestantes(dataFinal: Date, referencia: Date = new Date()): number {
  return diasAte(dataFinal, referencia);
}

export function prazoProximoDoVencimento(dataFinal: Date, referencia: Date = new Date()): boolean {
  const restantes = diasRestantes(dataFinal, referencia);
  return restantes <= 7;
}

/** Primeiro dia com expediente estritamente posterior à data. */
export function proximoDiaUtil(data: Date, extras: FeriadosExtras = SEM_EXTRAS): Date {
  let atual = addDias(data, 1);
  while (!temExpediente(atual, extras)) {
    atual = addDias(atual, 1);
  }
  return atual;
}
