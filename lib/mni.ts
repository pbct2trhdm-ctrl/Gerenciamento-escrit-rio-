/**
 * Cliente do MNI (Modelo Nacional de Interoperabilidade do CNJ, versão 2.2.2),
 * operação consultarProcesso, que o PJe oferece a sistemas de escritório.
 * Monta o envelope SOAP 1.1 e lê a resposta com um leitor de XML pequeno (que
 * ignora prefixos de namespace), inclusive resposta MTOM (documentos como anexo).
 *
 * Adaptado do Rito (https://github.com/matheusmongarde/rito, api/src/mni.js — licença MIT).
 *
 * Credencial pessoal do advogado: idConsultante = CPF, senhaConsultante = senha
 * do PJe; se o tribunal exigir, o certificado A1 (.pfx) vai na conexão (TLS mútuo).
 * consultarProcesso NÃO registra ciência de intimação.
 *
 * Experimental: o formato varia entre versões do PJe, e muitos tribunais só
 * liberam o MNI para quem eles credenciaram.
 */
import https from "node:https";
import crypto from "node:crypto";
import tls from "node:tls";

export const NS_SERVICO = "http://www.cnj.jus.br/servico-intercomunicacao-2.2.2/";
export const NS_TIPOS = "http://www.cnj.jus.br/tipos-servico-intercomunicacao-2.2.2";
const LIMITE_CONSULTA = 15 * 1024 * 1024;
const LIMITE_DOCUMENTO = 40 * 1024 * 1024;

export class ErroMni extends Error {
  temporario: boolean;
  constructor(msg: string, { temporario = false }: { temporario?: boolean } = {}) {
    super(msg);
    this.temporario = temporario;
  }
}

// ---------- endereço e certificado ----------

/** Confere e normaliza o endereço do MNI: só https e só domínio de tribunal (.jus.br). */
export function validarEndpoint(bruto: string): string {
  let u: URL;
  try {
    u = new URL(String(bruto || "").trim());
  } catch {
    throw new ErroMni("Endereço do MNI inválido: cole o endereço completo, começando com https://");
  }
  // quem copia do tribunal costuma trazer o "?wsdl" do fim: é o mesmo serviço
  if (/^\?wsdl$/i.test(u.search)) u.search = "";
  // endereço do site do PJe (raiz, /pje ou a tela de login): o caminho padrão do MNI é /pje/intercomunicacao
  if (/^\/(pje\/?)?$/i.test(u.pathname) || /^\/pje\/[^/]*\.seam$/i.test(u.pathname)) u.pathname = "/pje/intercomunicacao";
  if (u.protocol !== "https:") throw new ErroMni("O endereço do MNI precisa ser https://.");
  if (u.username || u.password || u.search || u.hash) throw new ErroMni("Use só o endereço do serviço, sem usuário, senha ou parâmetros.");
  // a senha do PJe só pode ir para um tribunal
  if (!u.hostname.endsWith(".jus.br")) throw new ErroMni("O endereço do MNI precisa ser de um tribunal (domínio .jus.br).");
  return u.toString();
}

const OID_CPF_ICP = Buffer.from([0x06, 0x05, 0x60, 0x4c, 0x01, 0x03, 0x01]);
const OID_SAN = Buffer.from([0x06, 0x03, 0x55, 0x1d, 0x11]);
const cpfOk = (c: string) => {
  if (!/^\d{11}$/.test(c) || /^(\d)\1{10}$/.test(c)) return false;
  const dv = (n: number) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += Number(c[i]) * (n + 1 - i);
    const r = (s * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(c[9]) && dv(10) === Number(c[10]);
};
function lerTamanho(buf: Buffer, i: number): { tam: number; prox: number } | null {
  const b = buf[i];
  if (b === undefined) return null;
  if (b < 0x80) return { tam: b, prox: i + 1 };
  const n = b & 0x7f;
  if (!n || n > 4 || i + n >= buf.length) return null;
  let tam = 0;
  for (let k = 1; k <= n; k++) tam = tam * 256 + buf[i + k];
  return { tam, prox: i + 1 + n };
}
/** CPF do titular no subjectAltName do certificado ICP-Brasil (otherName 2.16.76.1.3.1). */
export function cpfIcpBrasil(der: Buffer): string | null {
  const i = der.indexOf(OID_SAN);
  if (i === -1) return null;
  let p = i + OID_SAN.length;
  if (der[p] === 0x01 && der[p + 1] === 0x01) p += 3;
  if (der[p] !== 0x04) return null;
  const o = lerTamanho(der, p + 1);
  if (!o || o.prox + o.tam > der.length) return null;
  const san = der.subarray(o.prox, o.prox + o.tam);
  for (let k = san.indexOf(OID_CPF_ICP); k !== -1; k = san.indexOf(OID_CPF_ICP, k + 1)) {
    let q = k + OID_CPF_ICP.length;
    if (san[q] !== 0xa0) continue;
    const ext = lerTamanho(san, q + 1);
    if (!ext) continue;
    q = ext.prox;
    if (![0x04, 0x13, 0x0c, 0x16].includes(san[q])) continue;
    const v = lerTamanho(san, q + 1);
    if (!v || v.prox + v.tam > san.length) continue;
    const cpf = san.subarray(v.prox, v.prox + v.tam).toString("latin1").slice(8, 19);
    if (cpfOk(cpf)) return cpf;
  }
  return null;
}

export type DadosCertificado = { titular: string; cpf: string | null; emissor: string | null; validoAte: Date; vencido: boolean };

/** Confere o .pfx e a senha; devolve titular, emissor e validade (nunca a chave). */
export function lerCertificado(pfx: Buffer, senha: string): DadosCertificado {
  let ctx: tls.SecureContext;
  try {
    ctx = tls.createSecureContext({ pfx, passphrase: senha });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    throw new ErroMni(/mac verify|bad decrypt|password/i.test(msg) ? "Senha do certificado incorreta." : "Arquivo de certificado inválido (use o .pfx/.p12 do A1).");
  }
  const der = (ctx.context as { getCertificate?: () => Buffer | null }).getCertificate?.();
  if (!der) throw new ErroMni("Não achei o certificado dentro do arquivo.");
  const x = new crypto.X509Certificate(der);
  const campo = (s: string, k: string) => (s.match(new RegExp(`(?:^|\\n)${k}=([^\\n]+)`)) || [])[1] || null;
  const cn = campo(x.subject, "CN") || "";
  const validoAte = new Date(x.validTo);
  return {
    titular: cn.split(":")[0] || cn,
    cpf: (cn.match(/:(\d{11})$/) || [])[1] || cpfIcpBrasil(x.raw),
    emissor: campo(x.issuer, "CN"),
    validoAte,
    vencido: validoAte < new Date(),
  };
}

// ---------- XML ----------

export const esc = (s: string) =>
  String(s).replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);
const caractere = (cp: number) =>
  Number.isInteger(cp) && cp >= 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff) ? String.fromCodePoint(cp) : "�";
const desc = (s: string) =>
  s.replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi, (_, e: string) => {
    const nomeada = ({ lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" } as Record<string, string>)[e.toLowerCase()];
    return nomeada ?? caractere(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
  });
const local = (n: string) => n.slice(n.indexOf(":") + 1);

export type NoXml = { nome: string; attrs: Record<string, string>; filhos: NoXml[]; texto: string };

const LIMITE_TAG = 64 * 1024;
const LIMITE_PROFUNDIDADE = 256;
const LIMITE_NOS = 500000;
const foraDoFormato = () => new ErroMni("Resposta do tribunal fora do formato esperado.", { temporario: true });

function lerAtributos(s: string, attrs: Record<string, string>) {
  const branco = (c: string) => c === " " || c === "\n" || c === "\r" || c === "\t";
  let i = 0;
  while (i < s.length) {
    while (i < s.length && branco(s[i])) i++;
    const ini = i;
    while (i < s.length && s[i] !== "=" && !branco(s[i])) i++;
    const nome = s.slice(ini, i);
    while (i < s.length && branco(s[i])) i++;
    if (!nome || s[i] !== "=") {
      i++;
      continue;
    }
    i++;
    while (i < s.length && branco(s[i])) i++;
    const aspa = s[i];
    if (aspa !== '"' && aspa !== "'") continue;
    const f = s.indexOf(aspa, i + 1);
    if (f === -1) break;
    if (!nome.startsWith("xmlns")) attrs[local(nome)] = desc(s.slice(i + 1, f));
    i = f + 1;
  }
}

function fimDaTag(xml: string, i: number): number {
  let aspa = "";
  for (const fim = Math.min(xml.length, i + LIMITE_TAG); i < fim; i++) {
    const c = xml[i];
    if (aspa) {
      if (c === aspa) aspa = "";
    } else if (c === '"' || c === "'") aspa = c;
    else if (c === ">") return i;
  }
  return -1;
}

/** Leitor de XML linear e com limites (XML hostil não trava o sistema). DOCTYPE é ignorado. */
export function lerXml(xml: string): NoXml {
  const raiz: NoXml = { nome: "#raiz", attrs: Object.create(null), filhos: [], texto: "" };
  const pilha = [raiz];
  const n = xml.length;
  let i = 0;
  let nos = 0;
  const pular = (fecho: string, de: number) => {
    const f = xml.indexOf(fecho, de);
    return f === -1 ? n : f + fecho.length;
  };
  while (i < n) {
    const lt = xml.indexOf("<", i);
    const topo = pilha[pilha.length - 1];
    if (lt === -1 || lt > i) topo.texto += desc(xml.slice(i, lt === -1 ? n : lt));
    if (lt === -1) break;
    if (xml.startsWith("<!--", lt)) {
      i = pular("-->", lt + 4);
      continue;
    }
    if (xml.startsWith("<![CDATA[", lt)) {
      const f = xml.indexOf("]]>", lt + 9);
      topo.texto += xml.slice(lt + 9, f === -1 ? n : f);
      i = f === -1 ? n : f + 3;
      continue;
    }
    if (xml.startsWith("<?", lt)) {
      i = pular("?>", lt + 2);
      continue;
    }
    if (xml.startsWith("<!", lt)) {
      i = pular(">", lt + 2);
      continue;
    }
    const gt = fimDaTag(xml, lt + 1);
    if (gt === -1) throw foraDoFormato();
    const dentro = xml.slice(lt + 1, gt);
    i = gt + 1;
    if (dentro[0] === "/") {
      const nome = local(dentro.slice(1).trim());
      for (let k = pilha.length - 1; k > 0; k--)
        if (pilha[k].nome === nome) {
          pilha.length = k;
          break;
        }
      continue;
    }
    const auto = dentro.endsWith("/");
    const corpo = auto ? dentro.slice(0, -1) : dentro;
    const espaco = corpo.search(/\s/);
    const nomeTag = espaco === -1 ? corpo : corpo.slice(0, espaco);
    if (!nomeTag) throw foraDoFormato();
    if (++nos > LIMITE_NOS) throw foraDoFormato();
    const attrs: Record<string, string> = Object.create(null);
    if (espaco !== -1) lerAtributos(corpo.slice(espaco), attrs);
    const no: NoXml = { nome: local(nomeTag), attrs, filhos: [], texto: "" };
    topo.filhos.push(no);
    if (!auto) {
      if (pilha.length > LIMITE_PROFUNDIDADE) throw foraDoFormato();
      pilha.push(no);
    }
  }
  return raiz;
}

export const filho = (no: NoXml | null | undefined, nome: string) => no?.filhos.find((f) => f.nome === nome) ?? null;
const filhos = (no: NoXml | null | undefined, nome: string) => (no?.filhos ?? []).filter((f) => f.nome === nome);
export const buscar = (no: NoXml | null, nome: string): NoXml | null => {
  const fila = no ? [no] : [];
  while (fila.length) {
    const x = fila.pop()!;
    if (x.nome === nome) return x;
    for (let k = x.filhos.length - 1; k >= 0; k--) fila.push(x.filhos[k]);
  }
  return null;
};
export const textoDe = (no: NoXml | null | undefined) => (no ? no.texto.trim() : null);

/** "AAAAMMDDHHMMSS" (horário de Brasília) → Date. */
export function dataHoraMni(s: string | undefined): Date | null {
  const d = String(s || "").replace(/\D/g, "");
  if (d.length < 8) return null;
  const p = (a: number, b: number) => d.slice(a, b) || "00";
  const t = new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T${p(8, 10)}:${p(10, 12)}:${p(12, 14)}-03:00`);
  return Number.isNaN(t.getTime()) ? null : t;
}

// ---------- requisição e resposta ----------

export function envelopeConsulta({
  cpf,
  senha,
  numero,
  movimentos = true,
  documentos = false,
  idsDocumentos = [],
}: {
  cpf: string;
  senha: string;
  numero: string;
  movimentos?: boolean;
  documentos?: boolean;
  idsDocumentos?: string[];
}): string {
  const t = (n: string, v: string | null | undefined) => (v === undefined || v === null ? "" : `<tip:${n}>${esc(v)}</tip:${n}>`);
  return (
    `<?xml version="1.0" encoding="UTF-8"?><soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ser="${NS_SERVICO}" xmlns:tip="${NS_TIPOS}">` +
    "<soapenv:Header/><soapenv:Body><ser:consultarProcesso>" +
    t("idConsultante", cpf) +
    t("senhaConsultante", senha) +
    t("numeroProcesso", numero) +
    t("movimentos", String(movimentos)) +
    t("incluirCabecalho", "true") +
    t("incluirDocumentos", String(documentos)) +
    idsDocumentos.map((id) => t("documento", id)).join("") +
    "</ser:consultarProcesso></soapenv:Body></soapenv:Envelope>"
  );
}

/** Resposta MTOM (multipart/related): separa o XML e os anexos por Content-ID. */
export function separarMtom(corpo: Buffer, contentType: string): { xml: string; anexos: Map<string, Buffer> } {
  const b = (String(contentType).match(/boundary="?([^";]+)"?/i) || [])[1];
  if (!/multipart\/related/i.test(contentType) || !b) return { xml: corpo.toString("utf8"), anexos: new Map() };
  const primeira = Buffer.from(`--${b}`);
  const sep = Buffer.from(`\r\n--${b}`);
  const partes: Buffer[] = [];
  let i = corpo.indexOf(primeira);
  let tamSep = primeira.length;
  while (i !== -1) {
    const inicio = i + tamSep;
    if (corpo.subarray(inicio, inicio + 2).toString() === "--") break;
    const prox = corpo.indexOf(sep, inicio);
    if (prox === -1) break;
    partes.push(corpo.subarray(inicio, prox));
    i = prox;
    tamSep = sep.length;
  }
  const anexos = new Map<string, Buffer>();
  let xml: string | null = null;
  for (const p of partes) {
    const fim = p.indexOf("\r\n\r\n");
    if (fim === -1) continue;
    const cab = p.subarray(0, fim).toString("latin1");
    let dados = p.subarray(fim + 4);
    if (/content-transfer-encoding:\s*base64/i.test(cab)) dados = Buffer.from(dados.toString("latin1").replace(/\s+/g, ""), "base64");
    const cid = (cab.match(/content-id:\s*<?([^>\r\n]+)>?/i) || [])[1];
    if (xml === null && /xml/i.test(cab)) xml = dados.toString("utf8");
    else if (cid) anexos.set(cid.trim(), dados);
  }
  return { xml: xml || "", anexos };
}

export type DocumentoMni = {
  idDocumento: string;
  tipo: string | null;
  descricao: string | null;
  dataHora: Date | null;
  mimetype: string | null;
  nivelSigilo: number | null;
  vinculadoA: string | null;
  conteudo: Buffer | null;
};

export type ParteMni = {
  polo: string | null;
  nome: string;
  tipoPessoa: string | null;
  documento: string | null;
  advogados: { nome: string | null; oab: string | null }[];
};

export type ProcessoMni = {
  numero: string | null;
  classeCodigo: number | null;
  dataAjuizamento: Date | null;
  valorCausa: number | null;
  orgaoJulgador: string | null;
  nivelSigilo: number | null;
  partes: ParteMni[];
  movimentos: { dataHora: Date | null; codigo: number | null; complementos: string[] }[];
  documentos: DocumentoMni[];
};

export function lerResposta(xml: string, anexos = new Map<string, Buffer>()): ProcessoMni {
  const doc = lerXml(xml);
  const falta = buscar(doc, "Fault");
  if (falta) throw new ErroMni(`O tribunal recusou: ${textoDe(buscar(falta, "faultstring")) || "erro no MNI"}`);
  const resp = buscar(doc, "consultarProcessoResposta");
  if (!resp) throw new ErroMni("Resposta do MNI fora do formato esperado.", { temporario: true });
  const sucesso = textoDe(filho(resp, "sucesso")) === "true";
  const mensagem = textoDe(filho(resp, "mensagem"));
  if (!sucesso) throw new ErroMni(mensagem ? `O tribunal respondeu: ${mensagem}` : "O tribunal não devolveu o processo.");
  const proc = filho(resp, "processo");
  const db = filho(proc, "dadosBasicos");
  if (!db) throw new ErroMni("O tribunal não devolveu os dados do processo.");
  const conteudoDe = (d: NoXml): Buffer | null => {
    const c = filho(d, "conteudo");
    if (!c) return null;
    const inc = filho(c, "Include");
    if (inc) return anexos.get(decodeURIComponent(String(inc.attrs.href || "").replace(/^cid:/, ""))) ?? null;
    const b = c.texto.replace(/\s+/g, "");
    return b ? Buffer.from(b, "base64") : null;
  };
  const lerDoc = (d: NoXml, vinculadoA: string | null = null): DocumentoMni => ({
    idDocumento: d.attrs.idDocumento,
    tipo: d.attrs.tipoDocumento || null,
    descricao: d.attrs.descricao || null,
    dataHora: dataHoraMni(d.attrs.dataHora),
    mimetype: d.attrs.mimetype || null,
    nivelSigilo: d.attrs.nivelSigilo != null ? Number(d.attrs.nivelSigilo) : null,
    vinculadoA,
    conteudo: conteudoDe(d),
  });
  const documentos: DocumentoMni[] = [];
  for (const d of filhos(proc, "documento")) {
    if (!d.attrs.idDocumento) continue;
    documentos.push(lerDoc(d));
    for (const v of filhos(d, "documentoVinculado")) if (v.attrs.idDocumento) documentos.push(lerDoc(v, d.attrs.idDocumento));
  }
  const valor = textoDe(filho(db, "valorCausa"));
  const orgao = filho(db, "orgaoJulgador");
  return {
    numero: db.attrs.numero || null,
    classeCodigo: db.attrs.classeProcessual ? Number(db.attrs.classeProcessual) : null,
    dataAjuizamento: dataHoraMni(db.attrs.dataAjuizamento),
    valorCausa: valor && !Number.isNaN(Number(valor)) ? Number(valor) : null,
    orgaoJulgador: orgao?.attrs.nomeOrgao || null,
    nivelSigilo: db.attrs.nivelSigilo != null ? Number(db.attrs.nivelSigilo) : null,
    partes: filhos(db, "polo")
      .flatMap((p) =>
        filhos(p, "parte").map((pt) => {
          const pessoa = filho(pt, "pessoa");
          return {
            polo: p.attrs.polo || null,
            nome: pessoa?.attrs.nome || "",
            tipoPessoa: pessoa?.attrs.tipoPessoa || null,
            documento: (pessoa?.attrs.numeroDocumentoPrincipal || "").toUpperCase().replace(/[^0-9A-Z]/g, "") || null,
            advogados: filhos(pt, "advogado").map((a) => ({ nome: a.attrs.nome || null, oab: a.attrs.inscricao || null })),
          };
        })
      )
      .filter((p) => p.nome),
    movimentos: filhos(proc, "movimento").map((mv) => ({
      dataHora: dataHoraMni(mv.attrs.dataHora),
      codigo: Number(filho(mv, "movimentoNacional")?.attrs.codigoNacional) || null,
      complementos: [...filhos(mv, "complemento"), ...filhos(filho(mv, "movimentoNacional"), "complemento")]
        .map(textoDe)
        .filter((c): c is string => !!c),
    })),
    documentos,
  };
}

// ---------- chamada ----------

const MSG_BLOQUEIO =
  "O tribunal bloqueia o acesso ao MNI vindo de fora (só libera para quem ele credenciou). Não é erro de senha: peça ao tribunal o credenciamento para o MNI.";

function chamarMni({
  endpoint,
  xml,
  pfx,
  pfxSenha,
  limite,
}: {
  endpoint: string;
  xml: string;
  pfx?: Buffer | null;
  pfxSenha?: string | null;
  limite: number;
}): Promise<{ xml: string; anexos: Map<string, Buffer> }> {
  const url = validarEndpoint(endpoint);
  return new Promise((ok, erro) => {
    let feito = false;
    let respondeu = false;
    const terminar = (fn: () => void) => {
      if (!feito) {
        feito = true;
        clearTimeout(prazo);
        fn();
      }
    };
    const req = https.request(
      url,
      {
        method: "POST",
        timeout: 60000,
        headers: { "Content-Type": "text/xml; charset=utf-8", SOAPAction: `"${NS_SERVICO}consultarProcesso"`, "Content-Length": Buffer.byteLength(xml) },
        ...(pfx ? { pfx, passphrase: pfxSenha ?? undefined } : {}),
      },
      (res) => {
        respondeu = true;
        const pedacos: Buffer[] = [];
        let tam = 0;
        res.on("data", (p: Buffer) => {
          tam += p.length;
          if (tam > limite) {
            req.destroy(new ErroMni("Resposta do tribunal grande demais."));
            return;
          }
          pedacos.push(p);
        });
        res.on("aborted", () => terminar(() => erro(new ErroMni("O tribunal cortou a resposta.", { temporario: true }))));
        res.on("error", () => terminar(() => erro(new ErroMni("O tribunal cortou a resposta.", { temporario: true }))));
        res.on("end", () => {
          const corpo = Buffer.concat(pedacos);
          const inicio = corpo.toString("utf8", 0, 4000);
          const status = res.statusCode ?? 0;
          if (status >= 400 && !/Fault/.test(inicio)) {
            const barrado = status === 403 && /<html|access denied|edgesuite|cloudflare/i.test(inicio);
            const msg = barrado
              ? MSG_BLOQUEIO
              : status === 401 || status === 403
                ? "O tribunal recusou o acesso (confira CPF, senha e certificado)."
                : `O tribunal respondeu com erro (HTTP ${status}).`;
            return terminar(() => erro(new ErroMni(msg, { temporario: status >= 500 || status === 429 })));
          }
          try {
            const r = separarMtom(corpo, String(res.headers["content-type"] || ""));
            terminar(() => ok(r));
          } catch {
            terminar(() => erro(foraDoFormato()));
          }
        });
      }
    );
    const prazo = setTimeout(() => req.destroy(new ErroMni("O tribunal não terminou de responder a tempo.", { temporario: true })), 120000);
    req.on("timeout", () =>
      req.destroy(
        new ErroMni(
          respondeu
            ? "O tribunal não respondeu a tempo."
            : `O tribunal não respondeu: o MNI pode estar fora do ar ou ${MSG_BLOQUEIO.charAt(0).toLowerCase()}${MSG_BLOQUEIO.slice(1)}`,
          { temporario: true }
        )
      )
    );
    req.on("error", (e) =>
      terminar(() =>
        erro(
          e instanceof ErroMni
            ? e
            : new ErroMni(
                /certificate|handshake|ssl|tls/i.test(e.message)
                  ? "Falha na conexão segura com o tribunal (o certificado pode ser exigido ou estar vencido)."
                  : "Sem conexão com o tribunal.",
                { temporario: true }
              )
        )
      )
    );
    req.on("close", () => terminar(() => erro(new ErroMni("A conexão com o tribunal caiu.", { temporario: true }))));
    req.end(xml);
  });
}

export async function consultarProcessoMni({
  endpoint,
  cpf,
  senha,
  pfx,
  pfxSenha,
  numero,
  idsDocumentos = [],
}: {
  endpoint: string;
  cpf: string;
  senha: string;
  pfx?: Buffer | null;
  pfxSenha?: string | null;
  numero: string;
  idsDocumentos?: string[];
}): Promise<ProcessoMni> {
  const comDocumento = idsDocumentos.length > 0;
  const xml = envelopeConsulta({ cpf, senha, numero, movimentos: !comDocumento, documentos: comDocumento, idsDocumentos });
  const { xml: resposta, anexos } = await chamarMni({ endpoint, xml, pfx, pfxSenha, limite: comDocumento ? LIMITE_DOCUMENTO : LIMITE_CONSULTA });
  try {
    return lerResposta(resposta, anexos);
  } catch (e) {
    if (e instanceof ErroMni) throw e;
    throw foraDoFormato();
  }
}
