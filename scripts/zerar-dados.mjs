// Apaga todo o CONTEÚDO do sistema e mantém as configurações.
// Chamado por scripts/zerar.sh, depois do backup e da confirmação.
//
// Apaga: clientes, processos (judiciais e administrativos), prazos,
// andamentos, recursos, publicações, agenda, cronogramas, atualizações ao
// cliente, financeiro (honorários, parcelas, sucumbência, alvarás, despesas,
// obrigações, retiradas), histórico de avisos e os anexos internos
// (storage/anexos).
// Mantém: WhatsApp/notificações, DJEN, pasta do OneDrive, DataJud e feriados
// locais. Nada nas pastas do OneDrive é tocado.
import { createRequire } from "node:module";
import { existsSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const Database = createRequire(path.join(raiz, "package.json"))("better-sqlite3");

const MANTER = new Set([
  "ConfiguracaoNotificacao",
  "ConfiguracaoPublicacoes",
  "ConfiguracaoPastas",
  "ConfiguracaoDatajud",
  "FeriadoLocal",
  "_prisma_migrations",
  "sqlite_sequence",
]);

const db = new Database(path.join(raiz, "dev.db"));
const tabelas = db
  .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
  .all()
  .map((t) => t.name)
  .filter((nome) => !MANTER.has(nome));

db.pragma("foreign_keys = OFF");
const apagar = db.transaction(() => {
  for (const tabela of tabelas) {
    const { changes } = db.prepare(`DELETE FROM "${tabela}"`).run();
    if (changes) console.log(`  • ${tabela}: ${changes} registro(s) apagado(s)`);
  }
  // Marcas de "já enviado hoje" que apontavam para o conteúdo antigo
  // (só se a tabela/coluna existir — o banco pode estar numa versão anterior).
  const existe = (tabela, coluna) =>
    db.prepare(`SELECT 1 FROM pragma_table_info(?) WHERE name = ?`).get(tabela, coluna) !== undefined;
  if (existe("ConfiguracaoNotificacao", "agendaEnviadaEm")) {
    db.prepare(`UPDATE "ConfiguracaoNotificacao" SET agendaEnviadaEm = NULL`).run();
  }
  if (existe("ConfiguracaoDatajud", "ultimaExecucao")) {
    db.prepare(`UPDATE "ConfiguracaoDatajud" SET ultimaExecucao = NULL, ultimoErro = NULL`).run();
  }
});
apagar();
db.pragma("foreign_keys = ON");
db.exec("VACUUM");
db.close();

const anexos = path.join(raiz, "storage", "anexos");
if (existsSync(anexos)) {
  const arquivos = readdirSync(anexos);
  for (const nome of arquivos) rmSync(path.join(anexos, nome), { recursive: true, force: true });
  console.log(`  • anexos internos: ${arquivos.length} arquivo(s) apagado(s)`);
}
const certidoes = path.join(raiz, "storage", "certidoes");
if (existsSync(certidoes)) {
  const arquivos = readdirSync(certidoes);
  for (const nome of arquivos) rmSync(path.join(certidoes, nome), { recursive: true, force: true });
  console.log(`  • certidões do DJEN: ${arquivos.length} arquivo(s) apagado(s)`);
}
console.log("Conteúdo apagado. Configurações mantidas.");
