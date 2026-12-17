-- Lembretes de audiência/reunião ao cliente pelo WhatsApp (com autorização)
ALTER TABLE "Cliente" ADD COLUMN "lembretesWhatsapp" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Cliente" ADD COLUMN "lembretesAutorizadosEm" DATETIME;

ALTER TABLE "ConfiguracaoNotificacao" ADD COLUMN "lembretesClienteAtivos" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ConfiguracaoNotificacao" ADD COLUMN "horasAntesAudiencia" INTEGER NOT NULL DEFAULT 48;
ALTER TABLE "ConfiguracaoNotificacao" ADD COLUMN "horasAntesReuniao" INTEGER NOT NULL DEFAULT 24;

CREATE TABLE "LembreteCliente" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clienteId" TEXT NOT NULL,
    "chave" TEXT NOT NULL,
    "enviadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL,
    "mensagem" TEXT NOT NULL,
    "erro" TEXT,
    CONSTRAINT "LembreteCliente_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "LembreteCliente_clienteId_chave_key" ON "LembreteCliente"("clienteId", "chave");
CREATE INDEX "LembreteCliente_enviadoEm_idx" ON "LembreteCliente"("enviadoEm");
