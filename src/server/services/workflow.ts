import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "../db/client";
import {
  cases,
  claims,
  verifications,
  proposals,
  approvals,
  ruleClauses,
  users,
} from "../db/schema";
import { canAct, type Actor } from "../../domain/authority";
import { aggregateEvidence } from "../../domain/evidence";
import {
  verifySchema,
  proposalSchema,
  decisionSchema,
  proposalBlocker,
  snapshotSchema,
} from "../../domain/workflow";
import { HttpError } from "../http/http";
type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];
async function lockCase(tx: Tx, id: string) {
  const [item] = await tx
    .select()
    .from(cases)
    .where(eq(cases.id, id))
    .for("update");
  if (!item) throw new HttpError(404, "Không tìm thấy ca.");
  return item;
}
function requireRole(actor: Actor, action: "verify" | "propose" | "approve") {
  if (action === "approve" ? actor.role !== "APPROVER" : !canAct(actor, action))
    throw new HttpError(403, "Bạn không có quyền thực hiện thao tác này.");
}
async function ensureUser(tx: Tx, actor: Actor) {
  await tx
    .insert(users)
    .values({
      ...actor,
      name: actor.role === "OPERATOR" ? "Operator giả lập" : "Approver giả lập",
    })
    .onConflictDoNothing();
}
export async function verifyClaim(actor: Actor, caseId: string, raw: unknown) {
  requireRole(actor, "verify");
  const input = verifySchema.parse(raw);
  return getDb().transaction(async (tx) => {
    const item = await lockCase(tx, caseId);
    if (item.status !== "PENDING_VERIFICATION")
      throw new HttpError(409, "Chỉ xác minh khi ca đang chờ xác minh.");
    const [claim] = await tx
      .select()
      .from(claims)
      .where(and(eq(claims.id, input.claimId), eq(claims.caseId, caseId)));
    if (!claim) throw new HttpError(404, "Lời khai không thuộc ca này.");
    await ensureUser(tx, actor);
    const [record] = await tx
      .insert(verifications)
      .values({ ...input, caseId, operatorId: actor.id })
      .returning();
    await tx
      .update(claims)
      .set({ evidenceStatus: input.conclusion })
      .where(eq(claims.id, input.claimId));
    const allClaims = await tx
      .select()
      .from(claims)
      .where(eq(claims.caseId, caseId));
    // A rule-level conflict (category CONFLICT) stays CONFLICTED independently of claim verification.
    const evidenceStatus =
      item.category === "CONFLICT"
        ? "CONFLICTED"
        : aggregateEvidence(allClaims.map((c) => c.evidenceStatus));
    await tx.update(cases).set({ evidenceStatus }).where(eq(cases.id, caseId));
    return { id: record.id };
  });
}
export async function createProposal(
  actor: Actor,
  caseId: string,
  raw: unknown,
) {
  requireRole(actor, "propose");
  const input = proposalSchema.parse(raw);
  return getDb().transaction(async (tx) => {
    const item = await lockCase(tx, caseId);
    if (item.status !== "PENDING_VERIFICATION")
      throw new HttpError(
        409,
        "Ca không ở trạng thái cho phép tạo đề xuất. Hãy tải lại.",
      );
    const allClaims = await tx
      .select()
      .from(claims)
      .where(eq(claims.caseId, caseId));
    const records = await tx
      .select()
      .from(verifications)
      .where(eq(verifications.caseId, caseId));
    const blocker = proposalBlocker({
      claimIds: allClaims.map((c) => c.id),
      verifiedClaimIds: records.map((v) => v.claimId),
      claimEvidence: allClaims.map((c) => c.evidenceStatus),
      evidence: item.evidenceStatus,
      outcome: input.outcome,
      conflictResolution: input.conflictResolution,
    });
    if (blocker) throw new HttpError(409, blocker);
    const clauses = await tx
      .select()
      .from(ruleClauses)
      .where(inArray(ruleClauses.id, input.clauseIds));
    const now = new Date();
    if (
      clauses.length !== input.clauseIds.length ||
      clauses.some(
        (c) => c.effectiveFrom > now || (c.effectiveTo && c.effectiveTo <= now),
      )
    )
      throw new HttpError(
        400,
        "Điều khoản không tồn tại hoặc không còn hiệu lực.",
      );
    await ensureUser(tx, actor);
    const [proposal] = await tx
      .insert(proposals)
      .values({
        caseId,
        createdBy: actor.id,
        outcome: input.outcome,
        content: input.content,
        rationale: input.rationale,
        clauseSnapshot: {
          clauses: clauses.map((c) => ({
            ...c,
            effectiveFrom: c.effectiveFrom.toISOString(),
            effectiveTo: c.effectiveTo?.toISOString() ?? null,
          })),
          verificationIds: records.map((v) => v.id),
          evidenceStatus: item.evidenceStatus,
          conflictResolution: input.conflictResolution,
        },
      })
      .returning();
    await tx
      .update(cases)
      .set({ status: "PENDING_APPROVAL" })
      .where(eq(cases.id, caseId));
    return { id: proposal.id };
  });
}
export async function decideProposal(
  actor: Actor,
  proposalId: string,
  raw: unknown,
) {
  requireRole(actor, "approve");
  const input = decisionSchema.parse(raw);
  return getDb().transaction(async (tx) => {
    const [proposal] = await tx
      .select()
      .from(proposals)
      .where(eq(proposals.id, proposalId));
    if (!proposal) throw new HttpError(404, "Không tìm thấy đề xuất.");
    const item = await lockCase(tx, proposal.caseId);
    if (!canAct(actor, "approve", proposal.createdBy))
      throw new HttpError(403, "Người duyệt phải khác người tạo đề xuất.");
    const existing = await tx
      .select()
      .from(approvals)
      .where(eq(approvals.proposalId, proposalId));
    if (existing.length || item.status !== "PENDING_APPROVAL")
      throw new HttpError(
        409,
        "Đề xuất đã được xử lý hoặc ca đã đổi trạng thái.",
      );
    // Recheck that the pending proposal is the latest one for the locked case.
    const [latest] = await tx
      .select()
      .from(proposals)
      .where(eq(proposals.caseId, proposal.caseId))
      .orderBy(desc(proposals.createdAt), desc(proposals.id))
      .limit(1);
    if (latest?.id !== proposalId)
      throw new HttpError(409, "Đề xuất này đã được thay thế.");
    const snapshot = snapshotSchema.safeParse(proposal.clauseSnapshot);
    if (input.decision === "APPROVE" && !snapshot.success)
      throw new HttpError(
        409,
        "Đề xuất thiếu bản ghi căn cứ hợp lệ. Cần kiểm tra lại dữ liệu.",
      );
    await ensureUser(tx, actor);
    const [approval] = await tx
      .insert(approvals)
      .values({ proposalId, approverId: actor.id, ...input })
      .returning();
    await tx
      .update(cases)
      .set({
        status:
          input.decision === "APPROVE" ? "APPROVED" : "PENDING_VERIFICATION",
      })
      .where(eq(cases.id, proposal.caseId));
    return { id: approval.id };
  });
}
export async function getWorkflow(actor: Actor, caseId: string) {
  if (actor.role !== "OPERATOR" && actor.role !== "APPROVER")
    throw new HttpError(403, "Chỉ BTC được xem hồ sơ xử lý.");
  const db = getDb();
  const [records, proposalRows, decisionRows, clauses] = await Promise.all([
    db
      .select()
      .from(verifications)
      .where(eq(verifications.caseId, caseId))
      .orderBy(desc(verifications.createdAt)),
    db
      .select()
      .from(proposals)
      .where(eq(proposals.caseId, caseId))
      .orderBy(desc(proposals.createdAt), desc(proposals.id)),
    db
      .select({
        id: approvals.id,
        proposalId: approvals.proposalId,
        decision: approvals.decision,
        reason: approvals.reason,
        approverId: approvals.approverId,
        createdAt: approvals.createdAt,
      })
      .from(approvals)
      .innerJoin(proposals, eq(approvals.proposalId, proposals.id))
      .where(eq(proposals.caseId, caseId)),
    db.select().from(ruleClauses),
  ]);
  const now = new Date();
  return {
    verifications: records,
    proposals: proposalRows,
    approvals: decisionRows,
    clauses: clauses.filter(
      (c) => c.effectiveFrom <= now && (!c.effectiveTo || now < c.effectiveTo),
    ),
  };
}
export type WorkflowData = Awaited<ReturnType<typeof getWorkflow>>;
