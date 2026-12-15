-- Demonstrativo por competência dos pedidos administrativos.
CREATE TABLE "CompetenciaPedido" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "processoAdministrativoId" TEXT NOT NULL,
    "ordem" INTEGER NOT NULL,
    "competencia" TEXT NOT NULL,
    "valorPedido" REAL,
    "riscoPrescricao" BOOLEAN NOT NULL DEFAULT false,
    "colunas" TEXT NOT NULL,
    CONSTRAINT "CompetenciaPedido_processoAdministrativoId_fkey" FOREIGN KEY ("processoAdministrativoId") REFERENCES "ProcessoAdministrativo" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "CompetenciaPedido_processoAdministrativoId_idx" ON "CompetenciaPedido"("processoAdministrativoId");
