-- AlterTable
ALTER TABLE "Andamento" ADD COLUMN "chaveExterna" TEXT;
ALTER TABLE "Andamento" ADD COLUMN "origem" TEXT;

-- AlterTable
ALTER TABLE "Processo" ADD COLUMN "datajudConsultadoEm" DATETIME;
ALTER TABLE "Processo" ADD COLUMN "datajudErro" TEXT;
ALTER TABLE "Processo" ADD COLUMN "datajudUltimoMovimento" DATETIME;

-- CreateTable
CREATE TABLE "ConfiguracaoDatajud" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "chave" TEXT,
    "ultimaExecucao" DATETIME,
    "ultimoErro" TEXT,
    "atualizadoEm" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "Andamento_chaveExterna_key" ON "Andamento"("chaveExterna");

