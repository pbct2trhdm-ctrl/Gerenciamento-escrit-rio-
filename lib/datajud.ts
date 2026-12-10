import { prisma } from "@/lib/prisma";
import { lerNumeroCnj } from "@/lib/cnj";
import type { TipoAndamento } from "@/app/generated/prisma/client";

/**
 * Consulta automática dos processos na API Pública do DataJud (CNJ):
 *   POST https://api-publica.datajud.cnj.jus.br/api_publica_<índice>/_search
 *   Authorization: APIKey <chave pública divulgada pelo CNJ>
 * Movimentações novas viram andamentos do processo (origem "DATAJUD").
 * Uso não comercial; o CNJ não garante atualidade — o DJEN continua sendo a
 * fonte das intimações. A API às vezes responde 429 ou "fila cheia": é falha
 * temporária e a próxima rodada tenta de novo.
 *
 * Formato da resposta e cuidados conferidos com o Rito
 * (github.com/matheusmongarde/rito, api/src/datajud.js — licença MIT).
 */

const BASE = "https://api-publica.datajud.cnj.jus.br";
/** Chave pública divulgada pelo CNJ na wiki do DataJud; pode mudar — trocável em Configurações. */
export const CHAVE_PUBLICA_PADRAO = "cDZHYzlZa0JadVREZDJCendQbXY6SkJlTzNjLV9TRENyQk1RdnFKZGRQdw==";
const INTERVALO_MS = 1500;
const LIMITE_POR_RODADA = 40;
const RECONSULTAR_APOS_HORAS = 20;
/** Na primeira consulta de um processo, só as movimentações destes últimos dias viram andamento. */
const DIAS_NA_PRIMEIRA_CONSULTA = 30;

export class ErroDatajud extends Error {
  constructor(mensagem: string, readonly temporario = true) {
    super(mensagem);
  }
}

export type Movimento = { dataHora: Date; codigo: number | null; nome: string; complementos: string[]; orgao: string | null };

/** "2026-06-08T14:55:23Z" ou compacto "20181029000000" (horário de Brasília). */
function lerData(valor: unknown): Date | null {
  if (!valor) return null;
  const s = String(valor);
  const c = s.match(/^(\d{4})(\d{2})(\d{2})(\d{2})?(\d{2})?(\d{2})?$/);
  const d = c ? new Date(`${c[1]}-${c[2]}-${c[3]}T${c[4] ?? "00"}:${c[5] ?? "00"}:${c[6] ?? "00"}-03:00`) : new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

type Registro = {
  movimentos?: { dataHora?: string; codigo?: number; nome?: string; orgaoJulgador?: { nome?: string }; complementosTabelados?: { nome?: string; descricao?: string; valor?: unknown }[] }[];
};

export async function consultarDatajud(numero20: string, indice: string, chave: string, fetchFn: typeof fetch = fetch): Promise<Movimento[]> {
  let resposta: Response;
  try {
    resposta = await fetchFn(`${BASE}/api_publica_${indice}/_search`, {
      method: "POST",
      headers: { Authorization: `APIKey ${chave}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query: { match: { numeroProcesso: numero20 } }, size: 10 }),
      signal: AbortSignal.timeout(45_000),
    });
  } catch (erro) {
    throw new ErroDatajud(`DataJud fora do ar ou lento (${erro instanceof Error ? erro.message : "erro de rede"}).`);
  }
  if (resposta.status === 401 || resposta.status === 403) {
    throw new ErroDatajud("O DataJud recusou a chave. Copie a chave pública vigente na wiki do DataJud e atualize em Configurações.", false);
  }
  if (resposta.status === 429) throw new ErroDatajud("O DataJud pediu para esperar (limite de consultas).");
  let json: { hits?: { hits?: { _source?: Registro }[] }; timed_out?: boolean; _shards?: { failed?: number }; error?: unknown };
  try {
    json = await resposta.json();
  } catch {
    throw new ErroDatajud(`Resposta inesperada do DataJud (HTTP ${resposta.status}).`);
  }
  if (!resposta.ok || json.error) throw new ErroDatajud(`DataJud com erro temporário (HTTP ${resposta.status}).`);
  const registros = (json.hits?.hits ?? []).map((h) => h._source).filter((r): r is Registro => Boolean(r));
  // Resposta incompleta sem resultado não quer dizer "não existe".
  if (!registros.length && (json.timed_out || (json._shards?.failed ?? 0) > 0)) {
    throw new ErroDatajud("O DataJud respondeu incompleto; tento de novo na próxima rodada.");
  }

  const movimentos: Movimento[] = [];
  for (const r of registros) {
    for (const m of r.movimentos ?? []) {
      const dataHora = lerData(m?.dataHora);
      if (!dataHora || !m?.nome) continue;
      movimentos.push({
        dataHora,
        codigo: Number.isInteger(m.codigo) ? m.codigo! : null,
        nome: String(m.nome).slice(0, 300),
        complementos: (m.complementosTabelados ?? [])
          .map((c) => [c.descricao ?? c.nome, c.valor != null && typeof c.valor !== "object" ? String(c.valor) : null].filter(Boolean).join(": "))
          .filter(Boolean),
        orgao: m.orgaoJulgador?.nome ?? null,
      });
    }
  }
  return movimentos.sort((a, b) => a.dataHora.getTime() - b.dataHora.getTime());
}

/** Tipo de andamento a partir do nome da movimentação (Tabela Processual Unificada do CNJ). */
export function tipoDoMovimento(nome: string): TipoAndamento {
  const n = nome.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (/sentenc|julgad[oa] (im)?procedente|extinc/.test(n)) return "SENTENCA";
  if (/acordao|provimento|recurso .*(julgad|conhecid)/.test(n)) return "JULGAMENTO_RECURSO";
  if (/decisao|liminar|tutela|antecipac/.test(n)) return "DECISAO";
  if (/despacho|mero expediente/.test(n)) return "DESPACHO";
  if (/audiencia/.test(n)) return /redesign|remarc/.test(n) ? "REDESIGNACAO_AUDIENCIA" : "AUDIENCIA_REALIZADA";
  if (/intima|citac|notifica/.test(n)) return "INTIMACAO";
  if (/publica|disponibiliza/.test(n)) return "PUBLICACAO";
  if (/remetidos os autos|remessa/.test(n) && /instancia|tribunal|2/.test(n)) return "REMESSA_2_GRAU";
  if (/peticao|juntada/.test(n)) return "MANIFESTACAO_PROTOCOLADA";
  return "OUTRO";
}

async function configuracao() {
  return (
    (await prisma.configuracaoDatajud.findUnique({ where: { id: 1 } })) ?? {
      ativo: true,
      chave: null as string | null,
      ultimaExecucao: null as Date | null,
    }
  );
}

/**
 * Consulta um processo e grava como andamentos as movimentações novas.
 * Devolve quantas foram importadas.
 */
export async function sincronizarProcessoDatajud(processoId: string, fetchFn: typeof fetch = fetch): Promise<number> {
  const processo = await prisma.processo.findUnique({ where: { id: processoId } });
  if (!processo) return 0;
  const numero = lerNumeroCnj(processo.numeroProcesso);
  const agora = new Date();
  if ("erro" in numero || !numero.indice) {
    await prisma.processo.update({
      where: { id: processoId },
      data: {
        datajudConsultadoEm: agora,
        datajudErro: "erro" in numero ? numero.erro : "Este tribunal não está na API pública do DataJud.",
      },
    });
    return 0;
  }

  const config = await configuracao();
  let movimentos: Movimento[];
  try {
    movimentos = await consultarDatajud(numero.limpo, numero.indice, config.chave || CHAVE_PUBLICA_PADRAO, fetchFn);
  } catch (erro) {
    await prisma.processo.update({
      where: { id: processoId },
      data: { datajudConsultadoEm: agora, datajudErro: erro instanceof Error ? erro.message : "Erro desconhecido" },
    });
    throw erro;
  }

  const corte = processo.datajudUltimoMovimento ?? new Date(agora.getTime() - DIAS_NA_PRIMEIRA_CONSULTA * 86_400_000);
  const novos = movimentos.filter((m) => m.dataHora > corte);
  let importados = 0;
  for (const m of novos) {
    const chaveExterna = `datajud:${processoId}:${m.dataHora.toISOString()}:${m.codigo ?? m.nome.slice(0, 40)}`;
    const descricao = [m.nome, m.complementos.length ? `(${m.complementos.join("; ")})` : null, m.orgao ? `— ${m.orgao}` : null]
      .filter(Boolean)
      .join(" ");
    try {
      await prisma.andamento.create({
        data: {
          processoId,
          data: new Date(Date.UTC(m.dataHora.getUTCFullYear(), m.dataHora.getUTCMonth(), m.dataHora.getUTCDate())),
          tipo: tipoDoMovimento(m.nome),
          descricao,
          origem: "DATAJUD",
          chaveExterna,
        },
      });
      importados += 1;
    } catch {
      // chaveExterna repetida: já importada
    }
  }

  const ultimo = movimentos.at(-1)?.dataHora ?? processo.datajudUltimoMovimento;
  await prisma.processo.update({
    where: { id: processoId },
    data: { datajudConsultadoEm: agora, datajudErro: movimentos.length ? null : "Processo não encontrado no DataJud (pode estar em segredo ou ainda não indexado).", datajudUltimoMovimento: ultimo ?? null },
  });
  return importados;
}

export type ResumoDatajud = { executado: boolean; motivo?: string; consultados: number; importados: number; falhas: number };

/**
 * Rodada automática (chamada junto com a busca no DJEN): consulta até 40
 * processos ativos não consultados nas últimas 20 h, um por vez.
 */
export async function verificarDatajud(fetchFn: typeof fetch = fetch, { forcar = false } = {}): Promise<ResumoDatajud> {
  const config = await configuracao();
  if (!config.ativo && !forcar) return { executado: false, motivo: "Consulta ao DataJud desligada.", consultados: 0, importados: 0, falhas: 0 };

  const limite = new Date(Date.now() - RECONSULTAR_APOS_HORAS * 3_600_000);
  const processos = await prisma.processo.findMany({
    where: {
      status: { in: ["ATIVO", "SUSPENSO"] },
      numeroProcesso: { not: null },
      ...(forcar ? {} : { OR: [{ datajudConsultadoEm: null }, { datajudConsultadoEm: { lt: limite } }] }),
    },
    orderBy: { datajudConsultadoEm: { sort: "asc", nulls: "first" } },
    take: LIMITE_POR_RODADA,
    select: { id: true },
  });

  const resumo: ResumoDatajud = { executado: true, consultados: 0, importados: 0, falhas: 0 };
  let ultimoErro: string | null = null;
  for (const [i, p] of processos.entries()) {
    if (i > 0) await new Promise((ok) => setTimeout(ok, INTERVALO_MS));
    try {
      resumo.importados += await sincronizarProcessoDatajud(p.id, fetchFn);
      resumo.consultados += 1;
    } catch (erro) {
      resumo.falhas += 1;
      ultimoErro = erro instanceof Error ? erro.message : "erro desconhecido";
      if (erro instanceof ErroDatajud && !erro.temporario) break; // chave recusada: não insiste
    }
  }

  if (processos.length) {
    await prisma.configuracaoDatajud.upsert({
      where: { id: 1 },
      create: { id: 1, ultimaExecucao: new Date(), ultimoErro },
      update: { ultimaExecucao: new Date(), ultimoErro },
    });
  }
  return resumo;
}
