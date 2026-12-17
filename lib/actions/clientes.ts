"use server";

import { prisma } from "@/lib/prisma";
import { tentarGarantirPasta } from "@/lib/pastas";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { documentoValido, mascaraCpfCnpj, type TipoPessoa } from "@/lib/documento";

/** CPF/CNPJ formatado quando válido; inválido fica como digitado (o formulário já avisa). */
function documentoDe(valor: FormDataEntryValue | null, tipo: TipoPessoa): string | null {
  const texto = (valor ?? "").toString().trim();
  if (!texto) return null;
  return documentoValido(texto, tipo) ? mascaraCpfCnpj(texto, tipo) : texto;
}

function textoOuNull(valor: FormDataEntryValue | null): string | null {
  const texto = (valor ?? "").toString().trim();
  return texto === "" ? null : texto;
}

export async function criarCliente(formData: FormData) {
  const nome = (formData.get("nome") ?? "").toString().trim();
  const tipo = formData.get("tipo") === "PJ" ? "PJ" : "PF";

  if (!nome) {
    throw new Error("Nome é obrigatório");
  }

  const cliente = await prisma.cliente.create({
    data: {
      nome,
      tipo,
      cpfCnpj: documentoDe(formData.get("cpfCnpj"), tipo),
      telefone: textoOuNull(formData.get("telefone")),
      email: textoOuNull(formData.get("email")),
      observacoes: textoOuNull(formData.get("observacoes")),
      ...(formData.get("lembretesWhatsapp") === "on" ? { lembretesWhatsapp: true, lembretesAutorizadosEm: new Date() } : {}),
    },
  });

  await tentarGarantirPasta({ tipo: "cliente", id: cliente.id });
  revalidatePath("/clientes");
  redirect(`/clientes/${cliente.id}`);
}

export async function atualizarCliente(id: string, formData: FormData) {
  const nome = (formData.get("nome") ?? "").toString().trim();
  const tipo = formData.get("tipo") === "PJ" ? "PJ" : "PF";

  if (!nome) {
    throw new Error("Nome é obrigatório");
  }

  const autorizou = formData.get("lembretesWhatsapp") === "on";
  const anterior = await prisma.cliente.findUnique({ where: { id }, select: { lembretesWhatsapp: true } });

  await prisma.cliente.update({
    where: { id },
    data: {
      lembretesWhatsapp: autorizou,
      // Data da autorização: registrada quando passa de "não" para "sim" (prova do consentimento).
      ...(autorizou && !anterior?.lembretesWhatsapp ? { lembretesAutorizadosEm: new Date() } : {}),
      ...(!autorizou ? { lembretesAutorizadosEm: null } : {}),
      nome,
      tipo,
      cpfCnpj: documentoDe(formData.get("cpfCnpj"), tipo),
      telefone: textoOuNull(formData.get("telefone")),
      email: textoOuNull(formData.get("email")),
      observacoes: textoOuNull(formData.get("observacoes")),
    },
  });

  // Nome alterado: renomeia a pasta (as dos processos vão junto).
  await tentarGarantirPasta({ tipo: "cliente", id });
  revalidatePath("/clientes");
  revalidatePath(`/clientes/${id}`);
  redirect(`/clientes/${id}`);
}

export async function excluirCliente(id: string) {
  // Processos compartilhados em que este cliente é o principal não somem com
  // ele: o próximo cliente do processo passa a ser o principal.
  const compartilhados = await prisma.processo.findMany({
    where: { clienteId: id, outrosClientes: { some: {} } },
    select: { id: true, outrosClientes: { orderBy: { criadoEm: "asc" }, take: 1, select: { clienteId: true } } },
  });
  for (const processo of compartilhados) {
    const novoPrincipal = processo.outrosClientes[0].clienteId;
    await prisma.$transaction([
      prisma.processoCliente.delete({ where: { processoId_clienteId: { processoId: processo.id, clienteId: novoPrincipal } } }),
      prisma.processo.update({ where: { id: processo.id }, data: { clienteId: novoPrincipal } }),
    ]);
  }
  await prisma.cliente.delete({ where: { id } });
  revalidatePath("/clientes");
  redirect("/clientes");
}
