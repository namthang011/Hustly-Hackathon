import { loadEnvConfig } from "@next/env";
import { connectDb } from "../../src/server/db/client";
import { users, ruleClauses } from "../../src/server/db/schema";
import data from "../../data/rules.sample.json";
loadEnvConfig(process.cwd());
async function main() {
  const { db, sql } = connectDb();
  try {
    await db.transaction(async (tx) => {
      await tx
        .insert(users)
        .values([
          {
            id: "10000000-0000-4000-8000-000000000001",
            name: "Thí sinh giả lập",
            role: "PARTICIPANT",
          },
          {
            id: "10000000-0000-4000-8000-000000000002",
            name: "Operator giả lập",
            role: "OPERATOR",
          },
          {
            id: "10000000-0000-4000-8000-000000000003",
            name: "Approver giả lập",
            role: "APPROVER",
          },
        ])
        .onConflictDoNothing();
      await tx
        .insert(ruleClauses)
        .values(
          data.clauses.map((c) => ({
            ...c,
            effectiveFrom: new Date(c.effectiveFrom),
            effectiveTo: c.effectiveTo ? new Date(c.effectiveTo) : null,
          })),
        )
        .onConflictDoNothing();
    });
    console.log("Seed dữ liệu giả lập hoàn tất");
  } finally {
    await sql.end();
  }
}
main().catch(() => {
  console.error("Seed failed; kiểm tra DB và chạy migrate trước.");
  process.exitCode = 1;
});
