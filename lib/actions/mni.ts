"use server";

import { unlinkSync } from "node:fs";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { cpfValido } from "@/lib/documento";
import { ErroMni, lerCertificado, validarEndpoint } from "@/lib/mni";
import { ARQUIVO_CERTIFICADO, cifrar, enderecosDe, salvarCertificado } from "@/lib/mni-config";
import { TODOS_TRIBUNAIS } from "@/lib/tribunais";

const voltar = (retorno: string): never => redirect(`/configuracoes?mni=${encodeURIComponent(retorno)}#mni`);

export async function salvarConfiguracaoMni(formData: FormData) {
  const atual = await prisma.configuracaoMni.findUnique({ where: { id: 1 } });
  const cpf = (formData.get("cpf") ?? "").toString().replace(/\D/g, "");
  if (cpf && !cpfValido(cpf)) voltar("cpf");

  const senha = (formData.get("senha") ?? "").toString();
  const enderecos = enderecosDe(atual?.enderecos);
  for (const tribunal of TODOS_TRIBUNAIS) {
    const campo = formData.get(`endereco_${tribunal}`);
    if (campo === null) continue;
    const texto = campo.toString().trim();
    if (!texto) {
      delete enderecos[tribunal];
      continue;
    }
    try {
      enderecos[tribunal] = validarEndpoint(texto);
    } catch (e) {
      voltar(`endereco:${tribunal}:${e instanceof ErroMni ? e.message : "inválido"}`);
    }
  }
  const novoTribunal = (formData.get("novoTribunal") ?? "").toString();
  const novoEndereco = (formData.get("novoEndereco") ?? "").toString().trim();
  if (novoTribunal && novoEndereco && TODOS_TRIBUNAIS.includes(novoTribunal)) {
    try {
      enderecos[novoTribunal] = validarEndpoint(novoEndereco);
    } catch (e) {
      voltar(`endereco:${novoTribunal}:${e instanceof ErroMni ? e.message : "inválido"}`);
    }
  }

  const dados: {
    cpf: string | null;
    enderecos: string;
    senhaCifrada?: string;
    certificadoNome?: string;
    certificadoSenhaCifrada?: string;
    certificadoValidoAte?: Date;
  } = { cpf: cpf || null, enderecos: JSON.stringify(enderecos) };
  if (senha) dados.senhaCifrada = cifrar(senha);

  const arquivo = formData.get("certificado");
  if (arquivo instanceof File && arquivo.size > 0) {
    if (arquivo.size > 100 * 1024) voltar("certificado:Arquivo grande demais para um certificado A1.");
    const bytes = Buffer.from(await arquivo.arrayBuffer());
    const senhaCertificado = (formData.get("senhaCertificado") ?? "").toString();
    try {
      const info = lerCertificado(bytes, senhaCertificado);
      if (info.vencido) voltar(`certificado:Certificado vencido em ${info.validoAte.toLocaleDateString("pt-BR")}.`);
      salvarCertificado(bytes);
      dados.certificadoNome = `${info.titular}${info.emissor ? ` (${info.emissor})` : ""}`;
      dados.certificadoSenhaCifrada = cifrar(senhaCertificado);
      dados.certificadoValidoAte = info.validoAte;
    } catch (e) {
      if (!(e instanceof ErroMni)) throw e;
      voltar(`certificado:${e.message}`);
    }
  }

  await prisma.configuracaoMni.upsert({ where: { id: 1 }, update: dados, create: { id: 1, ...dados } });
  revalidatePath("/configuracoes");
  voltar("salvo");
}

export async function removerCertificadoMni() {
  try {
    unlinkSync(ARQUIVO_CERTIFICADO);
  } catch {
    // já não existia
  }
  await prisma.configuracaoMni.update({
    where: { id: 1 },
    data: { certificadoNome: null, certificadoSenhaCifrada: null, certificadoValidoAte: null },
  });
  voltar("certificado-removido");
}

export async function esquecerSenhaMni() {
  await prisma.configuracaoMni.update({ where: { id: 1 }, data: { senhaCifrada: null } });
  voltar("senha-apagada");
}

/** Preenche no cadastro o que veio do PJe e estava em branco (valor da causa, órgão julgador). */
export async function aplicarDadosDoPje(processoId: string, formData: FormData) {
  const processo = await prisma.processo.findUnique({ where: { id: processoId }, select: { valorCausa: true, vara: true } });
  if (!processo) redirect("/processos");
  const valor = Number(formData.get("valorCausa"));
  const orgao = (formData.get("orgaoJulgador") ?? "").toString().trim();
  await prisma.processo.update({
    where: { id: processoId },
    data: {
      ...(processo.valorCausa == null && Number.isFinite(valor) && valor > 0 ? { valorCausa: valor } : {}),
      ...(!processo.vara && orgao ? { vara: orgao.slice(0, 200) } : {}),
    },
  });
  revalidatePath(`/processos/${processoId}`);
  redirect(`/processos/${processoId}/pje?aplicado=1`);
}
