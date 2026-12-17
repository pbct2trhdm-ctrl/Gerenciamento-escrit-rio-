import { prisma } from "@/lib/prisma";
import { enviarWhatsapp, normalizarTelefoneWhatsapp, type ConfiguracaoEnvio } from "@/lib/whatsapp";
import { formatarVaraComarca } from "@/lib/formatacao";
import { NOME_ADVOGADO } from "@/lib/escritorio";

/**
 * Lembretes de audiência e reunião enviados ao CLIENTE pelo WhatsApp — só
 * para quem autorizou (LGPD), entre 8h e 20h, uma vez por compromisso
 * (remarcado, sai um lembrete novo). Ideia adaptada do Rito
 * (https://github.com/matheusmongarde/rito, licença MIT).
 */

const HORA = 60 * 60 * 1000;
/** Janela de envio (hora local): ninguém recebe lembrete de madrugada. */
export const HORA_INICIO_ENVIO = 8;
export const HORA_FIM_ENVIO = 20;
/** Faltando menos que isso, não adianta mais lembrar. */
const ANTECEDENCIA_MINIMA = 2 * HORA;

/** "Agora" na convenção do banco: hora de parede local gravada como UTC (10h → 10:00Z). */
export function agoraDeParede(agora: Date): Date {
  return new Date(
    Date.UTC(agora.getFullYear(), agora.getMonth(), agora.getDate(), agora.getHours(), agora.getMinutes(), agora.getSeconds())
  );
}

const DIA_SEMANA = new Intl.DateTimeFormat("pt-BR", { weekday: "long", timeZone: "UTC" });
const DIA_MES = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "UTC" });
const HORARIO = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

function quando(data: Date, agoraParede: Date): string {
  const dia = Date.UTC(data.getUTCFullYear(), data.getUTCMonth(), data.getUTCDate());
  const hoje = Date.UTC(agoraParede.getUTCFullYear(), agoraParede.getUTCMonth(), agoraParede.getUTCDate());
  const diferenca = Math.round((dia - hoje) / (24 * HORA));
  const rotulo = diferenca === 0 ? "hoje" : diferenca === 1 ? "amanhã" : DIA_SEMANA.format(data);
  return `${rotulo} (${DIA_MES.format(data)}), às ${HORARIO.format(data)}`;
}

const primeiroNome = (nome: string) => {
  const p = nome.trim().split(/\s+/)[0] ?? nome;
  return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
};

export function mensagemAudiencia(
  cliente: { nome: string; tipo: string },
  audiencia: {
    dataFinal: Date;
    modalidadeAudiencia: string | null;
    linkAudiencia: string | null;
    processo: { numeroProcesso: string | null; vara: string | null; comarca: string | null };
  },
  agoraParede: Date
): string {
  const saudacao = cliente.tipo === "PJ" ? "Olá!" : `Olá, ${primeiroNome(cliente.nome)}!`;
  const local =
    audiencia.modalidadeAudiencia === "VIRTUAL"
      ? `Será por videoconferência${audiencia.linkAudiencia ? `. Link: ${audiencia.linkAudiencia}` : " — enviaremos o link."}`
      : audiencia.modalidadeAudiencia === "HIBRIDA"
        ? `Será híbrida (presencial ou por vídeo)${audiencia.linkAudiencia ? `. Link: ${audiencia.linkAudiencia}` : ""}`
        : audiencia.processo.vara || audiencia.processo.comarca
          ? `Local: ${formatarVaraComarca(audiencia.processo.vara, audiencia.processo.comarca)}`
          : null;
  return [
    saudacao,
    `Aqui é do escritório do Dr. ${NOME_ADVOGADO}. Lembrete: sua audiência ${
      audiencia.processo.numeroProcesso ? `no processo ${audiencia.processo.numeroProcesso} ` : ""
    }é ${quando(audiencia.dataFinal, agoraParede)}.`,
    local,
    "Chegue (ou entre na sala virtual) com 15 minutos de antecedência e leve documento com foto. Qualquer dúvida, responda esta mensagem.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function mensagemReuniao(
  cliente: { nome: string; tipo: string },
  reuniao: { inicio: Date; local: string | null; link: string | null },
  agoraParede: Date
): string {
  const saudacao = cliente.tipo === "PJ" ? "Olá!" : `Olá, ${primeiroNome(cliente.nome)}!`;
  const onde = reuniao.link ? `Link: ${reuniao.link}` : reuniao.local ? `Local: ${reuniao.local}` : null;
  return [
    saudacao,
    `Aqui é do escritório do Dr. ${NOME_ADVOGADO}. Lembrete da nossa reunião ${quando(reuniao.inicio, agoraParede)}.`,
    onde,
    "Se precisar remarcar, é só responder esta mensagem.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

type Destinatario = { id: string; nome: string; tipo: string; telefone: string | null; lembretesWhatsapp: boolean };

export type ResumoLembretes = { enviados: number; falhas: number; semTelefone: number };

/** Envia os lembretes devidos agora. Seguro para chamar a cada 15 minutos (não repete). */
export async function enviarLembretesAosClientes(
  config: ConfiguracaoEnvio & { horasAntesAudiencia: number; horasAntesReuniao: number },
  agora: Date = new Date()
): Promise<ResumoLembretes> {
  const resumo: ResumoLembretes = { enviados: 0, falhas: 0, semTelefone: 0 };
  const hora = agora.getHours();
  if (hora < HORA_INICIO_ENVIO || hora >= HORA_FIM_ENVIO) return resumo;

  const parede = agoraDeParede(agora);
  const minimo = new Date(parede.getTime() + ANTECEDENCIA_MINIMA);
  const campoCliente = { select: { id: true, nome: true, tipo: true, telefone: true, lembretesWhatsapp: true } } as const;

  const [audiencias, reunioes] = await Promise.all([
    prisma.prazo.findMany({
      where: {
        tipo: "AUDIENCIA",
        status: "PENDENTE",
        dataFinal: { gte: minimo, lte: new Date(parede.getTime() + config.horasAntesAudiencia * HORA) },
      },
      select: {
        id: true,
        dataFinal: true,
        modalidadeAudiencia: true,
        linkAudiencia: true,
        processo: {
          select: {
            numeroProcesso: true,
            vara: true,
            comarca: true,
            cliente: campoCliente,
            outrosClientes: { select: { cliente: campoCliente } },
          },
        },
      },
    }),
    prisma.compromisso.findMany({
      where: {
        tipo: "REUNIAO",
        status: "AGENDADO",
        clienteId: { not: null },
        inicio: { gte: minimo, lte: new Date(parede.getTime() + config.horasAntesReuniao * HORA) },
      },
      select: { id: true, inicio: true, local: true, link: true, cliente: campoCliente },
    }),
  ]);

  const pendentes: { cliente: Destinatario; chave: string; mensagem: string }[] = [];
  for (const a of audiencias) {
    const clientes = [a.processo.cliente, ...a.processo.outrosClientes.map((o) => o.cliente)];
    for (const cliente of clientes) {
      if (!cliente.lembretesWhatsapp) continue;
      pendentes.push({
        cliente,
        chave: `audiencia:${a.id}:${a.dataFinal.toISOString()}`,
        mensagem: mensagemAudiencia(cliente, a, parede),
      });
    }
  }
  for (const r of reunioes) {
    if (!r.cliente?.lembretesWhatsapp) continue;
    pendentes.push({ cliente: r.cliente, chave: `reuniao:${r.id}:${r.inicio.toISOString()}`, mensagem: mensagemReuniao(r.cliente, r, parede) });
  }

  for (const { cliente, chave, mensagem } of pendentes) {
    const ja = await prisma.lembreteCliente.findUnique({ where: { clienteId_chave: { clienteId: cliente.id, chave } } });
    if (ja) continue;
    const telefone = normalizarTelefoneWhatsapp(cliente.telefone);
    if (!telefone) {
      resumo.semTelefone += 1;
      await prisma.lembreteCliente.create({
        data: { clienteId: cliente.id, chave, status: "FALHA", mensagem, erro: "Cliente sem telefone válido no cadastro." },
      });
      continue;
    }
    const resultado = await enviarWhatsapp(config, telefone, mensagem);
    await prisma.lembreteCliente.create({
      data: {
        clienteId: cliente.id,
        chave,
        status: resultado.sucesso ? "ENVIADO" : "FALHA",
        mensagem,
        erro: resultado.sucesso ? null : resultado.erro,
      },
    });
    if (resultado.sucesso) resumo.enviados += 1;
    else resumo.falhas += 1;
  }
  return resumo;
}
