import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import { prisma } from "@/lib/prisma";
import { baixarCertidaoDjen, buscarPublicacoesDjen } from "@/lib/djen";
import { arquivarAnexoNaPasta } from "@/lib/pastas";

const DIA = 24 * 60 * 60 * 1000;

function nomeDaCertidao(data: Date): string {
  const [ano, mes, dia] = data.toISOString().slice(0, 10).split("-");
  return `Certidão DJEN ${dia}-${mes}-${ano}.pdf`;
}

/**
 * Publicações importadas antes de o sistema guardar o hash: consulta o DJEN
 * no dia da publicação (pela OAB configurada) e acha a mesma comunicação.
 */
async function localizarHash(publicacao: { id: string; idExternoDjen: string; dataPublicacao: Date }): Promise<string | null> {
  const config = await prisma.configuracaoPublicacoes.findUnique({ where: { id: 1 } });
  if (!config?.numeroOab || !config.seccionalOab) return null;
  const itens = await buscarPublicacoesDjen(
    config.numeroOab,
    config.seccionalOab,
    new Date(publicacao.dataPublicacao.getTime() - 3 * DIA),
    publicacao.dataPublicacao
  );
  const hash = itens.find((i) => i.idExterno === publicacao.idExternoDjen)?.hash ?? null;
  if (hash) await prisma.publicacao.update({ where: { id: publicacao.id }, data: { hashDjen: hash } });
  return hash;
}

/**
 * Devolve a certidão oficial da publicação. Baixa do DJEN na primeira vez,
 * guarda em storage/certidoes (e uma cópia na pasta do processo, se houver)
 * e, dali em diante, entrega sempre a mesma — a primeira baixada é a prova.
 */
export async function obterCertidao(publicacaoId: string): Promise<{ bytes: Uint8Array; nome: string }> {
  const publicacao = await prisma.publicacao.findUnique({
    where: { id: publicacaoId },
    select: {
      id: true,
      idExternoDjen: true,
      hashDjen: true,
      dataPublicacao: true,
      processoId: true,
      certidaoCaminho: true,
    },
  });
  if (!publicacao) throw new Error("Publicação não encontrada.");
  const nome = nomeDaCertidao(publicacao.dataPublicacao);

  if (publicacao.certidaoCaminho) {
    try {
      return { bytes: new Uint8Array(await readFile(path.join(process.cwd(), publicacao.certidaoCaminho))), nome };
    } catch {
      // arquivo sumiu do disco: baixa de novo abaixo
    }
  }

  const hash = publicacao.hashDjen ?? (await localizarHash(publicacao));
  if (!hash) {
    throw new Error(
      "Não foi possível achar esta comunicação no DJEN para gerar a certidão (ela pode ter sido cadastrada à mão ou cancelada)."
    );
  }
  const bytes = await baixarCertidaoDjen(hash);

  const relativo = path.join("storage", "certidoes", `${publicacao.id}.pdf`);
  await mkdir(path.join(process.cwd(), "storage", "certidoes"), { recursive: true });
  await writeFile(path.join(process.cwd(), relativo), bytes);
  await prisma.publicacao.update({
    where: { id: publicacao.id },
    data: { certidaoCaminho: relativo, certidaoBaixadaEm: new Date() },
  });
  if (publicacao.processoId) {
    await arquivarAnexoNaPasta({ tipo: "processo", id: publicacao.processoId }, "Documentos do processo", relativo, nome);
  }
  return { bytes, nome };
}
