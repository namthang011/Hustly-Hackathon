import { loadEnvConfig } from "@next/env";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { connectDb } from "../../src/server/db/client";
loadEnvConfig(process.cwd());
async function main() {
  const { db, sql } = connectDb();
  try {
    await migrate(db, { migrationsFolder: "drizzle" });
    console.log("Migrations applied");
  } finally {
    await sql.end();
  }
}
main().catch(() => {
  console.error("Migration failed; kiểm tra DATABASE_URL và DB log.");
  process.exitCode = 1;
});
