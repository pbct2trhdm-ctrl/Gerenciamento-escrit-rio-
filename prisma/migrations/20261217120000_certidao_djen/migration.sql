-- Certidão oficial do DJEN para cada publicação
ALTER TABLE "Publicacao" ADD COLUMN "hashDjen" TEXT;
ALTER TABLE "Publicacao" ADD COLUMN "certidaoCaminho" TEXT;
ALTER TABLE "Publicacao" ADD COLUMN "certidaoBaixadaEm" DATETIME;
