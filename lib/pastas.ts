import { existsSync, readdirSync, statSync } from "fs";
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
 * Pasta do Escritório (ex.: no OneDrive): uma pasta por cliente e, dentro
 * dela, uma por processo (judicial ou administrativo).
 *
 * Dois modos convivem, cliente a cliente:
 *  - pasta criada pelo sistema: nome = nome do cliente, com as subpastas
 *    padrão (Documentos pessoais, Contratos e honorários; no processo:
 *    Petições, Documentos do processo, Decisões e sentenças, Atualizações
 *    ao cliente). Renomear o cliente renomeia a pasta.
 *  - pasta já existente, ligada pelo advogado (pastaManual): o sistema usa a
 *    pasta como está — não renomeia nem cria subpastas padrão nela. A pasta
 *    do processo é procurada pelo número dentro da pasta do cliente; se não
 *    houver, só é criada quando precisar guardar um arquivo.
 *
 * O banco guarda o nome da pasta do cliente (Cliente.pasta, relativo à
 * raiz) e o da pasta do processo (relativo à pasta do cliente). Tudo aqui é
 * "melhor esforço" e nada é apagado das pastas pelo sistema.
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

/** Forma comparável de um nome: sem acentos, minúsculas, só letras/números. */
export function nomeComparavel(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const PALAVRAS_IGNORADAS = new Set(["de", "da", "do", "das", "dos", "e", "ltda", "me", "sa", "eireli"]);

/** Semelhança entre o nome de uma pasta e o de um cliente (0 a 1). */
export function semelhancaDeNomes(pasta: string, cliente: string): number {
  const palavras = (t: string) => nomeComparavel(t).split(" ").filter((p) => p && !PALAVRAS_IGNORADAS.has(p));
  const a = palavras(pasta);
  const b = palavras(cliente);
  if (!a.length || !b.length) return 0;
  if (a.join(" ") === b.join(" ")) return 1;
  const comuns = a.filter((p) => b.includes(p)).length;
  // Só o nome idêntico vale 1; conter o nome (ex.: "Ana Barros - INSS") fica abaixo, como sugestão.
  const base = Math.min(0.95, comuns / Math.min(a.length, b.length));
  // O primeiro nome precisa bater para evitar "Maria Silva" × "João Silva".
  return a[0] === b[0] ? base : base * 0.5;
}

/** Subpastas imediatas (sem ocultas). */
export function subpastasDe(pastaAbs: string): string[] {
  if (!existsSync(pastaAbs)) return [];
  return readdirSync(pastaAbs, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith("."))
    .map((e) => e.name)
    .sort((x, y) => x.localeCompare(y, "pt-BR"));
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

export class PastaNaoEncontrada extends Error {}

async function pastaDoCliente(clienteId: string, criar: boolean): Promise<string | null> {
  const raiz = await raizEscritorio();
  if (!raiz) return null;
  const cliente = await prisma.cliente.findUnique({ where: { id: clienteId } });
  if (!cliente) return null;

  // Pasta existente ligada pelo advogado: usa como está.
  if (cliente.pastaManual && cliente.pasta) {
    const absoluta = path.join(raiz, cliente.pasta);
    if (existsSync(absoluta)) return absoluta;
    throw new PastaNaoEncontrada(
      `A pasta "${cliente.pasta}" não foi encontrada (foi renomeada ou movida no Finder?). Vincule de novo em Configurações → Vincular pastas.`
    );
  }

  // Sem pasta ainda: se já existe uma pasta com o mesmo nome do cliente, liga a ela.
  if (!cliente.pasta) {
    const usadas = new Set(
      (await prisma.cliente.findMany({ where: { pasta: { not: null } }, select: { pasta: true } })).map((c) => c.pasta)
    );
    const alvo = nomeComparavel(cliente.nome);
    const igual = subpastasDe(raiz).find((nome) => !usadas.has(nome) && nomeComparavel(nome) === alvo);
    if (igual) {
      await prisma.cliente.update({ where: { id: clienteId }, data: { pasta: igual, pastaManual: true } });
      return path.join(raiz, igual);
    }
  }

  if (!criar && !(cliente.pasta && existsSync(path.join(raiz, cliente.pasta)))) return null;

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

/** Subpasta cujo nome contém o número (só dígitos; no CNJ bastam os 13 primeiros). */
function procurarPorNumero(pastaCliente: string, numero: string | null, ocupadas: Set<string>): string | null {
  const digitos = (numero ?? "").replace(/\D/g, "");
  if (digitos.length < 6) return null;
  const chave = digitos.length === 20 ? digitos.slice(0, 13) : digitos;
  return subpastasDe(pastaCliente).find((nome) => !ocupadas.has(nome) && nome.replace(/\D/g, "").includes(chave)) ?? null;
}

type DadosPastaProcesso = { pasta: string | null; pastaManual: boolean; clienteId: string; numero: string | null; nome: string };

async function resolverPastaDeProcesso(
  dados: DadosPastaProcesso,
  criar: boolean,
  salvar: (pasta: string, manual: boolean) => Promise<unknown>,
  ocupadasNoCliente: () => Promise<Set<string>>
): Promise<string | null> {
  const pastaCliente = await pastaDoCliente(dados.clienteId, criar);
  if (!pastaCliente) return null;

  if (dados.pastaManual && dados.pasta) {
    const absoluta = path.join(pastaCliente, dados.pasta);
    if (existsSync(absoluta)) return absoluta;
    throw new PastaNaoEncontrada(`A pasta do processo "${dados.pasta}" não foi encontrada dentro da pasta do cliente.`);
  }

  const cliente = await prisma.cliente.findUnique({ where: { id: dados.clienteId }, select: { pastaManual: true } });
  if (cliente?.pastaManual) {
    // Pasta do cliente organizada pelo advogado: procura a do processo pelo número.
    if (dados.pasta && existsSync(path.join(pastaCliente, dados.pasta))) return path.join(pastaCliente, dados.pasta);
    const achada = procurarPorNumero(pastaCliente, dados.numero, await ocupadasNoCliente());
    if (achada) {
      await salvar(achada, true);
      return path.join(pastaCliente, achada);
    }
    if (!criar) return null;
  }

  const absoluta = await garantirPasta(pastaCliente, dados.pasta, dados.nome, SUBPASTAS_PROCESSO);
  if (dados.pasta !== dados.nome) await salvar(dados.nome, false);
  return absoluta;
}

async function ocupadasDoCliente(clienteId: string): Promise<Set<string>> {
  const [judiciais, administrativos] = await Promise.all([
    prisma.processo.findMany({ where: { clienteId, pasta: { not: null } }, select: { pasta: true } }),
    prisma.processoAdministrativo.findMany({ where: { clienteId, pasta: { not: null } }, select: { pasta: true } }),
  ]);
  return new Set([...judiciais, ...administrativos].map((p) => p.pasta!));
}

async function pastaDoProcesso(processoId: string, criar: boolean): Promise<string | null> {
  const processo = await prisma.processo.findUnique({ where: { id: processoId } });
  if (!processo) return null;
  return resolverPastaDeProcesso(
    {
      pasta: processo.pasta,
      pastaManual: processo.pastaManual,
      clienteId: processo.clienteId,
      numero: processo.numeroProcesso,
      nome: nomePastaProcesso(processo),
    },
    criar,
    (pasta, manual) => prisma.processo.update({ where: { id: processoId }, data: { pasta, pastaManual: manual } }),
    () => ocupadasDoCliente(processo.clienteId)
  );
}

async function pastaDoAdministrativo(id: string, criar: boolean): Promise<string | null> {
  const processo = await prisma.processoAdministrativo.findUnique({ where: { id } });
  if (!processo) return null;
  return resolverPastaDeProcesso(
    {
      pasta: processo.pasta,
      pastaManual: processo.pastaManual,
      clienteId: processo.clienteId,
      numero: processo.numeroProtocolo,
      nome: nomePastaAdministrativo(processo),
    },
    criar,
    (pasta, manual) => prisma.processoAdministrativo.update({ where: { id }, data: { pasta, pastaManual: manual } }),
    () => ocupadasDoCliente(processo.clienteId)
  );
}

/**
 * Caminho absoluto da pasta do cliente/processo. Com `criar`, cria a pasta
 * padrão se ainda não houver (ou renomeia a criada pelo sistema); sem
 * `criar`, só encontra/liga pastas que já existem.
 */
export async function garantirPastaDe(alvo: AlvoPasta, criar = true): Promise<string | null> {
  if (alvo.tipo === "cliente") return pastaDoCliente(alvo.id, criar);
  if (alvo.tipo === "processo") return pastaDoProcesso(alvo.id, criar);
  return pastaDoAdministrativo(alvo.id, criar);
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
 * sistema (storage/anexos). Nunca falha. Com `criar` falso (sincronização
 * de uma pasta já organizada), só copia se a pasta já existir.
 */
export async function arquivarAnexoNaPasta(
  alvo: AlvoPasta,
  subpasta: SubpastaProcesso | SubpastaCliente,
  caminhoAnexo: string,
  nomeArquivo: string,
  criar = true
): Promise<boolean> {
  try {
    const pasta = await garantirPastaDe(alvo, criar);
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
      situacao: "sem_pasta";
      /** Pastas que podem ser ligadas a este cadastro (na raiz, para cliente; na pasta do cliente, para processo). */
      opcoes: { nome: string; sugerida: boolean }[];
      /** Para processo: o cliente ainda não tem pasta. */
      clienteSemPasta?: boolean;
    }
  | {
      situacao: "ok";
      pastaRelativa: string;
      manual: boolean;
      /** Subpastas onde dá para enviar arquivos ("" = a própria pasta). */
      destinos: string[];
      grupos: GrupoDocumentos[];
      /** Só no cliente: pastas dos processos, com quantos arquivos têm. */
      processos?: { nome: string; relativo: string; total: number; href: string | null }[];
    };

/** Para a tela de "sem pasta": opções de pastas existentes para ligar. */
async function opcoesParaVincular(alvo: AlvoPasta): Promise<Documentos> {
  const raiz = (await raizEscritorio())!;
  if (alvo.tipo === "cliente") {
    const cliente = await prisma.cliente.findUnique({ where: { id: alvo.id }, select: { nome: true } });
    const usadas = new Set(
      (await prisma.cliente.findMany({ where: { pasta: { not: null } }, select: { pasta: true } })).map((c) => c.pasta)
    );
    const opcoes = subpastasDe(raiz)
      .filter((nome) => !usadas.has(nome))
      .map((nome) => ({ nome, nota: semelhancaDeNomes(nome, cliente?.nome ?? "") }))
      .sort((a, b) => b.nota - a.nota || a.nome.localeCompare(b.nome, "pt-BR"))
      .map(({ nome, nota }) => ({ nome, sugerida: nota >= 0.6 }));
    return { situacao: "sem_pasta", opcoes };
  }
  const processo =
    alvo.tipo === "processo"
      ? await prisma.processo.findUnique({ where: { id: alvo.id }, select: { clienteId: true } })
      : await prisma.processoAdministrativo.findUnique({ where: { id: alvo.id }, select: { clienteId: true } });
  if (!processo) return { situacao: "erro", mensagem: "Cadastro não encontrado." };
  const pastaCliente = await pastaDoCliente(processo.clienteId, false);
  if (!pastaCliente) return { situacao: "sem_pasta", opcoes: [], clienteSemPasta: true };
  const ocupadas = await ocupadasDoCliente(processo.clienteId);
  return {
    situacao: "sem_pasta",
    opcoes: subpastasDe(pastaCliente)
      .filter((nome) => !ocupadas.has(nome))
      .map((nome) => ({ nome, sugerida: false })),
  };
}

/**
 * Lista os documentos da pasta do cliente ou do processo, por subpasta (as
 * que existirem — padrão do sistema ou organizadas pelo advogado). Não cria
 * pastas: se o cadastro ainda não tem pasta, devolve as opções para ligar.
 */
export async function listarDocumentos(alvo: AlvoPasta): Promise<Documentos> {
  const raiz = await raizEscritorio();
  if (!raiz) return { situacao: "sem_configuracao" };
  try {
    const pasta = await garantirPastaDe(alvo, false);
    if (!pasta) return await opcoesParaVincular(alvo);

    const manual =
      alvo.tipo === "cliente"
        ? Boolean((await prisma.cliente.findUnique({ where: { id: alvo.id }, select: { pastaManual: true } }))?.pastaManual)
        : alvo.tipo === "processo"
          ? Boolean((await prisma.processo.findUnique({ where: { id: alvo.id }, select: { pastaManual: true } }))?.pastaManual)
          : Boolean(
              (await prisma.processoAdministrativo.findUnique({ where: { id: alvo.id }, select: { pastaManual: true } }))
                ?.pastaManual
            );

    // Pastas de processos (no cliente) aparecem à parte, não como grupos.
    const [judiciais, administrativos] =
      alvo.tipo === "cliente"
        ? await Promise.all([
            prisma.processo.findMany({ where: { clienteId: alvo.id }, select: { id: true, pasta: true } }),
            prisma.processoAdministrativo.findMany({ where: { clienteId: alvo.id }, select: { id: true, pasta: true } }),
          ])
        : [[], []];
    const pastasDeProcesso = new Map<string, string>([
      ...judiciais.filter((p) => p.pasta).map((p) => [p.pasta!, `/processos/${p.id}?aba=documentos`] as [string, string]),
      ...administrativos
        .filter((p) => p.pasta)
        .map((p) => [p.pasta!, `/processos-administrativos/${p.id}#documentos`] as [string, string]),
    ]);

    const padrao: readonly string[] = alvo.tipo === "cliente" ? SUBPASTAS_CLIENTE : SUBPASTAS_PROCESSO;
    const existentes = subpastasDe(pasta);
    const ordem = [...padrao.filter((n) => existentes.includes(n)), ...existentes.filter((n) => !padrao.includes(n))];

    const grupos: GrupoDocumentos[] = [];
    const processos: { nome: string; relativo: string; total: number; href: string | null }[] = [];
    for (const sub of ordem) {
      const abs = path.join(pasta, sub);
      const arquivos = await listarArquivos(abs, raiz);
      if (pastasDeProcesso.has(sub)) {
        processos.push({ nome: sub, relativo: path.relative(raiz, abs), total: arquivos.length, href: pastasDeProcesso.get(sub)! });
      } else {
        grupos.push({ pasta: sub, relativo: path.relative(raiz, abs), arquivos });
      }
    }

    const soltos: ArquivoListado[] = [];
    for (const entrada of await readdir(pasta, { withFileTypes: true })) {
      if (!entrada.isFile() || entrada.name.startsWith(".") || entrada.name.startsWith("~$")) continue;
      const abs = path.join(pasta, entrada.name);
      const info = statSync(abs);
      soltos.push({ nome: entrada.name, relativo: path.relative(raiz, abs), tamanho: info.size, modificado: info.mtime });
    }
    if (soltos.length) grupos.unshift({ pasta: "Arquivos na pasta", relativo: path.relative(raiz, pasta), arquivos: soltos });

    for (const grupo of grupos) grupo.arquivos.sort((a, b) => b.modificado.getTime() - a.modificado.getTime());

    return {
      situacao: "ok",
      pastaRelativa: path.relative(raiz, pasta),
      manual,
      destinos: ["", ...ordem.filter((n) => !pastasDeProcesso.has(n))],
      grupos,
      ...(alvo.tipo === "cliente" ? { processos } : {}),
    };
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : "erro desconhecido";
    return {
      situacao: "erro",
      mensagem:
        erro instanceof PastaNaoEncontrada
          ? mensagem
          : /EPERM|EACCES|not permitted/i.test(mensagem)
            ? "O macOS bloqueou o acesso à pasta do Escritório. Libere o Node em Ajustes do Sistema → Privacidade e Segurança → Acesso Total ao Disco e reinicie o sistema."
            : `Não foi possível abrir a pasta do Escritório: ${mensagem}`,
    };
  }
}

export type ResumoSincronizacao = {
  clientes: number;
  vinculados: number;
  processos: number;
  copiados: number;
  falhas: number;
};

/**
 * Liga as pastas que já existem (nome igual ao do cliente; processo pelo
 * número) e, com `criarFaltantes`, cria as que faltam e copia para elas os
 * anexos já existentes no sistema. Pode rodar de novo sem duplicar.
 */
export async function sincronizarTodasAsPastas(criarFaltantes = true): Promise<ResumoSincronizacao> {
  const resumo: ResumoSincronizacao = { clientes: 0, vinculados: 0, processos: 0, copiados: 0, falhas: 0 };
  const tentar = async (fn: () => Promise<string | null>, campo: "clientes" | "processos") => {
    try {
      if (await fn()) resumo[campo] += 1;
    } catch (erro) {
      resumo.falhas += 1;
      console.error("Falha ao preparar pasta:", erro);
    }
  };

  const manuaisAntes = await prisma.cliente.count({ where: { pastaManual: true } });
  for (const c of await prisma.cliente.findMany({ select: { id: true } })) await tentar(() => pastaDoCliente(c.id, criarFaltantes), "clientes");
  resumo.vinculados = (await prisma.cliente.count({ where: { pastaManual: true } })) - manuaisAntes;
  for (const p of await prisma.processo.findMany({ select: { id: true } })) await tentar(() => pastaDoProcesso(p.id, criarFaltantes), "processos");
  for (const p of await prisma.processoAdministrativo.findMany({ select: { id: true } }))
    await tentar(() => pastaDoAdministrativo(p.id, criarFaltantes), "processos");

  const copiar = async (alvo: AlvoPasta, sub: SubpastaProcesso | SubpastaCliente, caminho: string, nome: string) => {
    if (!existsSync(caminhoAbsolutoAnexo(caminho))) return;
    if (await arquivarAnexoNaPasta(alvo, sub, caminho, nome, criarFaltantes)) resumo.copiados += 1;
  };

  const andamentos = await prisma.andamento.findMany({
    where: { arquivoCaminho: { not: null } },
    select: { tipo: true, arquivoCaminho: true, arquivoNome: true, processoId: true, processoAdministrativoId: true },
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
    if (alvo && a.arquivoCaminho) await copiar(alvo, "Atualizações ao cliente", a.arquivoCaminho, a.arquivoNome ?? "atualizacao.pdf");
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

export type SugestaoVinculo = { pasta: string; clienteId: string | null };

/**
 * Tela "Vincular pastas": pastas da raiz sem cliente, com o cliente mais
 * parecido sugerido (cada cliente sugerido uma vez só).
 */
export async function sugerirVinculos(): Promise<{
  raiz: string | null;
  pastasLivres: SugestaoVinculo[];
  clientesSemPasta: { id: string; nome: string }[];
  vinculados: { id: string; nome: string; pasta: string; manual: boolean; existe: boolean }[];
}> {
  const raiz = await raizEscritorio();
  const clientes = await prisma.cliente.findMany({ select: { id: true, nome: true, pasta: true, pastaManual: true } });
  const colador = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });
  clientes.sort((a, b) => colador.compare(a.nome, b.nome));
  if (!raiz) return { raiz: null, pastasLivres: [], clientesSemPasta: [], vinculados: [] };

  const usadas = new Set(clientes.map((c) => c.pasta).filter(Boolean));
  const livres = subpastasDe(raiz).filter((nome) => !usadas.has(nome));
  const semPasta = clientes.filter((c) => !c.pasta);

  // Pares (pasta, cliente) por semelhança, do mais parecido para o menos.
  const pares = livres
    .flatMap((pasta) => semPasta.map((c) => ({ pasta, clienteId: c.id, nota: semelhancaDeNomes(pasta, c.nome) })))
    .filter((p) => p.nota >= 0.6)
    .sort((a, b) => b.nota - a.nota);
  const sugestao = new Map<string, string>();
  const clientesUsados = new Set<string>();
  for (const par of pares) {
    if (sugestao.has(par.pasta) || clientesUsados.has(par.clienteId)) continue;
    sugestao.set(par.pasta, par.clienteId);
    clientesUsados.add(par.clienteId);
  }

  return {
    raiz,
    pastasLivres: livres.map((pasta) => ({ pasta, clienteId: sugestao.get(pasta) ?? null })),
    clientesSemPasta: semPasta.map(({ id, nome }) => ({ id, nome })),
    vinculados: clientes
      .filter((c) => c.pasta)
      .map((c) => ({ id: c.id, nome: c.nome, pasta: c.pasta!, manual: c.pastaManual, existe: existsSync(path.join(raiz, c.pasta!)) })),
  };
}

/**
 * Pastas do OneDrive deste Mac (até dois níveis), para escolher a pasta do
 * Escritório sem digitar o caminho.
 */
export function pastasDoOneDrive(): { caminho: string; rotulo: string }[] {
  const cloud = path.join(os.homedir(), "Library", "CloudStorage");
  try {
    if (!existsSync(cloud)) return [];
    const saida: { caminho: string; rotulo: string }[] = [];
    for (const conta of readdirSync(cloud).filter((n) => n.startsWith("OneDrive"))) {
      const raiz = path.join(cloud, conta);
      for (const nivel1 of subpastasDe(raiz)) {
        saida.push({ caminho: path.join(raiz, nivel1), rotulo: `OneDrive / ${nivel1}` });
        for (const nivel2 of subpastasDe(path.join(raiz, nivel1))) {
          saida.push({ caminho: path.join(raiz, nivel1, nivel2), rotulo: `OneDrive / ${nivel1} / ${nivel2}` });
        }
      }
    }
    return saida.slice(0, 400);
  } catch {
    return [];
  }
}
