import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { consultarProcessoMni, ErroMni, type ProcessoMni } from "@/lib/mni";
import { credencialPara } from "@/lib/mni-config";
import { arquivarAnexoNaPasta } from "@/lib/pastas";

export const LABEL_POLO_MNI: Record<string, string> = {
  AT: "Polo ativo",
  PA: "Polo passivo",
  TC: "Terceiro",
  FL: "Fiscal da lei",
  TJ: "Testemunha do juízo",
  AD: "Assistente",
  VI: "Vítima",
};

async function processoParaConsulta(processoId: string) {
  const processo = await prisma.processo.findUnique({
    where: { id: processoId },
    select: { id: true, numeroProcesso: true, tribunal: true },
  });
  if (!processo) throw new ErroMni("Processo não encontrado.");
  const numero = (processo.numeroProcesso ?? "").replace(/\D/g, "");
  if (numero.length !== 20) throw new ErroMni("Cadastre o número CNJ completo (20 dígitos) do processo para consultar no PJe.");
  return { processo, numero };
}

export async function consultarNoPje(processoId: string): Promise<ProcessoMni> {
  const { processo, numero } = await processoParaConsulta(processoId);
  const credencial = await credencialPara(processo.tribunal);
  return consultarProcessoMni({ ...credencial, numero });
}

const EXTENSAO: Record<string, string> = {
  "application/pdf": "pdf",
  "text/html": "html",
  "text/plain": "txt",
  "image/jpeg": "jpg",
  "image/png": "png",
  "audio/mpeg": "mp3",
  "video/mp4": "mp4",
};

/**
 * Baixa um documento do processo pelo MNI. Guarda uma cópia (as próximas
 * aberturas não consultam o tribunal de novo) e outra na pasta do processo.
 */
export async function documentoDoPje(
  processoId: string,
  idDocumento: string
): Promise<{ bytes: Buffer; mimetype: string; nome: string }> {
  if (!/^[\w.-]{1,80}$/.test(idDocumento)) throw new ErroMni("Documento inválido.");
  const pasta = path.join(process.cwd(), "storage", "mni", "documentos", processoId);
  const indice = path.join(pasta, `${idDocumento}.json`);
  try {
    const meta = JSON.parse(await readFile(indice, "utf8")) as { arquivo: string; mimetype: string; nome: string };
    return { bytes: await readFile(path.join(pasta, meta.arquivo)), mimetype: meta.mimetype, nome: meta.nome };
  } catch {
    // ainda não baixado
  }

  const { processo, numero } = await processoParaConsulta(processoId);
  const credencial = await credencialPara(processo.tribunal);
  const resposta = await consultarProcessoMni({ ...credencial, numero, idsDocumentos: [idDocumento] });
  const doc = resposta.documentos.find((d) => d.idDocumento === idDocumento && d.conteudo);
  if (!doc?.conteudo) throw new ErroMni("O tribunal não devolveu o conteúdo deste documento (pode ser sigiloso).");

  const mimetype = doc.mimetype || "application/pdf";
  const extensao = EXTENSAO[mimetype] ?? "bin";
  const data = doc.dataHora ? doc.dataHora.toISOString().slice(0, 10).split("-").reverse().join("-") : "sem-data";
  const descricao = (doc.descricao || doc.tipo || "Documento").replace(/[/\\:*?"<>|]+/g, " ").trim().slice(0, 80);
  const nome = `${data} ${descricao} (PJe ${idDocumento}).${extensao}`;
  const arquivo = `${idDocumento}.${extensao}`;

  await mkdir(pasta, { recursive: true });
  await writeFile(path.join(pasta, arquivo), doc.conteudo);
  await writeFile(indice, JSON.stringify({ arquivo, mimetype, nome }));
  await arquivarAnexoNaPasta(
    { tipo: "processo", id: processoId },
    "Documentos do processo",
    path.join("storage", "mni", "documentos", processoId, arquivo),
    nome
  );
  return { bytes: doc.conteudo, mimetype, nome };
}
