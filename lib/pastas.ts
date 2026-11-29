import { existsSync, readdirSync } from "fs";
import { copyFile, mkdir, readdir, rename, stat } from "fs/promises";
import os from "os";
import path from "path";
import { prisma } from "@/lib/prisma";
import {
  formatarArea,
  LABEL_ORGAO_PROCESSO_ADMINISTRATIVO,
  LABEL_TIPO_PROCESSO_ADMINISTRATIVO,
} from "@/lib/formatacao";
import { caminhoAbsolutoAnexo } from "@/lib/anexos";

/**
 * Pasta do Escritório: uma pasta por cliente e, dentro dela, uma por
 * processo (judicial ou administrativo), com subpastas fixas.
 *
 *   Escritório/
 *   └─ Theila Souza Mendes/
 *      ├─ Documentos pessoais/
 *      ├─ Contratos e honorários/
 *      └─ 0801234-56.2025.8.14.0301 - Consumidor/
 *         ├─ Petições/  Documentos do processo/
 *         └─ Decisões e sentenças/  Atualizações ao cliente/
 *
 * A raiz fica em ConfiguracaoPastas (Configurações). O banco guarda o nome
 * da pasta do cliente (Cliente.pasta, relativo à raiz) e o da pasta do
 * processo (Processo.pasta / ProcessoAdministrativo.pasta, relativo à pasta
 * do cliente) — assim renomear o cliente move junto os processos.
 *
 * Tudo aqui é "melhor esforço": se a pasta não estiver configurada ou o
 * OneDrive estiver indisponível, o cadastro segue normalmente e só registra
 * o erro no log. Nada é apagado das pastas pelo sistema.
 */

export const SUBPASTAS_CLIENTE = ["Documentos pessoais", "Contratos e honorários"] as const;
export const SUBPASTAS_PROCESSO = [
  "Petições",
  "Documentos do processo",
  "Decisões e sentenças",
  "Atualizações ao cliente",
] as const;
export type SubpastaProcesso = (typeof SUBPASTAS_PROCESSO)[number];
export type SubpastaCliente = (typeof SUBPASTAS_CLIENTE)[number];

export type AlvoPasta =
  | { tipo: "cliente"; id: string }
  | { tipo: "processo"; id: string }
  | { tipo: "administrativo"; id: string };

/** Pasta sugerida: "Escritório" dentro do OneDrive do Mac, se houver; senão em Documentos. */
export function sugerirRaiz(): string {
  const cloud = path.join(os.homedir(), "Library", "CloudStorage");
  try {
    const onedrive = existsSync(cloud) ? readdirSync(cloud).find((nome) => nome.startsWith("OneDrive")) : undefined;
    if (onedrive) return path.join(cloud, onedrive, "Escritório");
  } catch {
    // sem acesso ao CloudStorage — cai no padrão abaixo
  }
  return path.join(os.homedir(), "Documents", "Escritório");
}

export async function raizEscritorio(): Promise<string | null> {
  const config = await prisma.configuracaoPastas.findUnique({ where: { id: 1 } });
  return config?.caminho ?? null;
}

/** Nome válido de pasta/arquivo no macOS e no OneDrive. */
export function nomeSeguro(texto: string): string {
  const limpo = texto
    .normalize("NFC")
    .replace(/[/\\:*?"<>|\u0000-\u001f]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, "");
  return (limpo || "Sem nome").slice(0, 120);
}

async function criarSubpastas(base: string, subpastas: readonly string[]) {
  await mkdir(base, { recursive: true });
  for (const sub of subpastas) await mkdir(path.join(base, sub), { recursive: true });
}

/**
 * Garante a pasta `desejada` dentro de `pai`: se a pasta antiga existir com
 * outro nome, renomeia (quando o novo nome está livre); senão cria.
 */
async function garantirPasta(pai: string, antiga: string | null, desejada: string, subpastas: readonly string[]) {
  const destino = path.join(pai, desejada);
  if (antiga && antiga !== desejada) {
    const origem = path.join(pai, antiga);
    if (existsSync(origem) && !existsSync(destino)) await rename(origem, destino);
  }
  await criarSubpastas(destino, subpastas);
  return destino;
}

function idCurto(id: string) {
  return id.slice(-5);
}

async function pastaDoCliente(clienteId: string): Promise<string | null> {
  const raiz = await raizEscritorio();
  if (!raiz) return null;
  const cliente = await prisma.cliente.findUnique({ where: { id: clienteId } });
  if (!cliente) return null;

  let desejada = nomeSeguro(cliente.nome);
  // Dois clientes com o mesmo nome: o segundo ganha um sufixo.
  const homonimo = await prisma.cliente.findFirst({
    where: { id: { not: clienteId }, pasta: desejada },
    select: { id: true },
  });
  if (homonimo) {
    const digitos = (cliente.cpfCnpj ?? "").replace(/\D/g, "");
    desejada = `${desejada} (${digitos ? digitos.slice(-4) : idCurto(cliente.id)})`;
  }

  const absoluta = await garantirPasta(raiz, cliente.pasta, desejada, SUBPASTAS_CLIENTE);
  if (cliente.pasta !== desejada) {
    await prisma.cliente.update({ where: { id: clienteId }, data: { pasta: desejada } });
  }
  return absoluta;
}

function nomePastaProcesso(p: { id: string; numeroProcesso: string | null; area: string; areaOutraDescricao: string | null }) {
  const area = formatarArea(p.area, p.areaOutraDescricao);
  return nomeSeguro(p.numeroProcesso ? `${p.numeroProcesso} - ${area}` : `Processo sem número - ${area} (${idCurto(p.id)})`);
}

function nomePastaAdministrativo(p: { id: string; orgao: string; tipo: string; numeroProtocolo: string | null }) {
  const base = `${LABEL_ORGAO_PROCESSO_ADMINISTRATIVO[p.orgao] ?? p.orgao} - ${LABEL_TIPO_PROCESSO_ADMINISTRATIVO[p.tipo] ?? p.tipo}`;
  return nomeSeguro(p.numeroProtocolo ? `${base} - ${p.numeroProtocolo}` : `${base} (${idCurto(p.id)})`);
}

async function pastaDoProcesso(processoId: string): Promise<string | null> {
  const processo = await prisma.processo.findUnique({ where: { id: processoId } });
  if (!processo) return null;
  const pastaCliente = await pastaDoCliente(processo.clienteId);
  if (!pastaCliente) return null;
  const desejada = nomePastaProcesso(processo);
  const absoluta = await garantirPasta(pastaCliente, processo.pasta, desejada, SUBPASTAS_PROCESSO);
  if (processo.pasta !== desejada) await prisma.processo.update({ where: { id: processoId }, data: { pasta: desejada } });
  return absoluta;
}

async function pastaDoAdministrativo(id: string): Promise<string | null> {
  const processo = await prisma.processoAdministrativo.findUnique({ where: { id } });
  if (!processo) return null;
  const pastaCliente = await pastaDoCliente(processo.clienteId);
  if (!pastaCliente) return null;
  const desejada = nomePastaAdministrativo(processo);
  const absoluta = await garantirPasta(pastaCliente, processo.pasta, desejada, SUBPASTAS_PROCESSO);
  if (processo.pasta !== desejada) {
    await prisma.processoAdministrativo.update({ where: { id }, data: { pasta: desejada } });
  }
  return absoluta;
}

/** Cria (ou renomeia) a pasta do cliente/processo e devolve o caminho absoluto. */
export async function garantirPastaDe(alvo: AlvoPasta): Promise<string | null> {
  if (alvo.tipo === "cliente") return pastaDoCliente(alvo.id);
  if (alvo.tipo === "processo") return pastaDoProcesso(alvo.id);
  return pastaDoAdministrativo(alvo.id);
}

/** Versão que nunca falha — para chamar depois de salvar um cadastro. */
export async function tentarGarantirPasta(alvo: AlvoPasta): Promise<void> {
  try {
    await garantirPastaDe(alvo);
  } catch (erro) {
    console.error(`Não foi possível criar a pasta (${alvo.tipo} ${alvo.id}):`, erro);
  }
}

/** Primeiro nome livre na pasta: "nome.pdf", "nome (2).pdf"… */
export function nomeLivre(pastaDestino: string, nomeDesejado: string): string {
  const { name, ext } = path.parse(nomeSeguro(nomeDesejado));
  for (let n = 1; ; n++) {
    const candidato = path.join(pastaDestino, n === 1 ? `${name}${ext}` : `${name} (${n})${ext}`);
    if (!existsSync(candidato)) return candidato;
  }
}

/** Copia um arquivo para a pasta, sem sobrescrever: mesmo nome e tamanho = já existe; senão "nome (2).pdf". */
async function copiarSemSobrescrever(origem: string, pastaDestino: string, nomeDesejado: string): Promise<boolean> {
  await mkdir(pastaDestino, { recursive: true });
  const { name, ext } = path.parse(nomeSeguro(nomeDesejado));
  const tamanho = (await stat(origem)).size;
  for (let n = 1; n < 100; n++) {
    const destino = path.join(pastaDestino, n === 1 ? `${name}${ext}` : `${name} (${n})${ext}`);
    if (!existsSync(destino)) {
      await copyFile(origem, destino);
      return true;
    }
    if ((await stat(destino)).size === tamanho) return false;
  }
  return false;
}

/**
 * Guarda na pasta do processo/cliente uma cópia de um anexo salvo pelo
 * sistema (storage/anexos). Nunca falha.
 */
export async function arquivarAnexoNaPasta(
  alvo: AlvoPasta,
  subpasta: SubpastaProcesso | SubpastaCliente,
  caminhoAnexo: string,
  nomeArquivo: string
): Promise<boolean> {
  try {
    const pasta = await garantirPastaDe(alvo);
    if (!pasta) return false;
    return await copiarSemSobrescrever(caminhoAbsolutoAnexo(caminhoAnexo), path.join(pasta, subpasta), nomeArquivo);
  } catch (erro) {
    console.error("Não foi possível copiar o anexo para a pasta do Escritório:", erro);
    return false;
  }
}

/** Subpasta para o arquivo de um andamento, pelo tipo do andamento. */
export function subpastaDoAndamento(tipo: string): SubpastaProcesso {
  return ["DECISAO", "SENTENCA", "JULGAMENTO_RECURSO"].includes(tipo) ? "Decisões e sentenças" : "Documentos do processo";
}

/** Resolve um caminho relativo à raiz, recusando qualquer coisa fora dela. */
export async function caminhoDentroDaRaiz(relativo: string): Promise<string | null> {
  const raiz = await raizEscritorio();
  if (!raiz) return null;
  const base = path.resolve(raiz);
  const alvo = path.resolve(base, relativo);
  return alvo === base || alvo.startsWith(base + path.sep) ? alvo : null;
}

export type ArquivoListado = { nome: string; relativo: string; tamanho: number; modificado: Date };
export type GrupoDocumentos = { pasta: string; relativo: string; arquivos: ArquivoListado[] };

async function listarArquivos(pastaAbs: string, raiz: string, profundidade = 3): Promise<ArquivoListado[]> {
  if (!existsSync(pastaAbs)) return [];
  const saida: ArquivoListado[] = [];
  for (const entrada of await readdir(pastaAbs, { withFileTypes: true })) {
    if (entrada.name.startsWith(".") || entrada.name.startsWith("~$")) continue;
    const absoluto = path.join(pastaAbs, entrada.name);
    if (entrada.isDirectory()) {
      if (profundidade > 1) saida.push(...(await listarArquivos(absoluto, raiz, profundidade - 1)));
    } else if (entrada.isFile()) {
      const info = await stat(absoluto);
      saida.push({ nome: path.relative(pastaAbs, absoluto), relativo: path.relative(raiz, absoluto), tamanho: info.size, modificado: info.mtime });
    }
  }
  return saida;
}

export type Documentos =
  | { situacao: "sem_configuracao" }
  | { situacao: "erro"; mensagem: string }
  | {
      situacao: "ok";
      pastaRelativa: string;
      grupos: GrupoDocumentos[];
      /** Só no cliente: pastas dos processos, com quantos arquivos têm. */
      processos?: { nome: string; relativo: string; total: number; href: string | null }[];
    };

/**
 * Lista os documentos da pasta do cliente ou do processo, por subpasta.
 * Arquivos soltos na pasta e subpastas criadas à mão aparecem em "Outros".
 */
export async function listarDocumentos(alvo: AlvoPasta): Promise<Documentos> {
  const raiz = await raizEscritorio();
  if (!raiz) return { situacao: "sem_configuracao" };
  try {
    const pasta = await garantirPastaDe(alvo);
    if (!pasta) return { situacao: "erro", mensagem: "Cadastro não encontrado." };
    const fixas: readonly string[] = alvo.tipo === "cliente" ? SUBPASTAS_CLIENTE : SUBPASTAS_PROCESSO;

    const grupos: GrupoDocumentos[] = [];
    for (const sub of fixas) {
      const abs = path.join(pasta, sub);
      grupos.push({ pasta: sub, relativo: path.relative(raiz, abs), arquivos: await listarArquivos(abs, raiz) });
    }

    // Pastas de processos (no cliente) não entram em "Outros".
    const [judiciais, administrativos] =
      alvo.tipo === "cliente"
        ? await Promise.all([
            prisma.processo.findMany({ where: { clienteId: alvo.id }, select: { id: true, pasta: true } }),
            prisma.processoAdministrativo.findMany({ where: { clienteId: alvo.id }, select: { id: true, pasta: true } }),
          ])
        : [[], []];
    const pastasDeProcesso = new Map<string, string>([
      ...judiciais.filter((p) => p.pasta).map((p) => [p.pasta!, `/processos/${p.id}?aba=documentos`] as [string, string]),
      ...administrativos.filter((p) => p.pasta).map((p) => [p.pasta!, `/processos-administrativos/${p.id}#documentos`] as [string, string]),
    ]);

    const outros: ArquivoListado[] = [];
    const processos: { nome: string; relativo: string; total: number; href: string | null }[] = [];
    for (const entrada of await readdir(pasta, { withFileTypes: true })) {
      if (entrada.name.startsWith(".") || fixas.includes(entrada.name)) continue;
      const abs = path.join(pasta, entrada.name);
      if (entrada.isDirectory()) {
        const arquivos = await listarArquivos(abs, raiz);
        if (alvo.tipo === "cliente") {
          processos.push({
            nome: entrada.name,
            relativo: path.relative(raiz, abs),
            total: arquivos.length,
            href: pastasDeProcesso.get(entrada.name) ?? null,
          });
        } else {
          outros.push(...arquivos.map((a) => ({ ...a, nome: path.join(entrada.name, a.nome) })));
        }
      } else if (entrada.isFile() && !entrada.name.startsWith("~$")) {
        const info = await stat(abs);
        outros.push({ nome: entrada.name, relativo: path.relative(raiz, abs), tamanho: info.size, modificado: info.mtime });
      }
    }
    if (outros.length) grupos.push({ pasta: "Outros", relativo: path.relative(raiz, pasta), arquivos: outros });

    for (const grupo of grupos) grupo.arquivos.sort((a, b) => b.modificado.getTime() - a.modificado.getTime());
    processos.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

    return {
      situacao: "ok",
      pastaRelativa: path.relative(raiz, pasta),
      grupos,
      ...(alvo.tipo === "cliente" ? { processos } : {}),
    };
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : "erro desconhecido";
    return {
      situacao: "erro",
      mensagem: /EPERM|EACCES|not permitted/i.test(mensagem)
        ? "O macOS bloqueou o acesso à pasta do Escritório. Libere o Node em Ajustes do Sistema → Privacidade e Segurança → Acesso Total ao Disco e reinicie o sistema."
        : `Não foi possível abrir a pasta do Escritório: ${mensagem}`,
    };
  }
}

export type ResumoSincronizacao = { clientes: number; processos: number; copiados: number; falhas: number };

/**
 * Cria as pastas de todos os clientes e processos e copia para elas os
 * anexos que já existem no sistema (andamentos, atualizações ao cliente,
 * alvarás e comprovantes de repasse). Pode rodar de novo sem duplicar.
 */
export async function sincronizarTodasAsPastas(): Promise<ResumoSincronizacao> {
  const resumo: ResumoSincronizacao = { clientes: 0, processos: 0, copiados: 0, falhas: 0 };
  const contar = async (promessa: Promise<unknown>, campo: "clientes" | "processos") => {
    try {
      if (await promessa) resumo[campo] += 1;
    } catch (erro) {
      resumo.falhas += 1;
      console.error("Falha ao criar pasta:", erro);
    }
  };

  for (const c of await prisma.cliente.findMany({ select: { id: true } })) await contar(pastaDoCliente(c.id), "clientes");
  for (const p of await prisma.processo.findMany({ select: { id: true } })) await contar(pastaDoProcesso(p.id), "processos");
  for (const p of await prisma.processoAdministrativo.findMany({ select: { id: true } }))
    await contar(pastaDoAdministrativo(p.id), "processos");

  const copiar = async (alvo: AlvoPasta, sub: SubpastaProcesso | SubpastaCliente, caminho: string, nome: string) => {
    if (!existsSync(caminhoAbsolutoAnexo(caminho))) return;
    if (await arquivarAnexoNaPasta(alvo, sub, caminho, nome)) resumo.copiados += 1;
  };

  const andamentos = await prisma.andamento.findMany({
    where: { arquivoCaminho: { not: null } },
    select: { tipo: true, data: true, arquivoCaminho: true, arquivoNome: true, processoId: true, processoAdministrativoId: true },
  });
  for (const a of andamentos) {
    const alvo: AlvoPasta | null = a.processoId
      ? { tipo: "processo", id: a.processoId }
      : a.processoAdministrativoId
        ? { tipo: "administrativo", id: a.processoAdministrativoId }
        : null;
    if (alvo) await copiar(alvo, subpastaDoAndamento(a.tipo), a.arquivoCaminho!, a.arquivoNome ?? "andamento.pdf");
  }

  const atualizacoes = await prisma.atualizacaoCliente.findMany({
    select: { arquivoCaminho: true, arquivoNome: true, processoId: true, processoAdministrativoId: true },
  });
  for (const a of atualizacoes) {
    const alvo: AlvoPasta | null = a.processoId
      ? { tipo: "processo", id: a.processoId }
      : a.processoAdministrativoId
        ? { tipo: "administrativo", id: a.processoAdministrativoId }
        : null;
    if (alvo) await copiar(alvo, "Atualizações ao cliente", a.arquivoCaminho, a.arquivoNome);
  }

  const alvaras = await prisma.alvara.findMany({
    select: {
      processoId: true,
      arquivoAlvaraCaminho: true,
      arquivoAlvaraNome: true,
      comprovanteRepasseCaminho: true,
      comprovanteRepasseNome: true,
    },
  });
  for (const a of alvaras) {
    const alvo: AlvoPasta = { tipo: "processo", id: a.processoId };
    if (a.arquivoAlvaraCaminho) {
      await copiar(alvo, "Documentos do processo", a.arquivoAlvaraCaminho, `Alvará - ${a.arquivoAlvaraNome ?? "alvara.pdf"}`);
    }
    if (a.comprovanteRepasseCaminho) {
      await copiar(
        alvo,
        "Documentos do processo",
        a.comprovanteRepasseCaminho,
        `Comprovante de repasse - ${a.comprovanteRepasseNome ?? "comprovante.pdf"}`
      );
    }
  }

  return resumo;
}
