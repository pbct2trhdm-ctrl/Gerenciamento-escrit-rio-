"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  COOKIE_SESSAO,
  conferirSenha,
  definirSenha,
  desconectarTodos,
  lerAcesso,
  novaSessao,
  removerSenha,
} from "@/lib/acesso";

/** Tentativas erradas por endereço: no máximo 5 a cada 15 minutos. */
const tentativas = new Map<string, number[]>();
const JANELA = 15 * 60 * 1000;
const MAXIMO = 5;

function destinoSeguro(volta: FormDataEntryValue | null): string {
  const texto = (volta ?? "").toString();
  return texto.startsWith("/") && !texto.startsWith("//") && !texto.startsWith("/entrar") ? texto : "/";
}

export async function entrar(formData: FormData) {
  const h = await headers();
  const ip = h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const agora = Date.now();
  const recentes = (tentativas.get(ip) ?? []).filter((t) => agora - t < JANELA);
  const volta = destinoSeguro(formData.get("volta"));
  const comVolta = volta !== "/" ? `&volta=${encodeURIComponent(volta)}` : "";

  if (recentes.length >= MAXIMO) redirect(`/entrar?erro=bloqueado${comVolta}`);

  if (!conferirSenha((formData.get("senha") ?? "").toString())) {
    tentativas.set(ip, [...recentes, agora]);
    // Atraso fixo: atrapalha quem tenta adivinhar a senha.
    await new Promise((r) => setTimeout(r, 800));
    redirect(`/entrar?erro=senha${comVolta}`);
  }

  tentativas.delete(ip);
  const sessao = novaSessao();
  if (!sessao) redirect("/entrar");
  (await cookies()).set(COOKIE_SESSAO, sessao.valor, {
    httpOnly: true,
    sameSite: "lax",
    secure: h.get("x-forwarded-proto") === "https" || !!h.get("cf-ray"),
    path: "/",
    expires: sessao.expira,
  });
  redirect(volta);
}

export async function sair() {
  (await cookies()).delete(COOKIE_SESSAO);
  redirect("/entrar");
}

export async function salvarSenhaDeAcesso(formData: FormData) {
  const atual = (formData.get("senhaAtual") ?? "").toString();
  const nova = (formData.get("novaSenha") ?? "").toString();
  const confirmacao = (formData.get("confirmacao") ?? "").toString();

  let erro: string | null = null;
  if (lerAcesso() && !conferirSenha(atual)) erro = "atual";
  else if (nova.length < 10) erro = "curta";
  else if (nova !== confirmacao) erro = "diferentes";

  if (erro) redirect(`/configuracoes?acesso=${erro}#acesso`);
  definirSenha(nova);
  revalidatePath("/configuracoes");
  redirect("/configuracoes?acesso=salva#acesso");
}

export async function desconectarTodosOsAparelhos() {
  desconectarTodos();
  redirect("/configuracoes?acesso=desconectados#acesso");
}

export async function desligarAcessoDeFora(formData: FormData) {
  if (!conferirSenha((formData.get("senhaAtual") ?? "").toString())) redirect("/configuracoes?acesso=atual#acesso");
  removerSenha();
  redirect("/configuracoes?acesso=desligado#acesso");
}
