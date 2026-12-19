import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "../db/client";
import {
  cases,
  proposals,
  approvals,
  publishedRevisions,
  deliveries,
} from "../db/schema";
import type { Actor } from "../../domain/authority";
import { snapshotSchema } from "../../domain/workflow";
import {
  publishSchema,
  publicSnapshotSchema,
  canRetryDelivery,
  officialPath,
} from "../../domain/publication";
import {
  dispatchNotificationChannel,
  plannedNotificationChannels,
} from "./notification-coordinator";
import { HttpError } from "../http/http";
function requireApprover(actor: Actor) {
  if (actor.role !== "APPROVER")
    throw new HttpError(403, "Chỉ Approver được phát hành và gửi thông báo.");
}
export async function publishProposal(
  actor: Actor,
  proposalId: string,
  raw: unknown,
) {
  requireApprover(actor);
  publishSchema.parse(raw);
  const result = await getDb().transaction(async (tx) => {
    const [proposal] = await tx
      .select()
      .from(proposals)
      .where(eq(proposals.id, proposalId));
    if (!proposal) throw new HttpError(404, "Không tìm thấy đề xuất.");
    const [item] = await tx
      .select()
      .from(cases)
      .where(eq(cases.id, proposal.caseId))
      .for("update");
    if (!item) throw new HttpError(404, "Không tìm thấy ca.");
    const [approval] = await tx
      .select()
      .from(approvals)
      .where(eq(approvals.proposalId, proposalId));
    if (
      !approval ||
      approval.decision !== "APPROVE" ||
      approval.approverId === proposal.createdBy
    )
      throw new HttpError(
        409,
        "Chỉ phát hành đề xuất đã được phê duyệt hợp lệ.",
      );
    const existing = await tx
      .select()
      .from(publishedRevisions)
      .where(eq(publishedRevisions.approvalId, approval.id));
    if (existing.length)
      throw new HttpError(
        409,
        "Đề xuất này đã được phát hành. Mở lịch sử để gửi lại thông báo nếu cần.",
      );
    if (item.status !== "APPROVED")
      throw new HttpError(409, "Ca chưa sẵn sàng phát hành.");
    const [latestProposal] = await tx
      .select()
      .from(proposals)
      .where(eq(proposals.caseId, item.id))
      .orderBy(desc(proposals.createdAt), desc(proposals.id))
      .limit(1);
    if (latestProposal?.id !== proposalId)
      throw new HttpError(409, "Chỉ phát hành đề xuất mới nhất.");
    const snapshot = snapshotSchema.safeParse(proposal.clauseSnapshot);
    if (!snapshot.success || !snapshot.data.clauses.length)
      throw new HttpError(409, "Thiếu bản ghi điều khoản đã duyệt.");
    const publicSnapshot = publicSnapshotSchema.parse({
      outcome: proposal.outcome,
      clauses: snapshot.data.clauses.map((c) => ({
        code: c.code,
        text: c.text,
        version: c.version,
      })),
    });
    const [previous] = await tx
      .select()
      .from(publishedRevisions)
      .where(eq(publishedRevisions.caseId, item.id))
      .orderBy(desc(publishedRevisions.revisionNo))
      .limit(1);
    const [revision] = await tx
      .insert(publishedRevisions)
      .values({
        caseId: item.id,
        approvalId: approval.id,
        revisionNo: (previous?.revisionNo ?? 0) + 1,
        content: proposal.content,
        clauseSnapshot: publicSnapshot,
        supersedesId: previous?.id ?? null,
      })
      .returning();
    const channels = plannedNotificationChannels();
    const createdDeliveries: { id: string; channel: string }[] = [];
    for (const channel of channels) {
      const [delivery] = await tx
        .insert(deliveries)
        .values({
          revisionId: revision.id,
          channel,
          status: "PENDING",
          attempts: 0,
        })
        .returning();
      createdDeliveries.push({ id: delivery.id, channel });
    }
    await tx
      .update(cases)
      .set({ status: "PUBLISHED" })
      .where(eq(cases.id, item.id));
    return {
      id: revision.id,
      caseId: item.id,
      revisionNo: revision.revisionNo,
      deliveryId: createdDeliveries[0].id,
      deliveries: createdDeliveries,
      officialPath: officialPath(item.id),
    };
  });
  // Publication is committed before any network call. An error can never undo it.
  const notifications: {
    channel: string;
    deliveryId: string;
    status: string;
    error: string | null;
  }[] = [];
  for (const item of result.deliveries) {
    try {
      const outcome = await deliverRevision(actor, item.id, {});
      notifications.push({
        channel: item.channel,
        deliveryId: item.id,
        ...outcome,
      });
    } catch {
      notifications.push({
        channel: item.channel,
        deliveryId: item.id,
        status: "PENDING",
        error: "NOTIFICATION_NOT_CONFIRMED",
      });
    }
  }
  const primary = notifications[0] ?? {
    status: "PENDING",
    error: "NOTIFICATION_NOT_CONFIRMED",
  };
  return {
    id: result.id,
    caseId: result.caseId,
    revisionNo: result.revisionNo,
    deliveryId: result.deliveryId,
    officialPath: result.officialPath,
    notification: { status: primary.status, error: primary.error },
    notifications,
  };
}
export async function deliverRevision(
  actor: Actor,
  deliveryId: string,
  _raw: unknown,
) {
  requireApprover(actor);
  return getDb().transaction(async (tx) => {
    // Holding this row lock across a bounded HTTP request serializes retries. A
    // process crash rolls back the attempt, so PENDING remains recoverable.
    const [delivery] = await tx
      .select()
      .from(deliveries)
      .where(eq(deliveries.id, deliveryId))
      .for("update");
    if (!delivery) throw new HttpError(404, "Không tìm thấy thông báo.");
    if (!canRetryDelivery(delivery.status, delivery.attempts))
      throw new HttpError(409, "Thông báo đã gửi hoặc đã hết số lần thử.");
    const [revision] = await tx
      .select()
      .from(publishedRevisions)
      .where(eq(publishedRevisions.id, delivery.revisionId));
    if (!revision) throw new HttpError(404, "Không tìm thấy bản đã phát hành.");
    const parsedSnapshot = publicSnapshotSchema.safeParse(
      revision.clauseSnapshot,
    );
    const result = await dispatchNotificationChannel(
      delivery.channel ?? "DISCORD",
      {
        caseId: revision.caseId,
        revisionNo: revision.revisionNo,
        content: revision.content,
        outcome: parsedSnapshot.success
          ? parsedSnapshot.data.outcome
          : undefined,
      },
    );
    await tx
      .update(deliveries)
      .set({
        status: result.status,
        error: result.error,
        attempts: delivery.attempts + 1,
        sentAt: result.status === "SENT" ? new Date() : null,
      })
      .where(eq(deliveries.id, deliveryId));
    return result;
  });
}
export async function startCorrection(
  actor: Actor,
  caseId: string,
  _raw: unknown,
) {
  if (actor.role !== "OPERATOR")
    throw new HttpError(403, "Chỉ Operator được tạo đính chính.");
  return getDb().transaction(async (tx) => {
    const [item] = await tx
      .select()
      .from(cases)
      .where(eq(cases.id, caseId))
      .for("update");
    if (!item) throw new HttpError(404, "Không tìm thấy ca.");
    if (item.status !== "PUBLISHED")
      throw new HttpError(409, "Chỉ mở đính chính cho ca đã công bố.");
    await tx
      .update(cases)
      .set({ status: "PENDING_VERIFICATION" })
      .where(eq(cases.id, caseId));
    return { id: caseId };
  });
}
export async function publicationData(actor: Actor, caseId: string) {
  if (actor.role !== "OPERATOR" && actor.role !== "APPROVER")
    throw new HttpError(403, "Chỉ BTC được xem trạng thái gửi.");
  const db = getDb();
  const [revisions, deliveryRows] = await Promise.all([
    db
      .select({
        id: publishedRevisions.id,
        revisionNo: publishedRevisions.revisionNo,
        content: publishedRevisions.content,
        publishedAt: publishedRevisions.publishedAt,
      })
      .from(publishedRevisions)
      .where(eq(publishedRevisions.caseId, caseId))
      .orderBy(desc(publishedRevisions.revisionNo)),
    db
      .select({
        id: deliveries.id,
        revisionId: deliveries.revisionId,
        channel: deliveries.channel,
        status: deliveries.status,
        error: deliveries.error,
        attempts: deliveries.attempts,
        sentAt: deliveries.sentAt,
      })
      .from(deliveries)
      .innerJoin(
        publishedRevisions,
        eq(deliveries.revisionId, publishedRevisions.id),
      )
      .where(
        and(
          eq(publishedRevisions.caseId, caseId),
          inArray(deliveries.channel, ["DISCORD", "EMAIL"]),
        ),
      ),
  ]);
  return { revisions, deliveries: deliveryRows };
}
export type PublicationData = Awaited<ReturnType<typeof publicationData>>;
export async function publicDecision(caseId: string) {
  const rows = await getDb()
    .select()
    .from(publishedRevisions)
    .where(eq(publishedRevisions.caseId, caseId))
    .orderBy(desc(publishedRevisions.revisionNo));
  return {
    revisions: rows.map((row) => ({
      revisionNo: row.revisionNo,
      content: row.content,
      publishedAt: row.publishedAt,
      snapshot: publicSnapshotSchema.parse(row.clauseSnapshot),
    })),
  };
}
