-- Valor pedido e valor reconhecido nos processos administrativos.
ALTER TABLE "ProcessoAdministrativo" ADD COLUMN "valorPedido" REAL;
ALTER TABLE "ProcessoAdministrativo" ADD COLUMN "valorReconhecido" REAL;
