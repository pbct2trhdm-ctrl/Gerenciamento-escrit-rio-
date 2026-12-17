import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { ErroMni } from "@/lib/mni";

/**
 * Credencial do PJe para o MNI. A senha do PJe e a do certificado ficam no banco
 * CIFRADAS (AES-256-GCM); a chave fica só neste computador, em storage/mni/chave
 * (fora do banco, do backup e do Git). Restaurar o banco em outro computador
 * exige digitar a senha do PJe de novo.
 */

const PASTA = path.join(process.cwd(), "storage", "mni");
const ARQUIVO_CHAVE = path.join(PASTA, "chave");
export const ARQUIVO_CERTIFICADO = path.join(PASTA, "certificado.pfx");

function chave(): Buffer {
  if (!existsSync(ARQUIVO_CHAVE)) {
    mkdirSync(PASTA, { recursive: true });
    writeFileSync(ARQUIVO_CHAVE, randomBytes(32), { mode: 0o600 });
  }
  return readFileSync(ARQUIVO_CHAVE);
}

export function cifrar(texto: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chave(), iv);
  const dados = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), dados.toString("base64")].join(":");
}

export function decifrar(cifrado: string | null): string | null {
  if (!cifrado) return null;
  try {
    const [versao, iv, tag, dados] = cifrado.split(":");
    if (versao !== "v1") return null;
    const d = createDecipheriv("aes-256-gcm", chave(), Buffer.from(iv, "base64"));
    d.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([d.update(Buffer.from(dados, "base64")), d.final()]).toString("utf8");
  } catch {
    return null; // chave de outro computador (banco restaurado): pede a senha de novo
  }
}

export function salvarCertificado(bytes: Buffer) {
  mkdirSync(PASTA, { recursive: true });
  writeFileSync(ARQUIVO_CERTIFICADO, bytes, { mode: 0o600 });
}

export function enderecosDe(json: string | null | undefined): Record<string, string> {
  try {
    const v = JSON.parse(json || "{}");
    return v && typeof v === "object" ? (v as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export type CredencialMni = { endpoint: string; cpf: string; senha: string; pfx: Buffer | null; pfxSenha: string | null };

/** Credencial pronta para consultar um processo do tribunal informado (ou erro explicando o que falta). */
export async function credencialPara(tribunal: string | null): Promise<CredencialMni> {
  const config = await prisma.configuracaoMni.findUnique({ where: { id: 1 } });
  if (!config?.cpf) throw new ErroMni("Configure o PJe (MNI) em Configurações: CPF e senha do PJe.");
  const senha = decifrar(config.senhaCifrada);
  if (!senha) throw new ErroMni("A senha do PJe não está gravada neste computador. Digite-a de novo em Configurações → PJe (MNI).");
  if (!tribunal) throw new ErroMni("Informe o tribunal do processo para consultar no PJe.");
  const endpoint = enderecosDe(config.enderecos)[tribunal];
  if (!endpoint) throw new ErroMni(`Cadastre o endereço do PJe do ${tribunal} em Configurações → PJe (MNI).`);
  const pfx = config.certificadoNome && existsSync(ARQUIVO_CERTIFICADO) ? readFileSync(ARQUIVO_CERTIFICADO) : null;
  return { endpoint, cpf: config.cpf, senha, pfx, pfxSenha: pfx ? decifrar(config.certificadoSenhaCifrada) : null };
}
