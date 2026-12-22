import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { hojeUtc, diasAte } from "@/lib/datas";
import { pontosDeAtencao, rotuloDecisao } from "@/lib/atencao";
import { DIAS_ALERTA_ALVARA, diasDesde } from "@/lib/financeiro";
import {
  LABEL_STATUS_PRAZO,
  LABEL_STATUS_PROCESSO_ADMINISTRATIVO,
  LABEL_STATUS_PROCESSO,
  LABEL_TIPO_ANDAMENTO,
  LABEL_TIPO_PRAZO,
  formatarArea,
  formatarData,
  formatarHorario,
} from "@/lib/formatacao";

/**
 * Ferramentas do conector MCP (o que o Claude ou o MUSE podem pedir ao sistema).
 *
 * Datas seguem a convenção do sistema: dia gravado à meia-noite UTC e horário
 * "de parede" gravado como UTC (audiência às 10h → 10:00Z). Aqui saem sempre já
 * formatadas em dd/mm/aaaa e HH:MM, no horário de Belém.
 */

type Json = Record<string, unknown>;

export type Ferramenta = {
  name: string;
  title: string;
  description: string;
  /** Altera dados no sistema: só disponível para chaves com "pode agir". */
  acao: boolean;
  inputSchema: Json;
  executar: (args: Json) => Promise<unknown>;
};

export class ErroFerramenta extends Error {}

const UM_DIA = 24 * 60 * 60 * 1000;

// ---------- auxiliares ----------

function texto(args: Json, campo: string, obrigatorio = false, max = 2000): string | null {
  const valor = args[campo];
  if (valor === undefined || valor === null || valor === "") {
    if (obrigatorio) throw new ErroFerramenta(`Informe "${campo}".`);
    return null;
  }
  if (typeof valor !== "string") throw new ErroFerramenta(`"${campo}" precisa ser texto.`);
  const limpo = valor.trim();
  if (obrigatorio && !limpo) throw new ErroFerramenta(`Informe "${campo}".`);
  return limpo.slice(0, max) || null;
}

function inteiro(args: Json, campo: string, padrao: number, min: number, max: number): number {
  const valor = args[campo];
  if (valor === undefined || valor === null || valor === "") return padrao;
  const n = typeof valor === "number" ? valor : Number(valor);
  if (!Number.isFinite(n)) throw new ErroFerramenta(`"${campo}" precisa ser um número.`);
  return Math.min(max, Math.max(min, Math.round(n)));
}

function booleano(args: Json, campo: string, padrao: boolean): boolean {
  const valor = args[campo];
  return typeof valor === "boolean" ? valor : padrao;
}

/** "AAAA-MM-DD" ou "DD/MM/AAAA" → meia-noite UTC daquele dia. */
function dia(valor: string | null, campo: string): Date | null {
  if (!valor) return null;
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
  let a: number, mes: number, d: number;
  if (m) [a, mes, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  else if ((m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(valor))) [d, mes, a] = [Number(m[1]), Number(m[2]), Number(m[3])];
  else throw new ErroFerramenta(`"${campo}" precisa estar no formato AAAA-MM-DD.`);
  const data = new Date(Date.UTC(a, mes - 1, d));
  if (data.getUTCMonth() !== mes - 1) throw new ErroFerramenta(`"${campo}" não é uma data válida.`);
  return data;
}

function hora(valor: string | null, campo: string): [number, number] | null {
  if (!valor) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(valor);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) throw new ErroFerramenta(`"${campo}" precisa estar no formato HH:MM.`);
  return [Number(m[1]), Number(m[2])];
}

/** Agora em Belém, na convenção "hora de parede como UTC". */
function agoraParede(): Date {
  const a = new Date();
  return new Date(Date.UTC(a.getFullYear(), a.getMonth(), a.getDate(), a.getHours(), a.getMinutes()));
}

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const digitos = (s: string) => s.replace(/\D/g, "");

function quandoPrazo(dataFinal: Date) {
  const dias = diasAte(dataFinal);
  return dias === 0 ? "hoje" : dias === 1 ? "amanhã" : dias < 0 ? `venceu há ${-dias} dia(s)` : `em ${dias} dias`;
}

function nomeCliente(p: { cliente: { nome: string }; outrosClientes?: { cliente: { nome: string } }[] }) {
  return [p.cliente.nome, ...(p.outrosClientes ?? []).map((o) => o.cliente.nome)].join(", ");
}

const incluirProcesso = {
  select: {
    id: true,
    numeroProcesso: true,
    cliente: { select: { nome: true } },
    outrosClientes: { select: { cliente: { select: { nome: true } } } },
  },
} as const;

type ProcessoResumo = {
  id: string;
  numeroProcesso: string | null;
  cliente: { nome: string };
  outrosClientes: { cliente: { nome: string } }[];
};

const processoCurto = (p: ProcessoResumo) => ({
  processo_id: p.id,
  numero: p.numeroProcesso ?? "(sem número)",
  cliente: nomeCliente(p),
});

function prazoParaSaida(p: {
  id: string;
  tipo: string;
  dataFinal: Date;
  status: string;
  aConferir: boolean;
  observacoes: string | null;
  processo: ProcessoResumo;
}) {
  const audiencia = p.tipo === "AUDIENCIA";
  return {
    prazo_id: p.id,
    tipo: LABEL_TIPO_PRAZO[p.tipo] ?? p.tipo,
    vencimento: formatarData(p.dataFinal) + (audiencia ? ` às ${formatarHorario(p.dataFinal)}` : ""),
    quando: quandoPrazo(p.dataFinal),
    situacao: LABEL_STATUS_PRAZO[p.status] ?? p.status,
    a_conferir: p.aConferir || undefined,
    observacoes: p.observacoes ?? undefined,
    ...processoCurto(p.processo),
  };
}

function revalidarTudo(...caminhos: string[]) {
  for (const c of ["/", "/prazos", "/publicacoes", "/agenda", ...caminhos]) {
    try {
      revalidatePath(c);
    } catch {
      // fora de uma requisição do Next (testes): nada a revalidar
    }
  }
}

// ---------- consultas ----------

async function resumoDoDia() {
  const hoje = new Date(hojeUtc());
  const em7 = new Date(hojeUtc() + 8 * UM_DIA);
  const [prazos, vencidos, publicacoesNaoLidas, aConferir, compromissos] = await Promise.all([
    prisma.prazo.findMany({
      where: { status: "PENDENTE", dataFinal: { gte: hoje, lt: em7 } },
      orderBy: { dataFinal: "asc" },
      include: { processo: incluirProcesso },
    }),
    prisma.prazo.count({ where: { status: "PENDENTE", tipo: { not: "AUDIENCIA" }, dataFinal: { lt: hoje } } }),
    prisma.publicacao.count({ where: { lida: false } }),
    prisma.prazo.count({ where: { aConferir: true, status: "PENDENTE" } }),
    prisma.compromisso.findMany({
      where: { status: "AGENDADO", inicio: { gte: hoje, lt: em7 } },
      orderBy: { inicio: "asc" },
      include: { cliente: { select: { nome: true } } },
    }),
  ]);
  return {
    hoje: formatarData(hoje),
    prazos_proximos_7_dias: prazos.filter((p) => p.tipo !== "AUDIENCIA").map(prazoParaSaida),
    audiencias_proximos_7_dias: prazos.filter((p) => p.tipo === "AUDIENCIA").map(prazoParaSaida),
    compromissos_proximos_7_dias: compromissos.map((c) => ({
      compromisso_id: c.id,
      tipo: c.tipo === "REUNIAO" ? "Reunião" : "Diligência",
      titulo: c.titulo,
      quando: `${formatarData(c.inicio)} às ${formatarHorario(c.inicio)}`,
      cliente: c.cliente?.nome,
      local: c.local ?? undefined,
    })),
    prazos_vencidos_sem_baixa: vencidos,
    publicacoes_nao_lidas: publicacoesNaoLidas,
    prazos_gerados_automaticamente_a_conferir: aConferir,
  };
}

async function listarPrazos(args: Json) {
  const dias = inteiro(args, "dias", 15, 1, 365);
  const incluirVencidos = booleano(args, "incluir_vencidos", true);
  const hoje = hojeUtc();
  const prazos = await prisma.prazo.findMany({
    where: {
      status: "PENDENTE",
      tipo: { not: "AUDIENCIA" },
      dataFinal: { ...(incluirVencidos ? {} : { gte: new Date(hoje) }), lt: new Date(hoje + (dias + 1) * UM_DIA) },
    },
    orderBy: { dataFinal: "asc" },
    take: 200,
    include: { processo: incluirProcesso },
  });
  return { periodo: `até ${formatarData(new Date(hoje + dias * UM_DIA))}`, total: prazos.length, prazos: prazos.map(prazoParaSaida) };
}

async function listarAgenda(args: Json) {
  const de = dia(texto(args, "de"), "de") ?? new Date(hojeUtc());
  const ate = dia(texto(args, "ate"), "ate") ?? new Date(de.getTime() + 6 * UM_DIA);
  if (ate < de) throw new ErroFerramenta('"ate" precisa ser depois de "de".');
  if (ate.getTime() - de.getTime() > 92 * UM_DIA) throw new ErroFerramenta("Consulte no máximo 3 meses por vez.");
  const fim = new Date(ate.getTime() + UM_DIA);
  const [audiencias, compromissos] = await Promise.all([
    prisma.prazo.findMany({
      where: { tipo: "AUDIENCIA", status: "PENDENTE", dataFinal: { gte: de, lt: fim } },
      orderBy: { dataFinal: "asc" },
      include: { processo: incluirProcesso },
    }),
    prisma.compromisso.findMany({
      where: { status: { not: "CANCELADO" }, inicio: { gte: de, lt: fim } },
      orderBy: { inicio: "asc" },
      include: { cliente: { select: { nome: true } }, processo: { select: { numeroProcesso: true } } },
    }),
  ]);
  const itens = [
    ...audiencias.map((a) => ({
      ordem: a.dataFinal.getTime(),
      tipo: "Audiência",
      quando: `${formatarData(a.dataFinal)} às ${formatarHorario(a.dataFinal)}`,
      modalidade: a.modalidadeAudiencia ?? undefined,
      link: a.linkAudiencia ?? undefined,
      prazo_id: a.id,
      ...processoCurto(a.processo),
    })),
    ...compromissos.map((c) => ({
      ordem: c.inicio.getTime(),
      tipo: c.tipo === "REUNIAO" ? "Reunião" : "Diligência",
      quando: `${formatarData(c.inicio)} às ${formatarHorario(c.inicio)}${c.fim ? ` até ${formatarHorario(c.fim)}` : ""}`,
      titulo: c.titulo,
      situacao: c.status === "REALIZADO" ? "Realizado" : "Agendado",
      local: c.local ?? undefined,
      link: c.link ?? undefined,
      cliente: c.cliente?.nome,
      numero: c.processo?.numeroProcesso ?? undefined,
      compromisso_id: c.id,
    })),
  ]
    .sort((a, b) => a.ordem - b.ordem)
    .map((item) => {
      const resto: Partial<typeof item> = { ...item };
      delete resto.ordem;
      return resto;
    });
  return { de: formatarData(de), ate: formatarData(ate), total: itens.length, agenda: itens };
}

async function listarPublicacoes(args: Json) {
  const somenteNaoLidas = booleano(args, "somente_nao_lidas", true);
  const limite = inteiro(args, "limite", 20, 1, 100);
  const publicacoes = await prisma.publicacao.findMany({
    where: somenteNaoLidas ? { lida: false } : {},
    orderBy: { dataPublicacao: "desc" },
    take: limite,
    include: { processo: incluirProcesso, prazos: { select: { id: true } } },
  });
  return {
    total: publicacoes.length,
    publicacoes: publicacoes.map((p) => ({
      publicacao_id: p.id,
      data: formatarData(p.dataPublicacao),
      orgao: p.tribunalOrgao,
      lida: p.lida,
      numero: p.numeroProcessoIdentificado ?? undefined,
      vinculada_ao_processo: p.processo ? processoCurto(p.processo) : "não vinculada",
      prazos_gerados: p.prazos.length,
      prazo_a_definir: p.prazoADefinir || undefined,
      trecho: p.textoPublicacao.replace(/\s+/g, " ").slice(0, 500) + (p.textoPublicacao.length > 500 ? "…" : ""),
    })),
  };
}

async function lerPublicacao(args: Json) {
  const id = texto(args, "publicacao_id", true)!;
  const p = await prisma.publicacao.findUnique({
    where: { id },
    include: { processo: incluirProcesso, prazos: { include: { processo: incluirProcesso } } },
  });
  if (!p) throw new ErroFerramenta("Publicação não encontrada.");
  return {
    publicacao_id: p.id,
    data: formatarData(p.dataPublicacao),
    orgao: p.tribunalOrgao,
    lida: p.lida,
    numero: p.numeroProcessoIdentificado ?? undefined,
    vinculada_ao_processo: p.processo ? processoCurto(p.processo) : "não vinculada",
    observacao_prazo: p.observacaoPrazo ?? undefined,
    prazos_gerados: p.prazos.map(prazoParaSaida),
    texto: p.textoPublicacao.slice(0, 20000),
  };
}

async function buscarProcessos(args: Json) {
  const termo = texto(args, "termo", true, 200)!;
  const alvo = semAcento(termo);
  const alvoDigitos = digitos(termo);
  const incluirEncerrados = booleano(args, "incluir_encerrados", false);
  const processos = await prisma.processo.findMany({
    where: incluirEncerrados ? {} : { status: { in: ["ATIVO", "SUSPENSO"] } },
    select: {
      id: true,
      numeroProcesso: true,
      area: true,
      areaOutraDescricao: true,
      status: true,
      vara: true,
      comarca: true,
      resumo: true,
      cliente: { select: { nome: true } },
      outrosClientes: { select: { cliente: { select: { nome: true } } } },
    },
  });
  const achados = processos.filter((p) => {
    if (alvoDigitos.length >= 7 && digitos(p.numeroProcesso ?? "").includes(alvoDigitos)) return true;
    return semAcento([nomeCliente(p), p.numeroProcesso ?? "", p.resumo ?? "", p.vara ?? "", p.comarca ?? ""].join(" ")).includes(alvo);
  });
  return {
    total: achados.length,
    processos: achados.slice(0, 30).map((p) => ({
      ...processoCurto(p),
      area: formatarArea(p.area, p.areaOutraDescricao),
      situacao: LABEL_STATUS_PROCESSO[p.status] ?? p.status,
      vara: [p.vara, p.comarca].filter(Boolean).join(" — ") || undefined,
    })),
  };
}

async function detalharProcesso(args: Json) {
  const id = texto(args, "processo_id", true)!;
  const p = await prisma.processo.findUnique({
    where: { id },
    include: {
      cliente: { select: { id: true, nome: true } },
      outrosClientes: { select: { cliente: { select: { id: true, nome: true } } } },
      prazos: { where: { status: "PENDENTE" }, orderBy: { dataFinal: "asc" }, include: { processo: incluirProcesso } },
      andamentos: { orderBy: { data: "desc" }, take: 10 },
      publicacoes: { orderBy: { dataPublicacao: "desc" }, take: 5, select: { id: true, dataPublicacao: true, lida: true } },
    },
  });
  if (!p) throw new ErroFerramenta("Processo não encontrado.");
  return {
    processo_id: p.id,
    numero: p.numeroProcesso ?? "(sem número)",
    clientes: [p.cliente, ...p.outrosClientes.map((o) => o.cliente)].map((c) => ({ cliente_id: c.id, nome: c.nome })),
    area: formatarArea(p.area, p.areaOutraDescricao),
    situacao: LABEL_STATUS_PROCESSO[p.status] ?? p.status,
    tribunal: p.tribunal ?? undefined,
    vara: [p.vara, p.comarca].filter(Boolean).join(" — ") || undefined,
    polo_do_cliente: p.poloCliente ?? undefined,
    resumo: p.resumo ?? undefined,
    prazos_pendentes: p.prazos.map(prazoParaSaida),
    ultimos_andamentos: p.andamentos.map((a) => ({
      data: formatarData(a.data),
      tipo: LABEL_TIPO_ANDAMENTO[a.tipo] ?? a.tipo,
      descricao: a.descricao.slice(0, 1500),
    })),
    ultimas_publicacoes: p.publicacoes.map((pub) => ({ publicacao_id: pub.id, data: formatarData(pub.dataPublicacao), lida: pub.lida })),
  };
}

async function buscarClientes(args: Json) {
  const termo = semAcento(texto(args, "termo", true, 200)!);
  const clientes = await prisma.cliente.findMany({
    select: {
      id: true,
      nome: true,
      telefone: true,
      email: true,
      processos: { where: { status: { in: ["ATIVO", "SUSPENSO"] } }, select: { id: true, numeroProcesso: true } },
    },
    orderBy: { nome: "asc" },
  });
  const achados = clientes.filter((c) => semAcento(c.nome).includes(termo)).slice(0, 30);
  return {
    total: achados.length,
    clientes: achados.map((c) => ({
      cliente_id: c.id,
      nome: c.nome,
      telefone: c.telefone ?? undefined,
      email: c.email ?? undefined,
      processos_ativos: c.processos.map((p) => ({ processo_id: p.id, numero: p.numeroProcesso ?? "(sem número)" })),
    })),
  };
}

// ---------- ações ----------

async function marcarPublicacaoLida(args: Json) {
  const id = texto(args, "publicacao_id", true)!;
  const p = await prisma.publicacao.findUnique({ where: { id }, select: { id: true, lida: true } });
  if (!p) throw new ErroFerramenta("Publicação não encontrada.");
  if (!p.lida) await prisma.publicacao.update({ where: { id }, data: { lida: true } });
  revalidarTudo(`/publicacoes/${id}`);
  return { ok: true, mensagem: p.lida ? "A publicação já estava lida." : "Publicação marcada como lida." };
}

async function marcarPrazoCumprido(args: Json) {
  const id = texto(args, "prazo_id", true)!;
  const p = await prisma.prazo.findUnique({ where: { id }, include: { processo: incluirProcesso } });
  if (!p) throw new ErroFerramenta("Prazo não encontrado.");
  if (p.status !== "PENDENTE") throw new ErroFerramenta(`Este prazo não está pendente (situação: ${LABEL_STATUS_PRAZO[p.status]}).`);
  await prisma.prazo.update({ where: { id }, data: { status: "CUMPRIDO", aConferir: false } });
  revalidarTudo(`/processos/${p.processoId}`, `/prazos/${id}`);
  return { ok: true, mensagem: "Prazo marcado como cumprido.", prazo: prazoParaSaida({ ...p, status: "CUMPRIDO" }) };
}

async function confirmarPrazo(args: Json) {
  const id = texto(args, "prazo_id", true)!;
  const p = await prisma.prazo.findUnique({ where: { id }, include: { processo: incluirProcesso } });
  if (!p) throw new ErroFerramenta("Prazo não encontrado.");
  if (!p.aConferir) return { ok: true, mensagem: "Este prazo já estava conferido." };
  await prisma.prazo.update({ where: { id }, data: { aConferir: false } });
  revalidarTudo(`/processos/${p.processoId}`, `/prazos/${id}`);
  return { ok: true, mensagem: "Prazo conferido (saiu da lista 'a conferir').", prazo: prazoParaSaida({ ...p, aConferir: false }) };
}

const TIPOS_PRAZO = ["PETICAO", "RECURSO", "MANIFESTACAO", "OUTRO"] as const;

async function criarPrazo(args: Json) {
  const processoId = texto(args, "processo_id", true)!;
  const tipoTexto = (texto(args, "tipo") ?? "OUTRO").toUpperCase();
  const tipo = (TIPOS_PRAZO as readonly string[]).includes(tipoTexto) ? (tipoTexto as (typeof TIPOS_PRAZO)[number]) : null;
  if (!tipo) throw new ErroFerramenta(`"tipo" precisa ser um de: ${TIPOS_PRAZO.join(", ")}. Audiência se cadastra pelo sistema.`);
  const dataFinal = dia(texto(args, "vencimento", true), "vencimento")!;
  if (dataFinal.getTime() < hojeUtc() - 30 * UM_DIA) throw new ErroFerramenta("O vencimento está muito no passado.");
  const descricao = texto(args, "descricao", true, 1000)!;
  const processo = await prisma.processo.findUnique({ where: { id: processoId }, select: { id: true } });
  if (!processo) throw new ErroFerramenta("Processo não encontrado.");
  const prazo = await prisma.prazo.create({
    data: {
      processoId,
      tipo,
      dataFinal,
      // Fica "a conferir": o advogado confere a contagem na tela de Prazos.
      aConferir: true,
      observacoes: `${descricao}\n(Criado pelo assistente de IA — conferir a contagem.)`,
    },
    include: { processo: incluirProcesso },
  });
  revalidarTudo(`/processos/${processoId}`);
  return { ok: true, mensagem: "Prazo criado e marcado 'a conferir' no sistema.", prazo: prazoParaSaida(prazo) };
}

const TIPOS_ANDAMENTO = ["DESPACHO", "DECISAO", "SENTENCA", "AUDIENCIA_REALIZADA", "INTIMACAO", "MANIFESTACAO_PROTOCOLADA", "OUTRO"] as const;

async function registrarAndamento(args: Json) {
  const processoId = texto(args, "processo_id", true)!;
  const descricao = texto(args, "descricao", true, 4000)!;
  const tipoTexto = (texto(args, "tipo") ?? "OUTRO").toUpperCase();
  const tipo = (TIPOS_ANDAMENTO as readonly string[]).includes(tipoTexto) ? (tipoTexto as (typeof TIPOS_ANDAMENTO)[number]) : "OUTRO";
  const data = dia(texto(args, "data"), "data") ?? new Date(hojeUtc());
  const processo = await prisma.processo.findUnique({ where: { id: processoId }, ...incluirProcesso });
  if (!processo) throw new ErroFerramenta("Processo não encontrado.");
  const andamento = await prisma.andamento.create({
    data: { processoId, tipo, data, descricao, origem: "ASSISTENTE" },
  });
  revalidarTudo(`/processos/${processoId}`);
  return {
    ok: true,
    mensagem: "Andamento registrado.",
    andamento: { andamento_id: andamento.id, data: formatarData(data), tipo: LABEL_TIPO_ANDAMENTO[tipo], ...processoCurto(processo) },
  };
}

async function agendarCompromisso(args: Json) {
  const tipo = (texto(args, "tipo") ?? "REUNIAO").toUpperCase() === "DILIGENCIA" ? "DILIGENCIA" : "REUNIAO";
  const data = dia(texto(args, "data", true), "data")!;
  const inicioHora = hora(texto(args, "hora_inicio", true), "hora_inicio")!;
  const fimHora = hora(texto(args, "hora_fim"), "hora_fim");
  const inicio = new Date(data.getTime() + (inicioHora[0] * 60 + inicioHora[1]) * 60_000);
  const fim = fimHora ? new Date(data.getTime() + (fimHora[0] * 60 + fimHora[1]) * 60_000) : null;
  if (fim && fim <= inicio) throw new ErroFerramenta("O horário de término precisa ser depois do início.");
  if (inicio < agoraParede()) throw new ErroFerramenta("Esse horário já passou.");
  const processoId = texto(args, "processo_id");
  let clienteId = texto(args, "cliente_id");
  if (processoId) {
    const processo = await prisma.processo.findUnique({ where: { id: processoId }, select: { clienteId: true } });
    if (!processo) throw new ErroFerramenta("Processo não encontrado.");
    clienteId = processo.clienteId;
  } else if (clienteId && !(await prisma.cliente.findUnique({ where: { id: clienteId }, select: { id: true } }))) {
    throw new ErroFerramenta("Cliente não encontrado.");
  }
  const compromisso = await prisma.compromisso.create({
    data: {
      tipo,
      titulo: texto(args, "titulo", false, 200) ?? (tipo === "REUNIAO" ? "Reunião" : "Diligência"),
      inicio,
      fim,
      local: texto(args, "local", false, 300),
      link: tipo === "REUNIAO" ? texto(args, "link", false, 500) : null,
      clienteId,
      processoId,
      observacoes: [texto(args, "observacoes", false, 2000), "(Agendado pelo assistente de IA.)"].filter(Boolean).join("\n"),
    },
  });
  revalidarTudo(...(processoId ? [`/processos/${processoId}`] : []));
  return {
    ok: true,
    mensagem: "Compromisso agendado.",
    compromisso: {
      compromisso_id: compromisso.id,
      titulo: compromisso.titulo,
      quando: `${formatarData(inicio)} às ${formatarHorario(inicio)}${fim ? ` até ${formatarHorario(fim)}` : ""}`,
    },
  };
}


// ---------- o que pede atenção e financeiro ----------

async function pedeAtencao() {
  const r = await pontosDeAtencao();
  const grav = (g: string) => (g === "critico" ? "crítico" : "atenção");
  return {
    total: r.total,
    processos_parados: r.parados.map((p) => ({
      processo_id: p.id,
      numero: p.numeroProcesso ?? "(sem número)",
      cliente: p.cliente,
      ultima_movimentacao: `${formatarData(p.ultimaMovimentacao)} (${p.origem})`,
      dias_parado: p.dias,
      gravidade: grav(p.gravidade),
    })),
    administrativos_parados: r.administrativosParados.map((p) => ({
      processo_administrativo_id: p.id,
      protocolo: p.numeroProtocolo ?? "(sem protocolo)",
      cliente: p.cliente,
      situacao: LABEL_STATUS_PROCESSO_ADMINISTRATIVO[p.status] ?? p.status,
      ultima_movimentacao: formatarData(p.ultimaMovimentacao),
      dias_parado: p.dias,
      gravidade: grav(p.gravidade),
    })),
    decisoes_sem_prazo: r.decisoesSemPrazo.map((d) => ({
      publicacao_id: d.id,
      data: formatarData(d.dataPublicacao),
      decisao: rotuloDecisao(d.decisao),
      processo_id: d.processoId,
      numero: d.numeroProcesso ?? "(sem número)",
      cliente: d.cliente,
    })),
    publicacoes_esquecidas: r.publicacoesEsquecidas.map((p) => ({
      publicacao_id: p.id,
      data: formatarData(p.dataPublicacao),
      cliente: p.cliente ?? "não vinculada",
      dias_sem_ler: p.dias,
    })),
    cadastros_incompletos: r.incompletos.map((p) => ({ processo_id: p.id, cliente: p.cliente, falta: p.falta.join(", ") })),
  };
}

const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

async function resumoFinanceiro(args: Json) {
  const dias = inteiro(args, "dias", 30, 1, 180);
  const hoje = hojeUtc();
  const limite = new Date(hoje + (dias + 1) * UM_DIA);
  const processoDoHonorario = { honorario: { select: { tipo: true, processo: incluirProcesso } } } as const;
  const [parcelas, alvaras, sucumbencias] = await Promise.all([
    prisma.parcela.findMany({
      where: { status: { not: "PAGO" }, vencimento: { lt: limite } },
      orderBy: { vencimento: "asc" },
      take: 300,
      include: processoDoHonorario,
    }),
    prisma.alvara.findMany({
      where: { status: "AGUARDANDO_REPASSE" },
      orderBy: { dataRecebimento: "asc" },
      include: { processo: incluirProcesso },
    }),
    prisma.honorarioSucumbencial.findMany({
      where: { status: { in: ["DEFINIDO", "EM_EXECUCAO"] } },
      include: { processo: incluirProcesso },
    }),
  ]);
  const parcela = (p: (typeof parcelas)[number]) => ({
    parcela: p.numero,
    valor: reais(p.valor),
    vencimento: formatarData(p.vencimento),
    quando: quandoPrazo(p.vencimento),
    ...processoCurto(p.honorario.processo),
  });
  const atrasadas = parcelas.filter((p) => diasAte(p.vencimento) < 0);
  const aVencer = parcelas.filter((p) => diasAte(p.vencimento) >= 0);
  const soma = (l: { valor: number }[]) => reais(l.reduce((t, x) => t + x.valor, 0));
  return {
    parcelas_atrasadas: { total: soma(atrasadas), quantidade: atrasadas.length, itens: atrasadas.map(parcela) },
    parcelas_a_vencer: { periodo: `próximos ${dias} dias`, total: soma(aVencer), quantidade: aVencer.length, itens: aVencer.map(parcela) },
    alvaras_aguardando_repasse: alvaras.map((a) => {
      const desde = a.dataRecebimento ? diasDesde(a.dataRecebimento) : null;
      return {
        valor_a_repassar_ao_cliente: reais(a.valorRepassado),
        valor_retido_pelo_escritorio: reais(a.valorRetido),
        recebido_em: a.dataRecebimento ? formatarData(a.dataRecebimento) : "não informado",
        dias_aguardando: desde ?? undefined,
        atrasado: desde !== null && desde > DIAS_ALERTA_ALVARA ? true : undefined,
        ...processoCurto(a.processo),
      };
    }),
    sucumbencia_a_receber: sucumbencias.map((h) => ({
      situacao: h.status === "DEFINIDO" ? "Definida" : "Em execução",
      valor: h.valorDefinido != null ? reais(h.valorDefinido) : h.valorEstimado != null ? `${reais(h.valorEstimado)} (estimado)` : "não informado",
      forma: h.formaRecebimento ?? undefined,
      ...processoCurto(h.processo),
    })),
  };
}

// ---------- rascunho de atualização ao cliente ----------

async function rascunhoAtualizacaoCliente(args: Json) {
  const processoId = texto(args, "processo_id");
  const processoAdministrativoId = texto(args, "processo_administrativo_id");
  if (!processoId === !processoAdministrativoId) {
    throw new ErroFerramenta('Informe "processo_id" (judicial) ou "processo_administrativo_id" — um dos dois.');
  }
  const mensagemWhatsapp = texto(args, "mensagem_whatsapp", false, 2000) ?? "";
  const assuntoEmail = texto(args, "assunto_email", false, 200) ?? "";
  const corpoEmail = texto(args, "corpo_email", false, 8000) ?? "";
  if (!mensagemWhatsapp && !corpoEmail) throw new ErroFerramenta("Escreva a mensagem de WhatsApp, o e-mail ou os dois.");
  const resumoInterno = texto(args, "resumo_interno", false, 1500);

  if (processoId && !(await prisma.processo.findUnique({ where: { id: processoId }, select: { id: true } }))) {
    throw new ErroFerramenta("Processo não encontrado.");
  }
  if (
    processoAdministrativoId &&
    !(await prisma.processoAdministrativo.findUnique({ where: { id: processoAdministrativoId }, select: { id: true } }))
  ) {
    throw new ErroFerramenta("Processo administrativo não encontrado.");
  }
  const rascunho = await prisma.atualizacaoCliente.create({
    data: { processoId, processoAdministrativoId, origem: "ASSISTENTE", mensagemWhatsapp, assuntoEmail, corpoEmail, resumoInterno },
  });
  const base = processoId ? `/processos/${processoId}` : `/processos-administrativos/${processoAdministrativoId}`;
  const caminho = `${base}/atualizacoes/${rascunho.id}`;
  const config = await prisma.configuracaoAssistentes.findUnique({ where: { id: 1 } });
  revalidarTudo(base);
  return {
    ok: true,
    mensagem:
      "Rascunho salvo no sistema. Nada foi enviado ao cliente: o advogado revisa e envia pela tela de atualização.",
    abrir_para_revisar: config?.enderecoPublico ? `${config.enderecoPublico}${caminho}` : caminho,
  };
}

// ---------- catálogo ----------

const objeto = (properties: Json, required: string[] = []) => ({
  type: "object",
  properties,
  ...(required.length ? { required } : {}),
  additionalProperties: false,
});
const str = (description: string, extra: Json = {}) => ({ type: "string", description, ...extra });

export const FERRAMENTAS: Ferramenta[] = [
  {
    name: "resumo_do_dia",
    title: "Resumo do dia",
    description:
      "Panorama do escritório: prazos e audiências dos próximos 7 dias, reuniões/diligências, prazos vencidos sem baixa, publicações do DJEN não lidas e prazos gerados automaticamente que ainda precisam ser conferidos. Bom ponto de partida.",
    acao: false,
    inputSchema: objeto({}),
    executar: resumoDoDia,
  },
  {
    name: "listar_prazos",
    title: "Listar prazos pendentes",
    description: "Prazos processuais pendentes (não inclui audiências), do mais próximo ao mais distante.",
    acao: false,
    inputSchema: objeto({
      dias: { type: "integer", description: "Quantos dias à frente olhar (padrão 15).", minimum: 1, maximum: 365 },
      incluir_vencidos: { type: "boolean", description: "Incluir os já vencidos e ainda sem baixa (padrão true)." },
    }),
    executar: listarPrazos,
  },
  {
    name: "listar_agenda",
    title: "Agenda",
    description: "Audiências, reuniões e diligências num período (padrão: os próximos 7 dias). Horários de Belém (UTC−3).",
    acao: false,
    inputSchema: objeto({
      de: str("Primeiro dia, AAAA-MM-DD (padrão: hoje)."),
      ate: str("Último dia, AAAA-MM-DD (padrão: 6 dias depois de 'de')."),
    }),
    executar: listarAgenda,
  },
  {
    name: "listar_publicacoes",
    title: "Publicações do DJEN",
    description: "Publicações recebidas do Diário de Justiça Eletrônico Nacional, das mais recentes para as mais antigas, com um trecho de cada.",
    acao: false,
    inputSchema: objeto({
      somente_nao_lidas: { type: "boolean", description: "Só as não lidas (padrão true)." },
      limite: { type: "integer", description: "Máximo de publicações (padrão 20).", minimum: 1, maximum: 100 },
    }),
    executar: listarPublicacoes,
  },
  {
    name: "ler_publicacao",
    title: "Ler publicação",
    description: "Texto completo de uma publicação do DJEN e os prazos que o sistema gerou a partir dela.",
    acao: false,
    inputSchema: objeto({ publicacao_id: str("ID da publicação (de listar_publicacoes).") }, ["publicacao_id"]),
    executar: lerPublicacao,
  },
  {
    name: "buscar_processos",
    title: "Buscar processos",
    description: "Procura processos judiciais pelo número (CNJ, com ou sem pontuação), nome do cliente, vara, comarca ou palavras do resumo.",
    acao: false,
    inputSchema: objeto(
      {
        termo: str("Número, nome do cliente ou palavra a procurar."),
        incluir_encerrados: { type: "boolean", description: "Incluir arquivados e encerrados (padrão false)." },
      },
      ["termo"]
    ),
    executar: buscarProcessos,
  },
  {
    name: "detalhar_processo",
    title: "Detalhes do processo",
    description: "Dados de um processo: clientes, vara, resumo, prazos pendentes, últimos andamentos e publicações.",
    acao: false,
    inputSchema: objeto({ processo_id: str("ID do processo (de buscar_processos).") }, ["processo_id"]),
    executar: detalharProcesso,
  },
  {
    name: "buscar_clientes",
    title: "Buscar clientes",
    description: "Procura clientes pelo nome e mostra telefone, e-mail e processos ativos.",
    acao: false,
    inputSchema: objeto({ termo: str("Nome ou parte do nome.") }, ["termo"]),
    executar: buscarClientes,
  },
  {
    name: "pede_atencao",
    title: "O que pede atenção",
    description:
      "Pontos da carteira que não aparecem como prazo mas viram problema se ninguém olhar: processos judiciais parados (90+ dias sem movimentação), administrativos parados (180+ dias), decisões publicadas sem prazo gerado, publicações não lidas há mais de 3 dias e cadastros incompletos. Bom para avisar o advogado proativamente.",
    acao: false,
    inputSchema: objeto({}),
    executar: pedeAtencao,
  },
  {
    name: "resumo_financeiro",
    title: "Resumo financeiro",
    description:
      "Honorários do escritório: parcelas atrasadas e a vencer, alvarás recebidos aguardando repasse ao cliente (atrasado após 7 dias) e honorários de sucumbência a receber. Só consulta. Valores sigilosos: não comente com terceiros nem com clientes.",
    acao: false,
    inputSchema: objeto({
      dias: { type: "integer", description: "Parcelas a vencer nos próximos N dias (padrão 30).", minimum: 1, maximum: 180 },
    }),
    executar: resumoFinanceiro,
  },
  {
    name: "marcar_publicacao_lida",
    title: "Marcar publicação como lida",
    description: "Marca uma publicação do DJEN como lida no sistema. Use só depois de o advogado ter visto o conteúdo ou pedido.",
    acao: true,
    inputSchema: objeto({ publicacao_id: str("ID da publicação.") }, ["publicacao_id"]),
    executar: marcarPublicacaoLida,
  },
  {
    name: "marcar_prazo_cumprido",
    title: "Dar baixa em prazo",
    description: "Marca um prazo pendente como cumprido. Só quando o advogado confirmar que a peça foi protocolada.",
    acao: true,
    inputSchema: objeto({ prazo_id: str("ID do prazo.") }, ["prazo_id"]),
    executar: marcarPrazoCumprido,
  },
  {
    name: "confirmar_prazo",
    title: "Conferir prazo automático",
    description: "Tira da lista 'a conferir' um prazo que o sistema gerou sozinho a partir de uma publicação, quando o advogado confirmar que a data está certa.",
    acao: true,
    inputSchema: objeto({ prazo_id: str("ID do prazo.") }, ["prazo_id"]),
    executar: confirmarPrazo,
  },
  {
    name: "criar_prazo",
    title: "Criar prazo",
    description:
      "Cria um prazo num processo com a data de vencimento já calculada. O prazo entra marcado 'a conferir' para o advogado revisar a contagem no sistema. Não serve para audiências.",
    acao: true,
    inputSchema: objeto(
      {
        processo_id: str("ID do processo."),
        tipo: str("Tipo do prazo.", { enum: [...TIPOS_PRAZO] }),
        vencimento: str("Data de vencimento, AAAA-MM-DD."),
        descricao: str("O que precisa ser feito (ex.: contrarrazões à apelação)."),
      },
      ["processo_id", "vencimento", "descricao"]
    ),
    executar: criarPrazo,
  },
  {
    name: "registrar_andamento",
    title: "Registrar andamento",
    description: "Registra um andamento (movimentação) no histórico de um processo.",
    acao: true,
    inputSchema: objeto(
      {
        processo_id: str("ID do processo."),
        descricao: str("Texto do andamento."),
        tipo: str("Tipo do andamento (padrão OUTRO).", { enum: [...TIPOS_ANDAMENTO] }),
        data: str("Data do andamento, AAAA-MM-DD (padrão: hoje)."),
      },
      ["processo_id", "descricao"]
    ),
    executar: registrarAndamento,
  },
  {
    name: "agendar_compromisso",
    title: "Agendar reunião ou diligência",
    description: "Coloca uma reunião ou diligência na agenda do escritório. Horários de Belém (UTC−3).",
    acao: true,
    inputSchema: objeto(
      {
        titulo: str("Título (ex.: Reunião com Maria sobre o acordo)."),
        tipo: str("REUNIAO (padrão) ou DILIGENCIA.", { enum: ["REUNIAO", "DILIGENCIA"] }),
        data: str("Dia, AAAA-MM-DD."),
        hora_inicio: str("Início, HH:MM."),
        hora_fim: str("Término, HH:MM (opcional)."),
        local: str("Local (opcional)."),
        link: str("Link da videochamada (opcional, só reunião)."),
        processo_id: str("ID do processo relacionado (opcional)."),
        cliente_id: str("ID do cliente (opcional; se houver processo, usa o cliente dele)."),
        observacoes: str("Observações (opcional)."),
      },
      ["data", "hora_inicio"]
    ),
    executar: agendarCompromisso,
  },
  {
    name: "rascunho_atualizacao_cliente",
    title: "Rascunho de atualização ao cliente",
    description:
      "Salva no sistema um RASCUNHO de mensagem ao cliente sobre o processo (WhatsApp e/ou e-mail). Não envia nada: o advogado revisa e envia pela tela. " +
      "Use detalhar_processo antes, para escrever só com base no que está no sistema. Regras: linguagem simples para leigo, explicando termos técnicos; " +
      "não invente datas, valores ou resultados; não prometa resultado nem preveja o desfecho; não inclua dados de terceiros (CPF, endereço, saúde); " +
      'trate o cliente pelo primeiro nome; WhatsApp com até ~700 caracteres, terminando com "Pastana Mota Advocacia"; ' +
      "e-mail em texto simples com saudação, explicação, próximo passo e despedida.",
    acao: true,
    inputSchema: objeto(
      {
        processo_id: str("ID do processo judicial (ou use processo_administrativo_id)."),
        processo_administrativo_id: str("ID do processo administrativo (INSS/Receita), em vez de processo_id."),
        mensagem_whatsapp: str("Texto para WhatsApp."),
        assunto_email: str("Assunto do e-mail."),
        corpo_email: str("Corpo do e-mail, texto simples."),
        resumo_interno: str("1 a 3 frases técnicas para o advogado (não vai ao cliente)."),
      },
      []
    ),
    executar: rascunhoAtualizacaoCliente,
  },
];
