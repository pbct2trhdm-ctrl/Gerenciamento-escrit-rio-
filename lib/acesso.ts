import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

/**
 * Acesso de fora do escritório (pela internet, via Cloudflare Tunnel).
 *
 * - No computador do escritório e na rede local, o sistema abre direto, como sempre.
 * - Pela internet, pede a senha. Sem senha definida, o acesso de fora fica bloqueado.
 *
 * A senha (só o hash scrypt) e o segredo das sessões ficam em storage/acesso.json,
 * fora do banco e do Git. Trocar a senha ou "desconectar todos" troca o segredo,
 * o que invalida todas as sessões abertas.
 * Ideia adaptada do Rito (https://github.com/matheusmongarde/rito, licença MIT).
 */

export const COOKIE_SESSAO = "sessao_escritorio";
export const DURACAO_SESSAO_DIAS = 30;

type DadosAcesso = { senhaHash: string; sal: string; segredo: string; atualizadoEm: string };

const ARQUIVO = path.join(process.cwd(), "storage", "acesso.json");
let cache: { mtime: number; dados: DadosAcesso | null } | null = null;

export function lerAcesso(): DadosAcesso | null {
  try {
    const mtime = statSync(ARQUIVO).mtimeMs;
    if (cache && cache.mtime === mtime) return cache.dados;
    const dados = JSON.parse(readFileSync(ARQUIVO, "utf8")) as DadosAcesso;
    cache = { mtime, dados: dados.senhaHash && dados.segredo ? dados : null };
    return cache.dados;
  } catch {
    cache = null;
    return null;
  }
}

function gravar(dados: DadosAcesso) {
  mkdirSync(path.dirname(ARQUIVO), { recursive: true });
  writeFileSync(ARQUIVO, JSON.stringify(dados, null, 2), { mode: 0o600 });
  cache = null;
}

const hashSenha = (senha: string, sal: string) => scryptSync(senha.normalize("NFC"), sal, 64).toString("hex");

export function definirSenha(senha: string) {
  const sal = randomBytes(16).toString("hex");
  gravar({ senhaHash: hashSenha(senha, sal), sal, segredo: randomBytes(32).toString("hex"), atualizadoEm: new Date().toISOString() });
}

export function conferirSenha(senha: string): boolean {
  const dados = lerAcesso();
  if (!dados) return false;
  const a = Buffer.from(hashSenha(senha, dados.sal), "hex");
  const b = Buffer.from(dados.senhaHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Troca o segredo: todo aparelho conectado precisa entrar de novo. */
export function desconectarTodos() {
  const dados = lerAcesso();
  if (dados) gravar({ ...dados, segredo: randomBytes(32).toString("hex"), atualizadoEm: new Date().toISOString() });
}

/** Remove a senha: o acesso de fora volta a ficar bloqueado. */
export function removerSenha() {
  gravar({ senhaHash: "", sal: "", segredo: "", atualizadoEm: new Date().toISOString() });
}

function assinatura(expira: number, segredo: string) {
  return createHmac("sha256", segredo).update(`sessao:${expira}`).digest("base64url");
}

export function novaSessao(): { valor: string; expira: Date } | null {
  const dados = lerAcesso();
  if (!dados) return null;
  const expira = Date.now() + DURACAO_SESSAO_DIAS * 24 * 60 * 60 * 1000;
  return { valor: `${expira}.${assinatura(expira, dados.segredo)}`, expira: new Date(expira) };
}

export function sessaoValida(valor: string | undefined): boolean {
  const dados = lerAcesso();
  if (!dados || !valor) return false;
  const [expiraTexto, assinado] = valor.split(".");
  const expira = Number(expiraTexto);
  if (!Number.isFinite(expira) || expira < Date.now() || !assinado) return false;
  const esperado = Buffer.from(assinatura(expira, dados.segredo));
  const recebido = Buffer.from(assinado);
  return esperado.length === recebido.length && timingSafeEqual(esperado, recebido);
}

const IP_LOCAL = /^(127\.\d+\.\d+\.\d+|::1|::ffff:127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|::ffff:(10|192\.168|172\.(1[6-9]|2\d|3[01]))\.[\d.]+|f[cd][0-9a-f]{2}:.*|fe80:.*)$/i;
const HOST_LOCAL = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|[a-z0-9-]+\.local)$/i;

/**
 * Pedido feito no próprio computador ou na rede do escritório?
 * Pelo túnel, o pedido traz os cabeçalhos do Cloudflare (cf-connecting-ip, cf-ray)
 * e o nome público no Host. O próprio Next preenche x-forwarded-for com o endereço
 * de quem conectou (127.0.0.1 no Mac; 192.168… no Wi-Fi), então qualquer endereço
 * de fora da rede ali também conta como acesso externo.
 */
export function pedidoLocal(headers: Headers): boolean {
  if (headers.get("cf-connecting-ip") || headers.get("cf-ray") || headers.get("cf-visitor")) return false;
  const encaminhado = (headers.get("x-forwarded-for") ?? "").split(",").map((ip) => ip.trim()).filter(Boolean);
  if (encaminhado.some((ip) => !IP_LOCAL.test(ip))) return false;
  const host = (headers.get("host") ?? "").replace(/:\d+$/, "");
  return HOST_LOCAL.test(host);
}
