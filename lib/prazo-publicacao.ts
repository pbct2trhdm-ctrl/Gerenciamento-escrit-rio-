import { prisma } from "@/lib/prisma";
import { carregarFeriadosLocais } from "@/lib/feriados";
import type { PoloProcessual } from "@/app/generated/prisma/client";
import { classificarDestinatario, fraseAoRedor, inferirPoloCliente, type NomesClientes } from "@/lib/polo";
import { incluirOutrosClientes, nomesDosClientes } from "@/lib/clientes-processo";
import { prazoDeRecurso, type PrazoRecurso } from "@/lib/recurso-publicacao";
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

/** Prazo "a conferir" do recurso cabível contra a decisão publicada. */
async function criarPrazoDeRecurso(
  publicacaoId: string,
  processoId: string,
  dataPublicacao: Date,
  recurso: PrazoRecurso,
  origemAndamentoId: string | null,
  extras: FeriadosExtras
) {
  const { dataBase, dataFinal } = calcularVencimentoPublicacao(dataPublicacao, recurso.dias, recurso.contagem, extras);
  const decisao = { sentenca: "sentença", acordao: "acórdão", monocratica: "decisão monocrática" }[recurso.decisao];
  await prisma.prazo.create({
    data: {
      processoId,
      tipo: "RECURSO",
      dataBase,
      dias: recurso.dias,
      contagem: recurso.contagem,
      dataFinal,
      aConferir: true,
      origemPublicacaoId: publicacaoId,
      origemAndamentoId,
      observacoes:
        `${recurso.recurso} — ${recurso.dias} dias (${recurso.fundamento}). Gerado automaticamente: a publicação parece ser ${decisao}. ` +
        `${recurso.embargos} Confira se cabe recurso para o cliente, o prazo em dobro (Fazenda Pública, Defensoria — CPC, arts. 183 e 186) e o vencimento.`,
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

  // Sentença, acórdão ou decisão monocrática: prazo legal do recurso (vale
  // para as duas partes, por isso entra mesmo se a ordem em dias for da outra).
  const recurso = prazoDeRecurso(normalizarTexto(publicacao.textoPublicacao), {
    area: publicacao.processo.area,
    jurisdicao: publicacao.processo.jurisdicao,
  });
  if (recurso) {
    await criarPrazoDeRecurso(publicacao.id, publicacao.processoId, publicacao.dataPublicacao, recurso, origemAndamentoId, extras);
    const outroPrazo = identificado?.tipo === "prazo" && identificado.dias !== recurso.dias;
    if (!outroPrazo) {
      await prisma.publicacao.update({
        where: { id: publicacaoId },
        data: {
          prazoADefinir: false,
          observacaoPrazo:
            identificado?.tipo === "parte_contraria"
              ? `Além do recurso, há prazo de ${identificado.dias} dias para a parte contrária (${identificado.destinatario}).`
              : null,
        },
      });
      return "criado";
    }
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
