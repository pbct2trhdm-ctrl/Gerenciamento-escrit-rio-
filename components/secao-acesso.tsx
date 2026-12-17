import { headers } from "next/headers";
import { lerAcesso, pedidoLocal } from "@/lib/acesso";
import { desconectarTodosOsAparelhos, desligarAcessoDeFora, sair, salvarSenhaDeAcesso } from "@/lib/actions/acesso";
import { classeBotaoPerigo, classeBotaoPrimario, classeBotaoSecundario, classeCard, classeInput, classeLabel, classeTituloSecao } from "@/lib/estilos";
import { Badge } from "@/components/badge";

const RETORNOS: Record<string, { texto: string; ok: boolean }> = {
  salva: { texto: "Senha salva. O acesso pela internet está liberado com ela.", ok: true },
  desconectados: { texto: "Todos os aparelhos foram desconectados; cada um precisa entrar de novo.", ok: true },
  desligado: { texto: "Acesso de fora desligado. Pela internet, ninguém entra até você definir uma senha de novo.", ok: true },
  atual: { texto: "A senha atual não confere.", ok: false },
  curta: { texto: "A senha nova precisa ter pelo menos 10 caracteres.", ok: false },
  diferentes: { texto: "A confirmação não é igual à senha nova.", ok: false },
};

/** Configurações → Acesso de fora do escritório (senha da internet). */
export async function SecaoAcesso({ retorno }: { retorno?: string }) {
  const ativo = !!lerAcesso();
  const local = pedidoLocal(await headers());
  const aviso = retorno ? RETORNOS[retorno] : undefined;

  return (
    <>
      <h2 id="acesso" className={`${classeTituloSecao} mb-3 scroll-mt-6`}>
        Acesso de fora do escritório
      </h2>
      <p className="mb-4 text-sm text-texto-secundario">
        Para abrir o sistema pelo celular ou de outro lugar, pela internet. No computador do escritório e no Wi-Fi do
        escritório ele continua abrindo direto, sem senha. O passo a passo para publicar o endereço (Cloudflare Tunnel) está
        no arquivo <code>ACESSO-REMOTO.md</code>, na pasta do sistema.
      </p>
      <div className={`${classeCard} mb-10 space-y-4 text-sm`}>
        <div className="flex items-center justify-between gap-3">
          <p className="font-medium">Senha para entrar pela internet</p>
          <Badge tier={ativo ? "tranquilo" : "atencao"}>{ativo ? "Definida — acesso liberado" : "Não definida — acesso bloqueado"}</Badge>
        </div>
        {aviso && (
          <p role="status" className={aviso.ok ? "text-tranquilo" : "text-critico"}>
            {aviso.texto}
          </p>
        )}
        <form action={salvarSenhaDeAcesso} className="grid gap-3 sm:grid-cols-3">
          {ativo && (
            <div>
              <label className={classeLabel} htmlFor="senhaAtual">
                Senha atual
              </label>
              <input id="senhaAtual" name="senhaAtual" type="password" required autoComplete="current-password" className={classeInput} />
            </div>
          )}
          <div>
            <label className={classeLabel} htmlFor="novaSenha">
              {ativo ? "Senha nova" : "Senha"}
            </label>
            <input id="novaSenha" name="novaSenha" type="password" required minLength={10} autoComplete="new-password" className={classeInput} />
          </div>
          <div>
            <label className={classeLabel} htmlFor="confirmacao">
              Repita a senha
            </label>
            <input id="confirmacao" name="confirmacao" type="password" required minLength={10} autoComplete="new-password" className={classeInput} />
          </div>
          <div className="sm:col-span-3">
            <button className={classeBotaoPrimario}>{ativo ? "Trocar a senha" : "Definir a senha e liberar o acesso"}</button>
            <p className="mt-1 text-xs text-texto-secundario">
              Pelo menos 10 caracteres. Use uma frase que só você saiba (ex.: três palavras e um número). Trocar a senha
              desconecta os aparelhos que já tinham entrado.
            </p>
          </div>
        </form>
        {ativo && (
          <div className="flex flex-wrap items-end gap-3 border-t border-borda-suave pt-4">
            <form action={desconectarTodosOsAparelhos}>
              <button className={classeBotaoSecundario}>Desconectar todos os aparelhos</button>
            </form>
            <form action={desligarAcessoDeFora} className="flex flex-wrap items-end gap-2">
              <div>
                <label className="mb-1 block text-xs text-texto-secundario" htmlFor="senhaDesligar">
                  Para desligar, digite a senha atual
                </label>
                <input id="senhaDesligar" name="senhaAtual" type="password" required className={`${classeInput} w-48`} />
              </div>
              <button className={classeBotaoPerigo}>Desligar o acesso de fora</button>
            </form>
            {!local && (
              <form action={sair}>
                <button className={classeBotaoSecundario}>Sair deste aparelho</button>
              </form>
            )}
          </div>
        )}
      </div>
    </>
  );
}
