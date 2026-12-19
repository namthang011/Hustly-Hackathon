import { randomUUID } from "node:crypto";
import { desc, sql } from "drizzle-orm";
import type { Actor } from "../../domain/authority";
import { ruleImportSchema, intervalsOverlap } from "../../domain/rules";
import { getDb } from "../db/client";
import { ruleClauses } from "../db/schema";
import { HttpError } from "../http/http";
export function requireRuleOperator(actor: Actor) {
  if (actor.role !== "OPERATOR") throw new HttpError(403, "Chỉ Operator được quản lý thể lệ.");
}
export async function listRules(actor: Actor) {
  requireRuleOperator(actor);
  return getDb().select().from(ruleClauses).orderBy(desc(ruleClauses.effectiveFrom), ruleClauses.code);
}
export async function importRules(actor: Actor, raw: unknown) {
  requireRuleOperator(actor);
  const input = ruleImportSchema.parse(raw);
  const interval = { effectiveFrom: new Date(input.effectiveFrom), effectiveTo: input.effectiveTo ? new Date(input.effectiveTo) : null };
  return getDb().transaction(async tx => {
    // Serialize imports, including concurrent requests for the same code/version.
    await tx.execute(sql`select pg_advisory_xact_lock(734102811)`);
    const existing = await tx.select().from(ruleClauses);
    for (const clause of input.clauses) {
      const sameCode = existing.filter(row => row.code.toUpperCase() === clause.code.toUpperCase());
      if (sameCode.some(row => row.version === input.version))
        throw new HttpError(409, `Mã ${clause.code} phiên bản ${input.version} đã tồn tại. Không ghi đè điều khoản cũ.`);
      if (sameCode.some(row => intervalsOverlap(row, interval)))
        throw new HttpError(409, `Mã ${clause.code} có thời gian hiệu lực trùng bản đã lưu. Dùng mã khác hoặc khoảng hiệu lực không trùng.`);
    }
    const rows = await tx.insert(ruleClauses).values(input.clauses.map(clause => ({
      id: randomUUID(), code: clause.code.toUpperCase(), text: clause.text, version: input.version, ...interval,
    }))).returning({ id: ruleClauses.id, code: ruleClauses.code });
    return { count: rows.length, clauses: rows };
  });
}
