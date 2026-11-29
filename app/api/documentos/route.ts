import { createReadStream, existsSync, statSync } from "fs";
import path from "path";
import { Readable } from "stream";
import { caminhoDentroDaRaiz } from "@/lib/pastas";

const TIPOS: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".heic": "image/heic",
  ".txt": "text/plain; charset=utf-8",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".odt": "application/vnd.oasis.opendocument.text",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".mp4": "video/mp4",
};

/** Entrega um arquivo da pasta do Escritório (?c=caminho relativo à raiz). */
export async function GET(request: Request) {
  const relativo = new URL(request.url).searchParams.get("c") ?? "";
  const absoluto = await caminhoDentroDaRaiz(relativo);
  if (!absoluto || !existsSync(absoluto) || !statSync(absoluto).isFile()) {
    return new Response("Arquivo não encontrado.", { status: 404 });
  }
  const nome = path.basename(absoluto);
  const tipo = TIPOS[path.extname(nome).toLowerCase()] ?? "application/octet-stream";
  const baixar = new URL(request.url).searchParams.get("baixar") === "1";
  return new Response(Readable.toWeb(createReadStream(absoluto)) as ReadableStream, {
    headers: {
      "Content-Type": tipo,
      "Content-Length": String(statSync(absoluto).size),
      "Content-Disposition": `${baixar ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(nome)}`,
      "Cache-Control": "no-store",
    },
  });
}
