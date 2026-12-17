"use client";

import { useState } from "react";
import type { ConfiguracaoNotificacao } from "@/app/generated/prisma/client";
import { classeInput, classeLabel, classeBotaoPrimario } from "@/lib/estilos";

export function NotificacaoConfigForm({
  configuracao,
  action,
}: {
  configuracao: ConfiguracaoNotificacao | null;
  action: (formData: FormData) => void;
}) {
  const [provedor, setProvedor] = useState<string>(configuracao?.provedor ?? "");

  return (
    <form action={action} className="max-w-xl space-y-4">
      <div>
        <label className={classeLabel} htmlFor="numeroWhatsapp">
          Número de WhatsApp de destino
        </label>
        <input
          id="numeroWhatsapp"
          name="numeroWhatsapp"
          defaultValue={configuracao?.numeroWhatsapp ?? ""}
          placeholder="5591999999999 (código do país + DDD, só números)"
          className={classeInput}
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className={classeLabel} htmlFor="antecedenciaPadraoDias">
            Antecedência padrão (dias)
          </label>
          <input
            id="antecedenciaPadraoDias"
            name="antecedenciaPadraoDias"
            type="number"
            min={0}
            required
            defaultValue={configuracao?.antecedenciaPadraoDias ?? 3}
            className={classeInput}
          />
          <p className="mt-1 text-xs text-texto-secundario">
            Usada em prazos que não sobrescrevem a antecedência individualmente.
          </p>
        </div>
        <div>
          <label className={classeLabel} htmlFor="horarioDisparo">
            Horário de disparo da rotina diária
          </label>
          <input
            id="horarioDisparo"
            name="horarioDisparo"
            type="time"
            required
            defaultValue={configuracao?.horarioDisparo ?? "08:00"}
            className={classeInput}
          />
          <p className="mt-1 text-xs text-texto-secundario">
            Horário local deste computador. Nesse horário também sai o resumo da agenda do dia (reuniões, diligências e audiências).
          </p>
        </div>
      </div>

      <div>
        <label className={classeLabel} htmlFor="provedor">
          Provedor de WhatsApp
        </label>
        <select
          id="provedor"
          name="provedor"
          required
          value={provedor}
          onChange={(e) => setProvedor(e.target.value)}
          className={classeInput}
        >
          <option value="" disabled>
            Selecione o provedor
          </option>
          <option value="EVOLUTION_API">Evolution API (self-hosted, QR code)</option>
          <option value="Z_API">Z-API (serviço pago)</option>
        </select>
      </div>

      {provedor === "EVOLUTION_API" && (
        <div>
          <label className={classeLabel} htmlFor="urlBaseApi">
            URL do servidor Evolution API
          </label>
          <input
            id="urlBaseApi"
            name="urlBaseApi"
            defaultValue={configuracao?.urlBaseApi ?? ""}
            placeholder="https://minha-evolution.exemplo.com"
            className={classeInput}
          />
        </div>
      )}

      <div>
        <label className={classeLabel} htmlFor="instanciaId">
          {provedor === "Z_API" ? "ID da instância (Z-API)" : "Nome da instância (Evolution API)"}
        </label>
        <input
          id="instanciaId"
          name="instanciaId"
          defaultValue={configuracao?.instanciaId ?? ""}
          className={classeInput}
        />
      </div>

      <div>
        <label className={classeLabel} htmlFor="credencialApi">
          {provedor === "Z_API" ? "Token da instância (Z-API)" : "apikey (Evolution API)"}
        </label>
        <input
          id="credencialApi"
          name="credencialApi"
          type="password"
          defaultValue={configuracao?.credencialApi ?? ""}
          className={classeInput}
        />
      </div>

      {provedor === "Z_API" && (
        <div>
          <label className={classeLabel} htmlFor="clientTokenApi">
            Token de Segurança da conta (Client-Token)
          </label>
          <input
            id="clientTokenApi"
            name="clientTokenApi"
            type="password"
            defaultValue={configuracao?.clientTokenApi ?? ""}
            className={classeInput}
          />
          <p className="mt-1 text-xs text-texto-secundario">
            No painel da Z-API, em Segurança. Obrigatório se o token de segurança
            estiver ativado na sua conta; caso contrário, deixe em branco.
          </p>
        </div>
      )}

      <fieldset className="space-y-3 rounded-2xl border border-borda-suave bg-superficie p-4">
        <legend className="px-1 text-sm font-semibold">Lembretes aos clientes</legend>
        <label className="flex items-start gap-2.5 text-sm">
          <input
            type="checkbox"
            name="lembretesClienteAtivos"
            defaultChecked={configuracao?.lembretesClienteAtivos ?? false}
            className="mt-0.5 h-4 w-4 accent-[var(--color-accent)]"
          />
          <span>
            <span className="font-medium">Enviar lembretes de audiência e reunião aos clientes</span>
            <span className="block text-xs text-texto-secundario">
              Só para os clientes marcados com &quot;autorizou receber lembretes&quot; no cadastro, sempre entre 8h e 20h,
              uma vez por compromisso (se for remarcado, sai um lembrete novo). Usa este mesmo WhatsApp.
            </span>
          </span>
        </label>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={classeLabel} htmlFor="horasAntesAudiencia">
              Audiência: avisar com (horas)
            </label>
            <input
              id="horasAntesAudiencia"
              name="horasAntesAudiencia"
              type="number"
              min={2}
              max={168}
              defaultValue={configuracao?.horasAntesAudiencia ?? 48}
              className={classeInput}
            />
          </div>
          <div>
            <label className={classeLabel} htmlFor="horasAntesReuniao">
              Reunião: avisar com (horas)
            </label>
            <input
              id="horasAntesReuniao"
              name="horasAntesReuniao"
              type="number"
              min={2}
              max={168}
              defaultValue={configuracao?.horasAntesReuniao ?? 24}
              className={classeInput}
            />
          </div>
        </div>
        <details className="text-xs text-texto-secundario">
          <summary className="cursor-pointer">Ver exemplo de mensagem</summary>
          <p className="mt-2 whitespace-pre-line rounded-lg bg-fundo p-3">
            {`Olá, Maria!

Aqui é do escritório do Dr. Igor Pastana Mota. Lembrete: sua audiência no processo 0801234-56.2026.8.14.0301 é amanhã (18/12), às 09:00.

Será por videoconferência. Link: https://…

Chegue (ou entre na sala virtual) com 15 minutos de antecedência e leve documento com foto. Qualquer dúvida, responda esta mensagem.`}
          </p>
        </details>
      </fieldset>

      <button type="submit" className={classeBotaoPrimario}>
        Salvar configurações
      </button>
    </form>
  );
}
