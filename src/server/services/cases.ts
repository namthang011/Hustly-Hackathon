import { and, desc, eq, ne } from "drizzle-orm";
import { getDb } from "../db/client";
import {
  cases,
  claims,
  citations,
  ruleClauses,
  aiDrafts,
  users,
  verifications,
  proposals,
  publishedRevisions,
} from "../db/schema";
import { analyze, PROMPT_VERSION } from "../ai/analyze";
import { canReadCase, type Actor } from "../../domain/authority";
import { HttpError } from "../http/http";
import { findMatchingCacheEntry } from "./knowledge-cache";
export async function listCases(actor: Actor, queue = false) {
  if (queue && actor.role === "PARTICIPANT")
    throw new HttpError(403, "Chỉ BTC được xem Decision Queue.");
  return getDb()
    .select()
    .from(cases)
    .where(
      queue
        ? and(ne(cases.status, "ANSWERED"), ne(cases.status, "PUBLISHED"))
        : actor.role === "PARTICIPANT"
          ? eq(cases.createdBy, actor.id)
          : undefined,
    )
    .orderBy(desc(cases.createdAt))
    .limit(100);
}
export async function caseDetail(actor: Actor, id: string) {
  const db = getDb();
  const [item] = await db.select().from(cases).where(eq(cases.id, id)).limit(1);
  if (!item || !canReadCase(actor, item.createdBy))
    throw new HttpError(404, "Không tìm thấy ca.");
  const [caseClaims, caseCitations, drafts, revisionRows] = await Promise.all([
    db.select().from(claims).where(eq(claims.caseId, id)).orderBy(claims.id),
    db
      .select({
        quote: citations.quote,
        code: ruleClauses.code,
        version: ruleClauses.version,
      })
      .from(citations)
      .innerJoin(ruleClauses, eq(citations.clauseId, ruleClauses.id))
      .where(eq(citations.caseId, id)),
    db
      .select()
      .from(aiDrafts)
      .where(eq(aiDrafts.caseId, id))
      .orderBy(desc(aiDrafts.createdAt))
      .limit(1),
    db
      .select({ id: publishedRevisions.id })
      .from(publishedRevisions)
      .where(eq(publishedRevisions.caseId, id))
      .limit(1),
  ]);
  return {
    item,
    hasPublishedDecision: revisionRows.length > 0,
    claims: caseClaims,
    citations: caseCitations,
    answer: item.status === "ANSWERED" ? drafts[0]?.content : null,
    draftContent: drafts[0]?.content ?? null,
    draftModel: drafts[0]?.model ?? null,
    fromCache: drafts[0]?.model === "btc-knowledge-cache",
    btcReplied: drafts[0]?.model === "btc-verified-reply",
    aiError: drafts[0]?.error ?? null,
  };
}
export async function createCase(actor: Actor, question: string) {
  if (actor.role !== "PARTICIPANT")
    throw new HttpError(403, "Chọn vai Thí sinh để gửi câu hỏi.");
  const db = getDb();
  // Persist before the external AI call: a crash still leaves a visible, unverified case.
  const [item] = await db.transaction(async (tx) => {
    await tx
      .insert(users)
      .values({ ...actor, name: "Thí sinh giả lập" })
      .onConflictDoNothing();
    const rows = await tx
      .insert(cases)
      .values({
        createdBy: actor.id,
        question,
        category: "EXCEPTION",
        status: "PENDING_VERIFICATION",
      })
      .returning();
    await tx.insert(claims).values({
      caseId: rows[0].id,
      text: question,
      evidenceStatus: "UNVERIFIED",
    });
    return rows;
  });
  try {
    // 1. Check BTC-approved AI Knowledge Cache first to avoid re-asking BTC
    const cached = await findMatchingCacheEntry(question);
    if (cached) {
      await db.transaction(async (tx) => {
        const [current] = await tx
          .select()
          .from(cases)
          .where(eq(cases.id, item.id))
          .for("update");
        if (!current || current.status !== "PENDING_VERIFICATION") return;
        await tx.delete(claims).where(eq(claims.caseId, item.id));
        await tx.insert(aiDrafts).values({
          caseId: item.id,
          content: cached.entry.answer,
          model: "btc-knowledge-cache",
          promptVersion: "cache-hit-v1",
          error: null,
        });
        await tx
          .update(cases)
          .set({
            category: "FAQ",
            status: "ANSWERED",
            evidenceStatus: "VERIFIED",
          })
          .where(eq(cases.id, item.id));
      });
      return { id: item.id };
    }

    const allRules = await db.select().from(ruleClauses);
    const now = new Date();
    const rules = allRules.filter(rule => rule.effectiveFrom <= now && (!rule.effectiveTo || now < rule.effectiveTo));
    const analysis = await analyze(
      question,
      rules.map((r) => ({
        ...r,
        effectiveFrom: r.effectiveFrom.toISOString(),
        effectiveTo: r.effectiveTo?.toISOString() ?? null,
      })),
    );
    await db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(cases)
        .where(eq(cases.id, item.id))
        .for("update");
      if (!current || current.status !== "PENDING_VERIFICATION") return;
      const reviewed = await tx
        .select()
        .from(verifications)
        .where(eq(verifications.caseId, item.id))
        .limit(1);
      const proposed = await tx
        .select()
        .from(proposals)
        .where(eq(proposals.caseId, item.id))
        .limit(1);
      // An Operator may have started work while the AI request was in flight.
      // Never replace claims that already have human review or a proposal.
      if (reviewed.length || proposed.length) return;
      await tx.delete(claims).where(eq(claims.caseId, item.id));
      const texts = analysis.claims.length
        ? analysis.claims
        : analysis.status === "ANSWERED"
          ? []
          : [question];
      if (texts.length)
        await tx.insert(claims).values(
          texts.map((text) => ({
            caseId: item.id,
            text,
            evidenceStatus: "UNVERIFIED" as const,
          })),
        );
      if (analysis.citations.length)
        await tx.insert(citations).values(
          analysis.citations.map((c) => ({
            caseId: item.id,
            clauseId: c.clauseId,
            quote: c.quote,
          })),
        );
      await tx.insert(aiDrafts).values({
        caseId: item.id,
        content: analysis.draft,
        model: process.env.GEMINI_MODEL ?? "not-configured",
        promptVersion: PROMPT_VERSION,
        error: analysis.error,
      });
      await tx
        .update(cases)
        .set({
          category: analysis.category,
          status: analysis.status,
          evidenceStatus:
            texts.length && analysis.evidence === "VERIFIED"
              ? "UNVERIFIED"
              : analysis.evidence,
        })
        .where(eq(cases.id, item.id));
    });
  } catch (e) {
    console.error(
      "Case saved; analysis persistence failed",
      e instanceof Error ? e.name : "UnknownError",
    );
  }
  return { id: item.id };
}

export async function listPublishedCases(actor: Actor) {
  if (actor.role !== "OPERATOR" && actor.role !== "APPROVER")
    throw new HttpError(403, "Chỉ BTC được xem danh sách này.");
  return getDb()
    .select()
    .from(cases)
    .where(eq(cases.status, "PUBLISHED"))
    .orderBy(desc(cases.createdAt))
    .limit(100);
}
