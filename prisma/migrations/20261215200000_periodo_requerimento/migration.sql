-- Período (competências) de cada requerimento administrativo.
ALTER TABLE "ProcessoAdministrativo" ADD COLUMN "competenciaInicio" TEXT;
ALTER TABLE "ProcessoAdministrativo" ADD COLUMN "competenciaFim" TEXT;
