-- AlterTable
ALTER TABLE "Cliente" ADD COLUMN "pasta" TEXT;

-- AlterTable
ALTER TABLE "Processo" ADD COLUMN "pasta" TEXT;

-- AlterTable
ALTER TABLE "ProcessoAdministrativo" ADD COLUMN "pasta" TEXT;

-- CreateTable
CREATE TABLE "ConfiguracaoPastas" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "caminho" TEXT,
    "atualizadoEm" DATETIME NOT NULL
);
