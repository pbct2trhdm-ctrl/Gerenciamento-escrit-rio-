import { prisma } from "@/lib/prisma";
import { carregarFeriadosLocais } from "@/lib/feriados";
import type { PoloProcessual } from "@/app/generated/prisma/client";
import { classificarDestinatario, fraseAoRedor, inferirPoloCliente, type NomesClientes } from "@/lib/polo";
import { incluirOutrosClientes, nomesDosClientes } from "@/lib/clientes-processo";
import { prazosDaDecisao, type PrazosDaDecisao } from "@/lib/recurso-publicacao";
import {
  calcularDataFinal,
  proximoDiaUtil,
  type FeriadosExtras,
  type TipoContagem,
} from "@/lib/prazos";

/**
 * Criação automática de prazo a partir de uma publicação do DJEN vinculada a
 * um processo. O número de dias é lido do texto ("no prazo de 15 (quinze)
 * dias"); o prazo nasce marcado "a conferir" até a advogada confirmá-lo.
 * Quando o texto não traz um número de dias claro, nenhum prazo é criado e a
 * publicação fica marcada "prazo a definir" (destaque no Dashboard).
 *
 * Contagem (Lei 11.419/2006, art. 4º, §§ 3º e 4º; CPC, arts. 219 e 224):
 * considera-se publicada no 1º dia útil seguinte à disponibilização no DJEN, e
 * o prazo começa no 1º dia útil seguinte à publicação — calcularDataFinal já
 * conta a partir do dia seguinte à data base, então a data base é a data de
 * publicação. Só feriados nacionais são considerados (não os locais nem o
 * recesso forense), por isso a conferência continua necessária.
 */

const NUMEROS_POR_EXTENSO: Record<string, number> = {
  um: 1, dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9,
  dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15,
  dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30,
  quarenta: 40, cinquenta: 50, sessenta: 60, noventa: 90,
};

export type PrazoIdentificado = { dias: number; contagem: TipoContagem | null };

export function normalizarTexto(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/**
 * Procura "prazo de N dias" (em algarismos, com ou sem o número por extenso
 * entre parênteses, ou só por extenso). Retorna null se não houver menção ou
 * se houver números de dias diferentes no texto (ambíguo — melhor a
 * advogada definir do que o sistema escolher errado).
 */
export type ContextoCliente = { nomeCliente: NomesClientes; poloCliente: PoloProcessual | null };

export type ResultadoIdentificacao =
  | ({ tipo: "prazo" } & PrazoIdentificado)
  | { tipo: "parte_contraria"; dias: number; destinatario: string };

/**
 * Procura "prazo de N dias" (em algarismos, com ou sem o número por extenso
 * entre parênteses, ou só por extenso). Com o contexto do cliente, descarta
 * as ordens dirigidas à parte contrária ("intime-se a parte ré para…"). Retorna
 * null se não houver menção ou se sobrarem números de dias diferentes (ambíguo
 * — melhor a advogada definir do que o sistema escolher errado).
 */
export function identificarPrazoNoTexto(
  textoOriginal: string,
  contexto?: ContextoCliente
): ResultadoIdentificacao | null {
  const texto = normalizarTexto(textoOriginal);
  const extenso = Object.keys(NUMEROS_POR_EXTENSO).join("|");
  const padrao = new RegExp(
    `prazo(?: comum| sucessivo| improrrogavel| legal)?(?: de| em)? (\\d{1,3}|${extenso})(?: ?\\([^)]{1,30}\\))? dias?( uteis| corridos)?`,
    "g"
  );

  const doCliente: PrazoIdentificado[] = [];
  const daContraria: { dias: number; frase: string }[] = [];
  for (const match of texto.matchAll(padrao)) {
    const numero = /^\d+$/.test(match[1]) ? Number(match[1]) : NUMEROS_POR_EXTENSO[match[1]];
    if (!numero || numero > 365) continue;
    const contagem =
      match[2] === " uteis" ? "DIAS_UTEIS" : match[2] === " corridos" ? "DIAS_CORRIDOS" : null;
    const destinatario = contexto
      ? classificarDestinatario(
          fraseAoRedor(texto, match.index, match.index + match[0].length),
          contexto.nomeCliente,
          contexto.poloCliente
        )
      : "indefinido";
    if (destinatario === "contraria") {
      daContraria.push({ dias: numero, frase: fraseAoRedor(texto, match.index, match.index + match[0].length) });
    } else {
      doCliente.push({ dias: numero, contagem });
    }
  }

  if (doCliente.length === 0) {
    if (daContraria.length === 0) return null;
    return {
      tipo: "parte_contraria",
      dias: daContraria[0].dias,
      destinatario: contexto?.poloCliente === "ATIVO" ? "polo passivo" : "polo ativo",
    };
  }
  const diasDistintos = new Set(doCliente.map((item) => item.dias));
  if (diasDistintos.size > 1) return null;
  return { tipo: "prazo", ...(doCliente.find((item) => item.contagem) ?? doCliente[0]) };
}

/** Data da disponibilização (como gravada) → meia-noite UTC do mesmo dia civil. */
function diaCivilUtc(data: Date): Date {
  return new Date(Date.UTC(data.getFullYear(), data.getMonth(), data.getDate()));
}

/**
 * Considera-se publicada no 1º dia com expediente seguinte à disponibilização
 * no DJEN (Lei 11.419/2006, art. 4º). No recesso (20/12 a 06/01) não há
 * expediente: disponibilizada em 22/12, publica-se em 07/01 — e o prazo em
 * dias úteis só começa a contar em 21/01 (suspensão do CPC, art. 220).
 */
export function dataPublicacaoEfetiva(dataDisponibilizacao: Date, extras?: FeriadosExtras): Date {
  return proximoDiaUtil(diaCivilUtc(dataDisponibilizacao), extras);
}

export function calcularVencimentoPublicacao(
  dataDisponibilizacao: Date,
  dias: number,
  contagem: TipoContagem,
  extras?: FeriadosExtras
): { dataBase: Date; dataFinal: Date } {
  const dataBase = dataPublicacaoEfetiva(dataDisponibilizacao, extras);
  return { dataBase, dataFinal: calcularDataFinal(dataBase, dias, contagem, extras) };
}

/**
 * Após vincular a publicação a um processo: cria o prazo "a conferir" se o
 * texto informa os dias, ou marca a publicação como "prazo a definir".
 */
/**
 * Polo do cliente no processo: o cadastrado ou, se vazio, o inferido do
 * texto da publicação (e já gravado no processo para as próximas).
 */
async function poloDoCliente(
  processoId: string,
  poloAtual: PoloProcessual | null,
  textoNormalizado: string,
  nomeCliente: NomesClientes
): Promise<PoloProcessual | null> {
  if (poloAtual) return poloAtual;
  const inferido = inferirPoloCliente(textoNormalizado, nomeCliente);
  if (inferido) {
    await prisma.processo.update({ where: { id: processoId }, data: { poloCliente: inferido } });
    // Com o polo agora conhecido, revisa prazos gerados antes neste processo.
    await revisarPrazosGeradosDoProcesso(processoId);
  }
  return inferido;
}

const NOME_DECISAO = {
  sentenca: "sentença",
  acordao: "acórdão",
  monocratica: "decisão monocrática",
  interlocutoria: "decisão interlocutória",
} as const;

/**
 * Prazos "a conferir" contra a decisão publicada: embargos de declaração
 * (sempre, e vencem primeiro) e o recurso cabível, quando houver.
 */
async function criarPrazosDaDecisao(
  publicacaoId: string,
  processoId: string,
  dataPublicacao: Date,
  prazos: PrazosDaDecisao,
  origemAndamentoId: string | null,
  extras: FeriadosExtras,
  nomeRecursoExistente?: string
) {
  const decisao = NOME_DECISAO[prazos.decisao];
  const nomeRecurso = prazos.recurso?.recurso ?? nomeRecursoExistente;
  const { embargos, recurso } = prazos;
  const emb = calcularVencimentoPublicacao(dataPublicacao, embargos.dias, embargos.contagem, extras);
  await prisma.prazo.create({
    data: {
      processoId,
      tipo: "RECURSO",
      dataBase: emb.dataBase,
      dias: embargos.dias,
      contagem: embargos.contagem,
      dataFinal: emb.dataFinal,
      aConferir: true,
      origemPublicacaoId: publicacaoId,
      origemAndamentoId,
      observacoes:
        `Embargos de declaração — ${embargos.dias} dias (${embargos.fundamento}). Gerado automaticamente: a publicação parece ser ${decisao}. ` +
        `Vence antes do prazo ${nomeRecurso ? `de ${nomeRecurso.toLowerCase()}` : "de recurso"}; opostos, interrompem o prazo do recurso (CPC, art. 1.026). ` +
        `Confira se há omissão, contradição, obscuridade ou erro material.`,
    },
  });
  if (!recurso) return;
  const rec = calcularVencimentoPublicacao(dataPublicacao, recurso.dias, recurso.contagem, extras);
  await prisma.prazo.create({
    data: {
      processoId,
      tipo: "RECURSO",
      dataBase: rec.dataBase,
      dias: recurso.dias,
      contagem: recurso.contagem,
      dataFinal: rec.dataFinal,
      aConferir: true,
      origemPublicacaoId: publicacaoId,
      origemAndamentoId,
      observacoes:
        `${recurso.recurso} — ${recurso.dias} dias (${recurso.fundamento}). Gerado automaticamente: a publicação parece ser ${decisao}. ` +
        `Confira se cabe recurso para o cliente, o prazo em dobro (Fazenda Pública, Defensoria — CPC, arts. 183 e 186) e o vencimento.`,
    },
  });
}

export type ResultadoPrazoPublicacao = "criado" | "a_definir" | "parte_contraria" | "ignorado";

export async function gerarPrazoDaPublicacao(
  publicacaoId: string,
  origemAndamentoId: string | null,
  opcoes: { temAudiencia?: boolean } = {}
): Promise<ResultadoPrazoPublicacao> {
  const publicacao = await prisma.publicacao.findUnique({
    where: { id: publicacaoId },
    include: {
      processo: { select: { area: true, jurisdicao: true, poloCliente: true, cliente: { select: { nome: true } }, ...incluirOutrosClientes } },
      // A audiência captada da mesma publicação não conta como "prazo já criado".
      prazos: { where: { tipo: { not: "AUDIENCIA" } }, select: { id: true } },
    },
  });
  if (!publicacao?.processoId || !publicacao.processo || publicacao.prazos.length > 0) {
    return "ignorado";
  }

  const nomeCliente = nomesDosClientes(publicacao.processo);
  const poloCliente = await poloDoCliente(
    publicacao.processoId,
    publicacao.processo.poloCliente,
    normalizarTexto(publicacao.textoPublicacao),
    nomeCliente
  );
  const identificado = identificarPrazoNoTexto(publicacao.textoPublicacao, { nomeCliente, poloCliente });
  const extras = await carregarFeriadosLocais();

  // Decisão (sentença, acórdão, monocrática ou interlocutória): embargos de
  // declaração e recurso pelo prazo legal — valem para as duas partes, por
  // isso entram mesmo se a ordem em dias do texto for da parte contrária.
  const decisao = prazosDaDecisao(normalizarTexto(publicacao.textoPublicacao), {
    area: publicacao.processo.area,
    jurisdicao: publicacao.processo.jurisdicao,
  });
  if (decisao) {
    await criarPrazosDaDecisao(publicacao.id, publicacao.processoId, publicacao.dataPublicacao, decisao, origemAndamentoId, extras);
  }
  const mesmoDoRecurso = identificado?.tipo === "prazo" && decisao?.recurso?.dias === identificado.dias;
  if (decisao && (identificado?.tipo !== "prazo" || mesmoDoRecurso)) {
    await prisma.publicacao.update({
      where: { id: publicacaoId },
      data: {
        prazoADefinir: false,
        observacaoPrazo:
          identificado?.tipo === "parte_contraria"
            ? `Além dos embargos e do recurso, há prazo de ${identificado.dias} dias para a parte contrária (${identificado.destinatario}).`
            : null,
      },
    });
    return "criado";
  }

  // Ordem dirigida só à parte contrária: o escritório foi intimado para ciência.
  if (identificado?.tipo === "parte_contraria") {
    await prisma.publicacao.update({
      where: { id: publicacaoId },
      data: {
        prazoADefinir: false,
        observacaoPrazo: `O prazo de ${identificado.dias} dias desta publicação é da parte contrária (${identificado.destinatario}) — não foi cadastrado como prazo do escritório.`,
      },
    });
    return "parte_contraria";
  }

  // Intimação de audiência sem prazo em dias: não é "prazo a definir".
  if (!identificado && opcoes.temAudiencia) return "ignorado";
  if (!identificado) {
    await prisma.publicacao.update({
      where: { id: publicacaoId },
      data: { prazoADefinir: true },
    });
    return "a_definir";
  }

  // Sem indicação no texto: processo penal conta em dias corridos (CPP, art.
  // 798); os demais, em dias úteis (CPC, art. 219).
  const contagem: TipoContagem =
    identificado.contagem ?? (publicacao.processo.area === "PENAL" ? "DIAS_CORRIDOS" : "DIAS_UTEIS");
  const { dataBase, dataFinal } = calcularVencimentoPublicacao(
    publicacao.dataPublicacao,
    identificado.dias,
    contagem,
    extras
  );

  await prisma.prazo.create({
    data: {
      processoId: publicacao.processoId,
      tipo: "MANIFESTACAO",
      dataBase,
      dias: identificado.dias,
      contagem,
      dataFinal,
      aConferir: true,
      origemPublicacaoId: publicacao.id,
      origemAndamentoId,
      observacoes: `Gerado automaticamente da publicação do DJEN (${identificado.dias} dias). Confira o tipo, a contagem e o vencimento.`,
    },
  });
  await prisma.publicacao.update({
    where: { id: publicacaoId },
    data: { prazoADefinir: false, observacaoPrazo: null },
  });
  return "criado";
}

/**
 * Revisa os prazos ainda "a conferir" gerados de publicações deste processo:
 * os que, com o polo do cliente conhecido, se revelam da parte contrária são
 * removidos (e a publicação registra o motivo). Chamada ao definir o polo.
 */
export async function revisarPrazosGeradosDoProcesso(processoId: string): Promise<number> {
  const processo = await prisma.processo.findUnique({
    where: { id: processoId },
    select: { poloCliente: true, cliente: { select: { nome: true } }, ...incluirOutrosClientes },
  });
  if (!processo?.poloCliente) return 0;

  const prazos = await prisma.prazo.findMany({
    where: { processoId, aConferir: true, tipo: { not: "AUDIENCIA" }, origemPublicacaoId: { not: null } },
    include: { origemPublicacao: true },
  });

  let removidos = 0;
  for (const prazo of prazos) {
    if (!prazo.origemPublicacao) continue;
    const r = identificarPrazoNoTexto(prazo.origemPublicacao.textoPublicacao, {
      nomeCliente: nomesDosClientes(processo),
      poloCliente: processo.poloCliente,
    });
    if (r?.tipo !== "parte_contraria") continue;
    await prisma.prazo.delete({ where: { id: prazo.id } });
    await prisma.publicacao.update({
      where: { id: prazo.origemPublicacao.id },
      data: {
        observacaoPrazo: `O prazo de ${r.dias} dias desta publicação é da parte contrária (${r.destinatario}) — o prazo gerado antes foi removido.`,
      },
    });
    removidos += 1;
  }
  return removidos;
}

/**
 * Publicações cujos prazos de recurso foram gerados antes de o sistema criar
 * também os embargos de declaração: acrescenta o prazo dos embargos, que vence
 * primeiro. Só mexe nas publicações com prazo de recurso automático, pendente,
 * e sem embargos. Devolve quantos prazos de embargos foram criados.
 */
export async function completarEmbargosPendentes(): Promise<number> {
  const recursos = await prisma.prazo.findMany({
    where: {
      tipo: "RECURSO",
      status: "PENDENTE",
      origemPublicacaoId: { not: null },
      observacoes: { contains: "Gerado automaticamente: a publicação parece ser" },
    },
    select: { origemPublicacaoId: true },
  });
  const ids = [...new Set(recursos.map((r) => r.origemPublicacaoId!))];
  if (ids.length === 0) return 0;
  const extras = await carregarFeriadosLocais();
  let criados = 0;
  for (const id of ids) {
    const publicacao = await prisma.publicacao.findUnique({
      where: { id },
      include: {
        processo: { select: { area: true, jurisdicao: true } },
        prazos: { select: { observacoes: true, origemAndamentoId: true } },
      },
    });
    if (!publicacao?.processoId || !publicacao.processo) continue;
    if (publicacao.prazos.some((p) => p.observacoes?.startsWith("Embargos de declaração"))) continue;
    const decisao = prazosDaDecisao(normalizarTexto(publicacao.textoPublicacao), publicacao.processo);
    if (!decisao) continue;
    // Só os embargos: o recurso já existe.
    await criarPrazosDaDecisao(
      publicacao.id,
      publicacao.processoId,
      publicacao.dataPublicacao,
      { ...decisao, recurso: null },
      publicacao.prazos[0]?.origemAndamentoId ?? null,
      extras,
      decisao.recurso?.recurso
    );
    criados++;
  }
  return criados;
}
