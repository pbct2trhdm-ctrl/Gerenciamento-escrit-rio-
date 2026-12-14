-- CreateTable
CREATE TABLE "ProcessoCliente" (
    "processoId" TEXT NOT NULL,
    "clienteId" TEXT NOT NULL,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("processoId", "clienteId"),
    CONSTRAINT "ProcessoCliente_processoId_fkey" FOREIGN KEY ("processoId") REFERENCES "Processo" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ProcessoCliente_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "ProcessoCliente_clienteId_idx" ON "ProcessoCliente"("clienteId");

