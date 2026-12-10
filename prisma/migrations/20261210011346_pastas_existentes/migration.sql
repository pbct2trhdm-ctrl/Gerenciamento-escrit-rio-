-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Cliente" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "cpfCnpj" TEXT,
    "telefone" TEXT,
    "email" TEXT,
    "observacoes" TEXT,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "pasta" TEXT,
    "pastaManual" BOOLEAN NOT NULL DEFAULT false
);
INSERT INTO "new_Cliente" ("cpfCnpj", "criadoEm", "email", "id", "nome", "observacoes", "pasta", "telefone", "tipo") SELECT "cpfCnpj", "criadoEm", "email", "id", "nome", "observacoes", "pasta", "telefone", "tipo" FROM "Cliente";
DROP TABLE "Cliente";
ALTER TABLE "new_Cliente" RENAME TO "Cliente";
CREATE TABLE "new_Processo" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clienteId" TEXT NOT NULL,
    "numeroProcesso" TEXT,
    "area" TEXT NOT NULL,
    "areaOutraDescricao" TEXT,
    "jurisdicao" TEXT,
    "rito" TEXT,
    "tribunal" TEXT,
    "vara" TEXT,
    "comarca" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ATIVO',
    "grau" TEXT NOT NULL DEFAULT 'PRIMEIRO_GRAU',
    "poloCliente" TEXT,
    "resumo" TEXT,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "pasta" TEXT,
    "pastaManual" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "Processo_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Processo" ("area", "areaOutraDescricao", "clienteId", "comarca", "criadoEm", "grau", "id", "jurisdicao", "numeroProcesso", "pasta", "poloCliente", "resumo", "rito", "status", "tribunal", "vara") SELECT "area", "areaOutraDescricao", "clienteId", "comarca", "criadoEm", "grau", "id", "jurisdicao", "numeroProcesso", "pasta", "poloCliente", "resumo", "rito", "status", "tribunal", "vara" FROM "Processo";
DROP TABLE "Processo";
ALTER TABLE "new_Processo" RENAME TO "Processo";
CREATE TABLE "new_ProcessoAdministrativo" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clienteId" TEXT NOT NULL,
    "processoJudicialId" TEXT,
    "orgao" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "numeroProtocolo" TEXT,
    "status" TEXT NOT NULL DEFAULT 'EM_ANALISE',
    "dataAbertura" DATETIME NOT NULL,
    "dataDecisao" DATETIME,
    "resumo" TEXT,
    "observacoes" TEXT,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "pasta" TEXT,
    "pastaManual" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "ProcessoAdministrativo_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ProcessoAdministrativo_processoJudicialId_fkey" FOREIGN KEY ("processoJudicialId") REFERENCES "Processo" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_ProcessoAdministrativo" ("clienteId", "criadoEm", "dataAbertura", "dataDecisao", "id", "numeroProtocolo", "observacoes", "orgao", "pasta", "processoJudicialId", "resumo", "status", "tipo") SELECT "clienteId", "criadoEm", "dataAbertura", "dataDecisao", "id", "numeroProtocolo", "observacoes", "orgao", "pasta", "processoJudicialId", "resumo", "status", "tipo" FROM "ProcessoAdministrativo";
DROP TABLE "ProcessoAdministrativo";
ALTER TABLE "new_ProcessoAdministrativo" RENAME TO "ProcessoAdministrativo";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
