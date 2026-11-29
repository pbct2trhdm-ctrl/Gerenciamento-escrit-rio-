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
  sincronizarTodasAsPastas,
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

  await prisma.configuracaoPastas.upsert({
    where: { id: 1 },
    create: { id: 1, caminho },
    update: { caminho },
  });
  const resumo = await sincronizarTodasAsPastas();
  revalidatePath("/", "layout");
  redirecionarConfiguracoes({ pastas: "ok", ...resumo });
}

export async function sincronizarPastasAgora() {
  const resumo = await sincronizarTodasAsPastas();
  revalidatePath("/", "layout");
  redirecionarConfiguracoes({ pastas: "ok", ...resumo });
}

/** Envia arquivos para uma subpasta do cliente/processo, sem sobrescrever os que já existem. */
export async function enviarDocumentos(alvo: AlvoPasta, formData: FormData) {
  const subpasta = (formData.get("subpasta") ?? "").toString();
  const permitidas: readonly string[] = alvo.tipo === "cliente" ? SUBPASTAS_CLIENTE : SUBPASTAS_PROCESSO;
  if (!permitidas.includes(subpasta)) throw new Error("Escolha a pasta de destino.");

  const arquivos = formData.getAll("arquivos").filter((a): a is File => a instanceof File && a.size > 0);
  if (arquivos.length === 0) throw new Error("Escolha ao menos um arquivo.");

  const pasta = await garantirPastaDe(alvo);
  if (!pasta) throw new Error("A pasta do Escritório não está configurada (Configurações → Pasta do Escritório).");
  const destino = path.join(pasta, subpasta);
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
