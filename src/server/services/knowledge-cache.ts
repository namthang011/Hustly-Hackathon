import { desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client";
import {
  aiDrafts,
  aiKnowledgeCache,
  cases,
  claims,
  users,
  verifications,
} from "../db/schema";
import type { Actor } from "../../domain/authority";
import {
  extractKeywords,
  matchKnowledgeCache,
  normalizeVietnameseText,
} from "../../domain/knowledge-cache";
import { HttpError } from "../http/http";

export const quickReplyInputSchema = z.object({
  answer: z.string().trim().min(5, "Câu trả lời cần ít nhất 5 ký tự.").max(4000),
  saveToCache: z.boolean().default(true),
  questionPattern: z.string().trim().min(5).max(500).optional(),
  keywords: z.array(z.string().trim().min(2).max(40)).max(20).optional(),
  contestSlug: z.string().trim().max(80).nullable().optional(),
});

export const cacheEntryInputSchema = z.object({
  questionPattern: z.string().trim().min(5, "Mẫu câu hỏi cần ít nhất 5 ký tự.").max(500),
  answer: z.string().trim().min(5, "Câu trả lời cần ít nhất 5 ký tự.").max(4000),
  keywords: z.array(z.string().trim().min(2).max(40)).max(20).optional(),
  contestSlug: z.string().trim().max(80).nullable().optional(),
  active: z.boolean().optional(),
});

function assertBtcRole(actor: Actor) {
  if (actor.role !== "OPERATOR" && actor.role !== "APPROVER") {
    throw new HttpError(403, "Chỉ BTC mới có quyền phản hồi và quản lý AI Cache.");
  }
}

export async function findMatchingCacheEntry(
  question: string,
  contestSlug?: string | null,
) {
  try {
    const db = getDb();
    const query = db.select().from(aiKnowledgeCache);
    // In unit tests with minimal mocked DBs, `.where` may not exist on `from()`.
    if (!query || typeof (query as { where?: unknown }).where !== "function") {
      return null;
    }
    const rows = await query
      .where(eq(aiKnowledgeCache.active, true))
      .orderBy(desc(aiKnowledgeCache.updatedAt))
      .limit(100);
    if (!Array.isArray(rows) || rows.length === 0) return null;

    const matched = matchKnowledgeCache(question, rows, contestSlug);
    if (!matched) return null;

    await db
      .update(aiKnowledgeCache)
      .set({
        hitCount: sql`${aiKnowledgeCache.hitCount} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(aiKnowledgeCache.id, matched.entry.id));

    return matched;
  } catch {
    return null;
  }
}

export async function listKnowledgeCache() {
  const db = getDb();
  const entries = await db
    .select()
    .from(aiKnowledgeCache)
    .orderBy(desc(aiKnowledgeCache.hitCount), desc(aiKnowledgeCache.updatedAt))
    .limit(100);
  const totalHits = entries.reduce((sum, item) => sum + item.hitCount, 0);
  const activeEntries = entries.filter((item) => item.active).length;
  return {
    entries,
    summary: {
      totalEntries: entries.length,
      activeEntries,
      totalHits,
    },
  };
}

export async function createKnowledgeCacheEntry(
  actor: Actor & { name?: string },
  rawInput: unknown,
) {
  assertBtcRole(actor);
  const input = cacheEntryInputSchema.parse(rawInput);
  const db = getDb();
  const actorName = actor.name ?? (actor.role === "APPROVER" ? "BTC Approver" : "BTC Operator");
  const normalizedQuestion = normalizeVietnameseText(input.questionPattern);
  const keywords = input.keywords?.length
    ? [...new Set(input.keywords.map(normalizeVietnameseText).filter((k) => k.length >= 2))]
    : extractKeywords(input.questionPattern);

  const [entry] = await db.transaction(async (tx) => {
    await tx
      .insert(users)
      .values({ id: actor.id, name: actorName, role: actor.role })
      .onConflictDoNothing();
    return tx
      .insert(aiKnowledgeCache)
      .values({
        contestSlug: input.contestSlug ?? null,
        questionPattern: input.questionPattern,
        normalizedQuestion,
        keywords,
        answer: input.answer,
        sourceCaseId: null,
        approvedById: actor.id,
        approvedByName: actorName,
        active: input.active ?? true,
      })
      .returning();
  });

  return entry;
}

export async function updateKnowledgeCacheEntry(
  actor: Actor,
  id: string,
  rawInput: { active?: boolean; answer?: string; questionPattern?: string },
) {
  assertBtcRole(actor);
  const db = getDb();
  const patch: Partial<typeof aiKnowledgeCache.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (typeof rawInput.active === "boolean") patch.active = rawInput.active;
  if (typeof rawInput.answer === "string" && rawInput.answer.trim().length >= 5) {
    patch.answer = rawInput.answer.trim();
  }
  if (
    typeof rawInput.questionPattern === "string" &&
    rawInput.questionPattern.trim().length >= 5
  ) {
    patch.questionPattern = rawInput.questionPattern.trim();
    patch.normalizedQuestion = normalizeVietnameseText(patch.questionPattern);
    patch.keywords = extractKeywords(patch.questionPattern);
  }
  const [updated] = await db
    .update(aiKnowledgeCache)
    .set(patch)
    .where(eq(aiKnowledgeCache.id, id))
    .returning();
  if (!updated) throw new HttpError(404, "Không tìm thấy mục AI Cache.");
  return updated;
}

export async function deleteKnowledgeCacheEntry(actor: Actor, id: string) {
  assertBtcRole(actor);
  const db = getDb();
  const [deleted] = await db
    .delete(aiKnowledgeCache)
    .where(eq(aiKnowledgeCache.id, id))
    .returning();
  if (!deleted) throw new HttpError(404, "Không tìm thấy mục AI Cache.");
  return deleted;
}

export async function submitBtcQuickReply(
  actor: Actor & { name?: string },
  caseId: string,
  rawInput: unknown,
) {
  assertBtcRole(actor);
  const input = quickReplyInputSchema.parse(rawInput);
  const db = getDb();
  const actorName = actor.name ?? (actor.role === "APPROVER" ? "BTC Approver" : "BTC Operator");

  return db.transaction(async (tx) => {
    const [existingCase] = await tx
      .select()
      .from(cases)
      .where(eq(cases.id, caseId))
      .for("update");
    if (!existingCase) {
      throw new HttpError(404, "Không tìm thấy ca cần phản hồi.");
    }

    await tx
      .insert(users)
      .values({ id: actor.id, name: actorName, role: actor.role })
      .onConflictDoNothing();

    // Mark open claims as verified with an audit trail from BTC quick reply
    const openClaims = await tx
      .select()
      .from(claims)
      .where(eq(claims.caseId, caseId));
    for (const claim of openClaims) {
      if (claim.evidenceStatus !== "VERIFIED") {
        await tx
          .update(claims)
          .set({ evidenceStatus: "VERIFIED" })
          .where(eq(claims.id, claim.id));
        await tx.insert(verifications).values({
          caseId,
          claimId: claim.id,
          operatorId: actor.id,
          source: "BTC Quick Reply & AI Cache",
          finding: `BTC (${actorName}) đã xác nhận và cập nhật câu trả lời chính thức cho AI.`,
          conclusion: "VERIFIED",
        });
      }
    }

    await tx.insert(aiDrafts).values({
      caseId,
      content: input.answer,
      model: "btc-verified-reply",
      promptVersion: "btc-quick-reply-v1",
      error: null,
    });

    await tx
      .update(cases)
      .set({
        status: "ANSWERED",
        evidenceStatus: "VERIFIED",
      })
      .where(eq(cases.id, caseId));

    let cacheEntry = null;
    if (input.saveToCache) {
      const pattern = input.questionPattern ?? existingCase.question;
      const normalizedQuestion = normalizeVietnameseText(pattern);
      const keywords = input.keywords?.length
        ? [...new Set(input.keywords.map(normalizeVietnameseText).filter((k) => k.length >= 2))]
        : extractKeywords(pattern);

      const [saved] = await tx
        .insert(aiKnowledgeCache)
        .values({
          contestSlug: input.contestSlug ?? null,
          questionPattern: pattern,
          normalizedQuestion,
          keywords,
          answer: input.answer,
          sourceCaseId: caseId,
          approvedById: actor.id,
          approvedByName: actorName,
          hitCount: 0,
          active: true,
        })
        .returning();
      cacheEntry = saved;
    }

    return {
      caseId,
      status: "ANSWERED" as const,
      answer: input.answer,
      cacheEntry,
    };
  });
}
