"use server";

import { execFile } from "child_process";
import { mkdir, writeFile } from "fs/promises";
import os from "os";
import path from "path";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import {
  SUBPASTAS_CLIENTE,
  SUBPASTAS_PROCESSO,
  caminhoDentroDaRaiz,
  garantirPastaDe,
  nomeLivre,
  raizEscritorio,
  sincronizarTodasAsPastas,
  subpastasDe,
  type AlvoPasta,
} from "@/lib/pastas";

function caminhoDaTela(alvo: AlvoPasta) {
  if (alvo.tipo === "cliente") return `/clientes/${alvo.id}`;
  if (alvo.tipo === "processo") return `/processos/${alvo.id}`;
  return `/processos-administrativos/${alvo.id}`;
}

function redirecionarConfiguracoes(parametros: Record<string, string | number>): never {
  const busca = new URLSearchParams(Object.entries(parametros).map(([k, v]) => [k, String(v)]));
  redirect(`/configuracoes?${busca}#pastas`);
}

export async function salvarConfiguracaoPastas(formData: FormData) {
  let caminho = (formData.get("caminho") ?? "").toString().trim();
  if (caminho.startsWith("~")) caminho = path.join(os.homedir(), caminho.slice(1));
  if (!caminho || !path.isAbsolute(caminho)) {
    redirecionarConfiguracoes({ pastas: "erro", motivo: "Informe o caminho completo da pasta (começando com / ou ~)." });
  }

  try {
    await mkdir(caminho, { recursive: true });
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : "erro desconhecido";
    redirecionarConfiguracoes({
      pastas: "erro",
      motivo: /EPERM|EACCES|not permitted/i.test(mensagem)
        ? "O macOS bloqueou a criação da pasta. Libere o Node em Ajustes do Sistema → Privacidade e Segurança → Acesso Total ao Disco e tente de novo."
        : `Não foi possível criar a pasta: ${mensagem}`,
    });
  }

  const anterior = await raizEscritorio();
  await prisma.configuracaoPastas.upsert({
    where: { id: 1 },
    create: { id: 1, caminho },
    update: { caminho },
  });
  // Pasta trocada: os vínculos antigos apontavam para outra raiz.
  if (anterior && path.resolve(anterior) !== path.resolve(caminho)) {
    await prisma.cliente.updateMany({ data: { pasta: null, pastaManual: false } });
    await prisma.processo.updateMany({ data: { pasta: null, pastaManual: false } });
    await prisma.processoAdministrativo.updateMany({ data: { pasta: null, pastaManual: false } });
  }
  const resumo = await sincronizarTodasAsPastas(formData.get("criarFaltantes") === "on");
  revalidatePath("/", "layout");
  redirect(`/configuracoes/pastas?${new URLSearchParams(Object.entries({ ok: "1", ...resumo }).map(([k, v]) => [k, String(v)]))}`);
}

export async function sincronizarPastasAgora() {
  const resumo = await sincronizarTodasAsPastas(true);
  revalidatePath("/", "layout");
  redirect(`/configuracoes/pastas?${new URLSearchParams(Object.entries({ ok: "1", ...resumo }).map(([k, v]) => [k, String(v)]))}`);
}

/** Pasta escolhida precisa existir dentro de `pai` (só o nome, sem caminho). */
function nomeDeSubpastaValido(pai: string, nome: string): boolean {
  return Boolean(nome) && !nome.includes("/") && !nome.includes("\\") && nome !== ".." && subpastasDe(pai).includes(nome);
}

/** Tela "Vincular pastas": grava os pares pasta → cliente escolhidos. */
export async function salvarVinculos(formData: FormData) {
  const raiz = await raizEscritorio();
  if (!raiz) redirect("/configuracoes#pastas");
  let vinculados = 0;
  for (const [campo, valor] of formData.entries()) {
    if (!campo.startsWith("pasta:") || !valor) continue;
    const pasta = campo.slice("pasta:".length);
    if (!nomeDeSubpastaValido(raiz, pasta)) continue;
    const ocupada = await prisma.cliente.findFirst({ where: { pasta }, select: { id: true } });
    if (ocupada) continue;
    await prisma.cliente.update({ where: { id: valor.toString() }, data: { pasta, pastaManual: true } });
    vinculados += 1;
  }
  // Com os clientes ligados, procura as pastas dos processos pelo número.
  await sincronizarTodasAsPastas(false);
  revalidatePath("/", "layout");
  redirect(`/configuracoes/pastas?salvos=${vinculados}`);
}

/** Desfaz o vínculo de um cliente (a pasta no OneDrive fica como está). */
export async function desvincularPastaCliente(clienteId: string) {
  await prisma.cliente.update({ where: { id: clienteId }, data: { pasta: null, pastaManual: false } });
  await prisma.processo.updateMany({ where: { clienteId }, data: { pasta: null, pastaManual: false } });
  await prisma.processoAdministrativo.updateMany({ where: { clienteId }, data: { pasta: null, pastaManual: false } });
  revalidatePath("/", "layout");
}

/** Liga o cliente ou processo a uma pasta que já existe. */
export async function vincularPastaExistente(alvo: AlvoPasta, formData: FormData) {
  const nome = (formData.get("pasta") ?? "").toString();
  const raiz = await raizEscritorio();
  if (!raiz) return;
  if (alvo.tipo === "cliente") {
    if (!nomeDeSubpastaValido(raiz, nome)) return;
    if (await prisma.cliente.findFirst({ where: { pasta: nome, id: { not: alvo.id } } })) return;
    await prisma.cliente.update({ where: { id: alvo.id }, data: { pasta: nome, pastaManual: true } });
  } else {
    const processo =
      alvo.tipo === "processo"
        ? await prisma.processo.findUnique({ where: { id: alvo.id }, select: { clienteId: true } })
        : await prisma.processoAdministrativo.findUnique({ where: { id: alvo.id }, select: { clienteId: true } });
    if (!processo) return;
    const pastaCliente = await garantirPastaDe({ tipo: "cliente", id: processo.clienteId }, false);
    if (!pastaCliente || !nomeDeSubpastaValido(pastaCliente, nome)) return;
    if (alvo.tipo === "processo") {
      await prisma.processo.update({ where: { id: alvo.id }, data: { pasta: nome, pastaManual: true } });
    } else {
      await prisma.processoAdministrativo.update({ where: { id: alvo.id }, data: { pasta: nome, pastaManual: true } });
    }
  }
  revalidatePath(caminhoDaTela(alvo));
}

/** Cria a pasta padrão do cliente/processo (quando não há uma existente para ligar). */
export async function criarPastaDe(alvo: AlvoPasta) {
  await garantirPastaDe(alvo, true);
  revalidatePath(caminhoDaTela(alvo));
}

/**
 * Envia arquivos para a pasta do cliente/processo ("" = a própria pasta) ou
 * para uma de suas subpastas, sem sobrescrever os que já existem.
 */
export async function enviarDocumentos(alvo: AlvoPasta, formData: FormData) {
  const escolhida = (formData.get("subpasta") ?? "").toString();
  const subpasta = escolhida === "." ? "" : escolhida;
  const arquivos = formData.getAll("arquivos").filter((a): a is File => a instanceof File && a.size > 0);
  if (arquivos.length === 0) throw new Error("Escolha ao menos um arquivo.");

  const pasta = await garantirPastaDe(alvo, true);
  if (!pasta) throw new Error("A pasta do Escritório não está configurada (Configurações → Pasta do Escritório).");
  // Destino: a própria pasta, uma subpasta existente ou uma das subpastas padrão.
  const padrao: readonly string[] = [...SUBPASTAS_CLIENTE, ...SUBPASTAS_PROCESSO];
  if (subpasta && !nomeDeSubpastaValido(pasta, subpasta) && !padrao.includes(subpasta)) {
    throw new Error("Pasta de destino inválida.");
  }
  const destino = subpasta ? path.join(pasta, subpasta) : pasta;
  await mkdir(destino, { recursive: true });
  for (const arquivo of arquivos) {
    await writeFile(nomeLivre(destino, arquivo.name || "documento"), Buffer.from(await arquivo.arrayBuffer()));
  }

  revalidatePath(caminhoDaTela(alvo));
}

/**
 * Abre o arquivo no aplicativo padrão do Mac (Word, Preview…) ou mostra a
 * pasta no Finder. Só funciona no próprio Mac que roda o sistema.
 */
export async function abrirNoMac(relativo: string, mostrarNoFinder = false) {
  const absoluto = await caminhoDentroDaRaiz(relativo);
  if (!absoluto || process.platform !== "darwin") return;
  await new Promise<void>((resolver) => {
    execFile("open", mostrarNoFinder ? ["-R", absoluto] : [absoluto], () => resolver());
  });
}
