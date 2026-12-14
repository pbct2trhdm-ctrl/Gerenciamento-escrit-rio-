-- Valor da causa e justiça gratuita (cliente / parte contrária) no processo.
ALTER TABLE "Processo" ADD COLUMN "valorCausa" REAL;
ALTER TABLE "Processo" ADD COLUMN "gratuidadeCliente" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Processo" ADD COLUMN "gratuidadeParteContraria" BOOLEAN NOT NULL DEFAULT false;
