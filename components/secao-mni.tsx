import { prisma } from "@/lib/prisma";
import { decifrar, enderecosDe } from "@/lib/mni-config";
import { esquecerSenhaMni, removerCertificadoMni, salvarConfiguracaoMni } from "@/lib/actions/mni";
import { LABEL_TRIBUNAL, TODOS_TRIBUNAIS } from "@/lib/tribunais";
import { classeBotaoPerigo, classeBotaoPrimario, classeCard, classeInput, classeLabel, classeTituloSecao } from "@/lib/estilos";
import { Badge } from "@/components/badge";
import { formatarData } from "@/lib/formatacao";

function mensagemDe(retorno?: string): { texto: string; ok: boolean } | null {
  if (!retorno) return null;
  if (retorno === "salvo") return { texto: "Configuração do PJe salva.", ok: true };
  if (retorno === "certificado-removido") return { texto: "Certificado removido deste computador.", ok: true };
  if (retorno === "senha-apagada") return { texto: "Senha do PJe apagada deste computador.", ok: true };
  if (retorno === "cpf") return { texto: "CPF inválido.", ok: false };
  if (retorno.startsWith("certificado:")) return { texto: retorno.slice(12), ok: false };
  if (retorno.startsWith("endereco:")) {
    const [, tribunal, ...resto] = retorno.split(":");
    return { texto: `${tribunal}: ${resto.join(":")}`, ok: false };
  }
  return null;
}

/** Configurações → PJe (MNI). */
export async function SecaoMni({ retorno }: { retorno?: string }) {
  const [config, emUso] = await Promise.all([
    prisma.configuracaoMni.findUnique({ where: { id: 1 } }),
    prisma.processo.findMany({ where: { tribunal: { not: null } }, distinct: ["tribunal"], select: { tribunal: true } }),
  ]);
  const enderecos = enderecosDe(config?.enderecos);
  const tribunais = [...new Set([...emUso.map((p) => p.tribunal!).filter(Boolean), ...Object.keys(enderecos)])].sort();
  const temSenha = !!decifrar(config?.senhaCifrada ?? null);
  const aviso = mensagemDe(retorno);
  const pronto = !!config?.cpf && temSenha && Object.keys(enderecos).length > 0;

  return (
    <>
      <h2 id="mni" className={`${classeTituloSecao} mb-3 scroll-mt-6`}>
        PJe (MNI) — experimental
      </h2>
      <p className="mb-4 text-sm text-texto-secundario">
        Consulta o processo direto no PJe pelo MNI do CNJ: partes, valor da causa, órgão julgador e a lista de documentos,
        com download (o documento vai também para a pasta do processo). Só lê: não registra ciência de intimação. Muitos
        tribunais só liberam o MNI para advogados credenciados; se o tribunal recusar, a mensagem explica.
      </p>
      <form action={salvarConfiguracaoMni} className={`${classeCard} mb-10 space-y-4 text-sm`}>
        <div className="flex items-center justify-between gap-3">
          <p className="font-medium">Situação</p>
          <Badge tier={pronto ? "tranquilo" : "atencao"}>{pronto ? "Pronto para consultar" : "Incompleto"}</Badge>
        </div>
        {aviso && (
          <p role="status" className={aviso.ok ? "text-tranquilo" : "text-critico"}>
            {aviso.texto}
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={classeLabel} htmlFor="mni-cpf">
              Seu CPF (login do PJe)
            </label>
            <input id="mni-cpf" name="cpf" defaultValue={config?.cpf ?? ""} inputMode="numeric" className={classeInput} />
          </div>
          <div>
            <label className={classeLabel} htmlFor="mni-senha">
              Senha do PJe {temSenha && <span className="font-normal text-texto-secundario">(gravada — deixe em branco para manter)</span>}
            </label>
            <input id="mni-senha" name="senha" type="password" autoComplete="off" className={classeInput} />
          </div>
        </div>
        <p className="text-xs text-texto-secundario">
          A senha fica cifrada, com uma chave que existe só neste computador (não vai para o backup).
        </p>

        <div className="border-t border-borda-suave pt-4">
          <p className="font-medium">Certificado digital A1 (opcional)</p>
          <p className="mb-2 text-xs text-texto-secundario">Só se o tribunal exigir o certificado para o MNI. Arquivo .pfx ou .p12.</p>
          {config?.certificadoNome ? (
            <p className="mb-2">
              {config.certificadoNome}
              {config.certificadoValidoAte && ` · válido até ${formatarData(config.certificadoValidoAte)}`}
            </p>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <input name="certificado" type="file" accept=".pfx,.p12,application/x-pkcs12" className="text-sm" aria-label="Arquivo do certificado" />
            <input name="senhaCertificado" type="password" placeholder="Senha do certificado" autoComplete="off" className={classeInput} />
          </div>
        </div>

        <div className="border-t border-borda-suave pt-4">
          <p className="font-medium">Endereço do PJe de cada tribunal</p>
          <p className="mb-2 text-xs text-texto-secundario">
            Cole o endereço do PJe que você usa no navegador (ex.: https://pje.tribunal.jus.br/pje). O sistema completa o
            caminho do MNI (/pje/intercomunicacao). Se o tribunal informar um endereço próprio do MNI, cole esse.
          </p>
          <div className="space-y-2">
            {tribunais.map((t) => (
              <div key={t} className="grid items-center gap-2 sm:grid-cols-[8rem_1fr]">
                <label htmlFor={`end-${t}`} className="text-sm">
                  {LABEL_TRIBUNAL[t]?.split(" — ")[0] ?? t}
                </label>
                <input id={`end-${t}`} name={`endereco_${t}`} defaultValue={enderecos[t] ?? ""} placeholder="https://…jus.br/pje" className={classeInput} />
              </div>
            ))}
            <div className="grid items-center gap-2 sm:grid-cols-[8rem_1fr]">
              <select name="novoTribunal" defaultValue="" className={classeInput} aria-label="Outro tribunal">
                <option value="">Outro…</option>
                {TODOS_TRIBUNAIS.filter((t) => !tribunais.includes(t)).map((t) => (
                  <option key={t} value={t}>
                    {LABEL_TRIBUNAL[t]?.split(" — ")[0] ?? t}
                  </option>
                ))}
              </select>
              <input name="novoEndereco" placeholder="https://…jus.br/pje" className={classeInput} aria-label="Endereço do outro tribunal" />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button className={classeBotaoPrimario}>Salvar PJe</button>
          {temSenha && (
            <button formAction={esquecerSenhaMni} formNoValidate className={classeBotaoPerigo}>
              Apagar a senha do PJe
            </button>
          )}
          {config?.certificadoNome && (
            <button formAction={removerCertificadoMni} formNoValidate className={classeBotaoPerigo}>
              Remover o certificado
            </button>
          )}
        </div>
      </form>
    </>
  );
}
