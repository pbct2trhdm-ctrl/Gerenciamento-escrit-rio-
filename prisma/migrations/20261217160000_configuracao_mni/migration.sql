-- Consulta ao PJe pelo MNI
CREATE TABLE "ConfiguracaoMni" (
    "id" INTEGER NOT NULL PRIMARY KEY DEFAULT 1,
    "cpf" TEXT,
    "senhaCifrada" TEXT,
    "certificadoNome" TEXT,
    "certificadoSenhaCifrada" TEXT,
    "certificadoValidoAte" DATETIME,
    "enderecos" TEXT NOT NULL DEFAULT '{}',
    "atualizadoEm" DATETIME NOT NULL
);
