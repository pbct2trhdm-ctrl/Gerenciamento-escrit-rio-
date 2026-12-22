-- Conector MCP para assistentes de IA (Claude Duet, MUSE)
CREATE TABLE "ChaveAssistente" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "chaveHash" TEXT NOT NULL,
    "final" TEXT NOT NULL,
    "podeAgir" BOOLEAN NOT NULL DEFAULT false,
    "criadaEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ultimoUsoEm" DATETIME,
    "revogadaEm" DATETIME
);
CREATE UNIQUE INDEX "ChaveAssistente_chaveHash_key" ON "ChaveAssistente"("chaveHash");

CREATE TABLE "RegistroAssistente" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "chaveId" TEXT NOT NULL,
    "ferramenta" TEXT NOT NULL,
    "acao" BOOLEAN NOT NULL DEFAULT false,
    "detalhe" TEXT NOT NULL,
    "erro" TEXT,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RegistroAssistente_chaveId_fkey" FOREIGN KEY ("chaveId") REFERENCES "ChaveAssistente" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "RegistroAssistente_criadoEm_idx" ON "RegistroAssistente"("criadoEm");

CREATE TABLE "ConfiguracaoAssistentes" (
    "id" INTEGER NOT NULL PRIMARY KEY DEFAULT 1,
    "enderecoPublico" TEXT,
    "atualizadoEm" DATETIME NOT NULL
);
