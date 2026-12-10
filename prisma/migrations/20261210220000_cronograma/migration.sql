-- CreateTable
CREATE TABLE "EtapaCronograma" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "processoId" TEXT NOT NULL,
    "ordem" INTEGER NOT NULL,
    "nome" TEXT NOT NULL,
    "duracaoDias" INTEGER NOT NULL,
    "paralela" BOOLEAN NOT NULL DEFAULT false,
    "previstaFixada" DATETIME,
    "dataRealizada" DATETIME,
    "dataPrometida" DATETIME,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EtapaCronograma_processoId_fkey" FOREIGN KEY ("processoId") REFERENCES "Processo" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "EtapaCronograma_processoId_ordem_idx" ON "EtapaCronograma"("processoId", "ordem");

