import type { Cliente } from "@/app/generated/prisma/client";
import { classeInput, classeLabel, classeBotaoPrimario } from "@/lib/estilos";
import { CamposDocumento } from "@/components/campos-documento";

export function ClienteForm({
  cliente,
  action,
}: {
  cliente?: Cliente;
  action: (formData: FormData) => void;
}) {
  return (
    <form action={action} className="max-w-xl space-y-4">
      <div>
        <label className={classeLabel} htmlFor="nome">
          Nome / Razão social
        </label>
        <input
          id="nome"
          name="nome"
          defaultValue={cliente?.nome}
          required
          className={classeInput}
        />
      </div>

      <CamposDocumento
        tipoInicial={cliente?.tipo === "PJ" ? "PJ" : "PF"}
        documentoInicial={cliente?.cpfCnpj ?? ""}
      />

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className={classeLabel} htmlFor="telefone">
            Telefone
          </label>
          <input
            id="telefone"
            name="telefone"
            defaultValue={cliente?.telefone ?? ""}
            className={classeInput}
          />
        </div>
        <div>
          <label className={classeLabel} htmlFor="email">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            defaultValue={cliente?.email ?? ""}
            className={classeInput}
          />
        </div>
      </div>

      <label className="flex items-start gap-2.5 rounded-xl border border-borda-suave bg-superficie px-3 py-2.5 text-sm">
        <input
          type="checkbox"
          name="lembretesWhatsapp"
          defaultChecked={cliente?.lembretesWhatsapp ?? false}
          className="mt-0.5 h-4 w-4 accent-[var(--color-accent)]"
        />
        <span>
          <span className="font-medium">O cliente autorizou receber lembretes por WhatsApp</span>
          <span className="block text-xs text-texto-secundario">
            Lembrete automático de audiência e de reunião no telefone acima (LGPD: marque só com a autorização do cliente;
            desmarque se ele pedir para parar). Os envios precisam estar ligados em Configurações.
          </span>
        </span>
      </label>

      <div>
        <label className={classeLabel} htmlFor="observacoes">
          Observações
        </label>
        <textarea
          id="observacoes"
          name="observacoes"
          defaultValue={cliente?.observacoes ?? ""}
          rows={4}
          className={classeInput}
        />
      </div>

      <button
        type="submit"
        className={classeBotaoPrimario}
      >
        Salvar
      </button>
    </form>
  );
}
