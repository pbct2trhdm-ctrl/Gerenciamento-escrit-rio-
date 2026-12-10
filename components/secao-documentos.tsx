import Link from "next/link";
import path from "path";
import {
  listarDocumentos,
  type AlvoPasta,
  type ArquivoListado,
} from "@/lib/pastas";
import { abrirNoMac, criarPastaDe, enviarDocumentos, vincularPastaExistente } from "@/lib/actions/documentos";
import { BotaoEnvio } from "@/components/botao-envio";
import { EnviarDocumentosForm } from "@/components/enviar-documentos-form";
import { classeBotaoPrimario, classeBotaoSecundario, classeInputAuto, classeTituloSecao } from "@/lib/estilos";

const DATA_CURTA = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });

function tamanhoLegivel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

const ROTULO_EXTENSAO: Record<string, { texto: string; classe: string }> = {
  ".pdf": { texto: "PDF", classe: "bg-red-50 text-red-700 border-red-200" },
  ".doc": { texto: "DOC", classe: "bg-blue-50 text-blue-700 border-blue-200" },
  ".docx": { texto: "DOC", classe: "bg-blue-50 text-blue-700 border-blue-200" },
  ".pages": { texto: "PAG", classe: "bg-orange-50 text-orange-700 border-orange-200" },
  ".xls": { texto: "XLS", classe: "bg-green-50 text-green-700 border-green-200" },
  ".xlsx": { texto: "XLS", classe: "bg-green-50 text-green-700 border-green-200" },
  ".jpg": { texto: "IMG", classe: "bg-purple-50 text-purple-700 border-purple-200" },
  ".jpeg": { texto: "IMG", classe: "bg-purple-50 text-purple-700 border-purple-200" },
  ".png": { texto: "IMG", classe: "bg-purple-50 text-purple-700 border-purple-200" },
  ".heic": { texto: "IMG", classe: "bg-purple-50 text-purple-700 border-purple-200" },
};

function SeloArquivo({ nome }: { nome: string }) {
  const rotulo = ROTULO_EXTENSAO[path.extname(nome).toLowerCase()] ?? {
    texto: path.extname(nome).slice(1, 4).toUpperCase() || "ARQ",
    classe: "bg-slate-50 text-texto-secundario border-slate-200",
  };
  return (
    <span className={`inline-flex w-10 shrink-0 justify-center rounded border py-0.5 text-[10px] font-bold ${rotulo.classe}`}>
      {rotulo.texto}
    </span>
  );
}

function LinhaArquivo({ arquivo }: { arquivo: ArquivoListado }) {
  const url = `/api/documentos?c=${encodeURIComponent(arquivo.relativo)}`;
  return (
    <li className="flex items-center gap-3 px-3 py-2 text-sm">
      <SeloArquivo nome={arquivo.nome} />
      <a href={url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate font-medium hover:underline" title={arquivo.nome}>
        {arquivo.nome}
      </a>
      <span className="hidden shrink-0 text-xs tabular-nums text-texto-secundario sm:inline">
        {tamanhoLegivel(arquivo.tamanho)} · {DATA_CURTA.format(arquivo.modificado)}
      </span>
      <form action={abrirNoMac.bind(null, arquivo.relativo, false)} className="hidden md:block">
        <button type="submit" className="text-xs text-accent hover:underline" title="Abre no aplicativo do Mac (Word, Pré-Visualização…)">
          Abrir no Mac
        </button>
      </form>
      <a href={`${url}&baixar=1`} className="text-xs text-texto-secundario hover:underline">
        Baixar
      </a>
    </li>
  );
}

/**
 * Documentos da pasta do cliente ou do processo na pasta do Escritório:
 * lista por subpasta, envio de arquivos e atalhos para o Finder.
 */
export async function SecaoDocumentos({ alvo }: { alvo: AlvoPasta }) {
  const documentos = await listarDocumentos(alvo);
  const ehCliente = alvo.tipo === "cliente";

  return (
    <section id="documentos" className="scroll-mt-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className={classeTituloSecao}>Documentos</h2>
        {documentos.situacao === "ok" && (
          <form action={abrirNoMac.bind(null, documentos.pastaRelativa, false)} className="hidden md:block">
            <button type="submit" className={classeBotaoSecundario}>
              Abrir pasta no Finder
            </button>
          </form>
        )}
      </div>

      {documentos.situacao === "sem_configuracao" ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-superficie/60 px-4 py-4 text-sm text-texto-secundario">
          A pasta do Escritório ainda não foi escolhida.{" "}
          <Link href="/configuracoes#pastas" className="text-accent underline">
            Configurar em Configurações
          </Link>
          .
        </p>
      ) : documentos.situacao === "erro" ? (
        <p className="rounded-lg border border-critico/30 bg-critico-fundo px-4 py-3 text-sm text-critico">{documentos.mensagem}</p>
      ) : documentos.situacao === "sem_pasta" ? (
        <div className="space-y-3 rounded-2xl border border-dashed border-slate-300 bg-superficie/60 px-4 py-4 text-sm">
          {documentos.clienteSemPasta ? (
            <p className="text-texto-secundario">
              O cliente deste processo ainda não tem pasta. Vincule a pasta do cliente na ficha dele ou em{" "}
              <Link href="/configuracoes/pastas" className="text-accent underline">
                Vincular pastas
              </Link>
              .
            </p>
          ) : (
            <>
              <p className="text-texto-secundario">
                {ehCliente
                  ? "Este cliente ainda não está ligado a uma pasta do OneDrive."
                  : "Não encontrei a pasta deste processo dentro da pasta do cliente (procuro pelo número)."}
              </p>
              {documentos.opcoes.length > 0 && (
                <form action={vincularPastaExistente.bind(null, alvo)} className="flex flex-wrap items-center gap-2">
                  <label htmlFor="pasta-existente" className="sr-only">
                    Pasta existente
                  </label>
                  <select
                    id="pasta-existente"
                    name="pasta"
                    required
                    defaultValue={documentos.opcoes.find((o) => o.sugerida)?.nome ?? ""}
                    className={`${classeInputAuto} min-w-0 flex-1`}
                  >
                    <option value="" disabled>
                      Escolher uma pasta que já existe…
                    </option>
                    {documentos.opcoes.map((o) => (
                      <option key={o.nome} value={o.nome}>
                        {o.nome}
                        {o.sugerida ? " (sugerida)" : ""}
                      </option>
                    ))}
                  </select>
                  <BotaoEnvio className={classeBotaoPrimario} textoAguardando="Vinculando…">
                    Usar esta pasta
                  </BotaoEnvio>
                </form>
              )}
              <form action={criarPastaDe.bind(null, alvo)}>
                <BotaoEnvio className={classeBotaoSecundario} textoAguardando="Criando…">
                  {documentos.opcoes.length > 0 ? "Ou criar uma pasta nova" : "Criar a pasta"}
                </BotaoEnvio>
              </form>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <p className="truncate text-xs text-texto-secundario" title={documentos.pastaRelativa}>
            📁 {documentos.pastaRelativa.split(path.sep).join(" / ")}
            {documentos.manual && " · pasta do seu OneDrive, usada como está"}
          </p>
          <EnviarDocumentosForm subpastas={documentos.destinos} action={enviarDocumentos.bind(null, alvo)} />
          {documentos.grupos.length === 0 && (
            <p className="text-sm text-texto-secundario">A pasta está vazia.</p>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            {documentos.grupos.map((grupo) => (
              <div key={grupo.pasta} className="min-w-0 rounded-2xl border border-borda-suave bg-superficie shadow-xs">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
                  <h3 className="text-sm font-semibold">
                    {grupo.pasta} <span className="font-normal text-texto-secundario">· {grupo.arquivos.length}</span>
                  </h3>
                  <form action={abrirNoMac.bind(null, grupo.relativo, false)} className="hidden md:block">
                    <button type="submit" className="text-xs text-accent hover:underline">
                      Abrir pasta
                    </button>
                  </form>
                </div>
                {grupo.arquivos.length === 0 ? (
                  <p className="px-3 py-3 text-sm text-texto-secundario/70">Vazia</p>
                ) : (
                  <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                    {grupo.arquivos.map((arquivo) => (
                      <LinhaArquivo key={arquivo.relativo} arquivo={arquivo} />
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>

          {documentos.processos && documentos.processos.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-semibold">Pastas dos processos</h3>
              <ul className="divide-y divide-slate-100 rounded-2xl border border-borda-suave bg-superficie shadow-xs">
                {documentos.processos.map((p) => (
                  <li key={p.relativo} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <span aria-hidden="true">📁</span>
                    {p.href ? (
                      <Link href={p.href} className="min-w-0 flex-1 truncate font-medium hover:underline">
                        {p.nome}
                      </Link>
                    ) : (
                      <span className="min-w-0 flex-1 truncate font-medium">{p.nome}</span>
                    )}
                    <span className="shrink-0 text-xs text-texto-secundario">
                      {p.total} arquivo{p.total === 1 ? "" : "s"}
                    </span>
                    <form action={abrirNoMac.bind(null, p.relativo, false)} className="hidden md:block">
                      <button type="submit" className="text-xs text-accent hover:underline">
                        Abrir pasta
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
