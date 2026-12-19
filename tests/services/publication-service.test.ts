import { beforeEach, describe, it, expect, vi } from "vitest";
import {
  cases,
  proposals,
  approvals,
  publishedRevisions,
  deliveries,
} from "../../src/server/db/schema";
import { demoUsers } from "../../src/domain/demo-users";
const mocks = vi.hoisted(() => ({ getDb: vi.fn(), sendDiscord: vi.fn() }));
vi.mock("../../src/server/db/client", () => ({ getDb: mocks.getDb }));
vi.mock("../../src/server/services/discord", () => ({ sendDiscord: mocks.sendDiscord }));
import {
  publishProposal,
  deliverRevision,
  startCorrection,
  publicDecision,
} from "../../src/server/services/publish";
const [, operator, approver] = demoUsers;
const snapshot = {
  clauses: [{ id: "clause", code: "A", text: "Thể lệ giả lập", version: "v1" }],
  verificationIds: ["private-verification"],
  evidenceStatus: "VERIFIED",
  conflictResolution: "private-note",
};
const proposal = {
  id: "p",
  caseId: "c",
  createdBy: operator.id,
  content: "Nội dung công khai",
  outcome: "GRANT",
  clauseSnapshot: snapshot,
};
const approval = {
  id: "a",
  proposalId: "p",
  decision: "APPROVE",
  approverId: approver.id,
  reason: "private-approval-reason",
};
type Read = { table: unknown; rows: Record<string, unknown>[] };
function database(reads: Read[]) {
  const writes: { table: unknown; value: Record<string, unknown> }[] = [];
  const updates: { table: unknown; value: Record<string, unknown> }[] = [];
  const locks: unknown[] = [];
  const events: string[] = [];
  const tx = {
    select: () => ({
      from: (table: unknown) => {
        const next = reads.shift();
        expect(next?.table).toBe(table);
        const rows = next?.rows ?? [];
        const q = {
          where: vi.fn(() => q),
          orderBy: vi.fn(() => q),
          limit: vi.fn(() => q),
          for: vi.fn(() => {
            locks.push(table);
            return q;
          }),
          then: (resolve: (value: Record<string, unknown>[]) => unknown) =>
            Promise.resolve(rows).then(resolve),
        };
        return q;
      },
    }),
    insert: (table: unknown) => ({
      values: (value: Record<string, unknown>) => {
        writes.push({ table, value });
        return {
          returning: async () => [
            { ...value, id: table === publishedRevisions ? "r2" : "d2" },
          ],
        };
      },
    }),
    update: (table: unknown) => ({
      set: (value: Record<string, unknown>) => ({
        where: async () => {
          updates.push({ table, value });
        },
      }),
    }),
  };
  mocks.getDb.mockReturnValue({
    ...tx,
    transaction: async (fn: (t: unknown) => unknown) => {
      events.push("begin");
      try {
        const result = await fn(tx);
        events.push("commit");
        return result;
      } catch (e) {
        events.push("rollback");
        throw e;
      }
    },
  });
  return { writes, updates, locks, events };
}
function publicationReads(previous: Record<string, unknown>[] = []): Read[] {
  return [
    { table: proposals, rows: [proposal] },
    { table: cases, rows: [{ id: "c", status: "APPROVED" }] },
    { table: approvals, rows: [approval] },
    { table: publishedRevisions, rows: [] },
    { table: proposals, rows: [{ id: "p" }] },
    { table: publishedRevisions, rows: previous },
  ];
}
const deliveryReads: Read[] = [
  {
    table: deliveries,
    rows: [{ id: "d2", revisionId: "r2", status: "PENDING", attempts: 0 }],
  },
  {
    table: publishedRevisions,
    rows: [{ id: "r2", caseId: "c", revisionNo: 2, content: proposal.content }],
  },
];
beforeEach(() => vi.resetAllMocks());
describe("Publication transaction và lịch sử", () => {
  it("chặn sai vai trước khi đọc DB", async () => {
    await expect(
      publishProposal(operator, "p", { confirmPublic: true }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(deliverRevision(operator, "d", {})).rejects.toMatchObject({
      status: 403,
    });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it("chưa duyệt hoặc bị từ chối không thể phát hành", async () => {
    for (const rows of [[], [{ ...approval, decision: "REJECT" }]]) {
      const db = database([
        { table: proposals, rows: [proposal] },
        { table: cases, rows: [{ id: "c", status: "APPROVED" }] },
        { table: approvals, rows },
      ]);
      await expect(
        publishProposal(approver, "p", { confirmPublic: true }),
      ).rejects.toMatchObject({ status: 409 });
      expect(db.writes).toEqual([]);
    }
    expect(mocks.sendDiscord).not.toHaveBeenCalled();
  });
  it("chặn phát hành trùng; không gọi Discord lại", async () => {
    const reads = publicationReads();
    reads[3].rows = [{ id: "existing" }];
    const db = database(reads);
    await expect(
      publishProposal(approver, "p", { confirmPublic: true }),
    ).rejects.toMatchObject({ status: 409 });
    expect(db.writes).toEqual([]);
    expect(mocks.sendDiscord).not.toHaveBeenCalled();
  });
  it("revision 2 trỏ bản cũ, chỉ snapshot nội dung công khai; commit trước Discord", async () => {
    const db = database([
      ...publicationReads([{ id: "r1", revisionNo: 1 }]),
      ...deliveryReads,
    ]);
    mocks.sendDiscord.mockImplementation(async () => {
      db.events.push("discord");
      return { status: "SENT", error: null };
    });
    const result = await publishProposal(approver, "p", {
      confirmPublic: true,
    });
    expect(result.revisionNo).toBe(2);
    expect(result.notification.status).toBe("SENT");
    expect(db.events.indexOf("commit")).toBeLessThan(
      db.events.indexOf("discord"),
    );
    const revision = db.writes.find(
      (w) => w.table === publishedRevisions,
    )?.value;
    expect(revision).toMatchObject({
      approvalId: "a",
      revisionNo: 2,
      content: proposal.content,
      supersedesId: "r1",
      clauseSnapshot: {
        outcome: "GRANT",
        clauses: [{ code: "A", text: "Thể lệ giả lập", version: "v1" }],
      },
    });
    expect(JSON.stringify(revision)).not.toContain("private-");
    expect(db.updates.some((u) => u.table === publishedRevisions)).toBe(false);
    expect(db.locks).toEqual([cases, deliveries]);
  });
  it("Discord lỗi không hủy bản công bố; ghi FAILED và số lần thử", async () => {
    const db = database([...publicationReads(), ...deliveryReads]);
    mocks.sendDiscord.mockResolvedValue({
      status: "FAILED",
      error: "DISCORD_HTTP_400",
    });
    const result = await publishProposal(approver, "p", {
      confirmPublic: true,
    });
    expect(result.id).toBe("r2");
    expect(result.notification.status).toBe("FAILED");
    expect(db.updates.find((u) => u.table === cases)?.value).toEqual({
      status: "PUBLISHED",
    });
    expect(db.updates.find((u) => u.table === deliveries)?.value).toMatchObject(
      { status: "FAILED", attempts: 1, sentAt: null },
    );
  });
  it("lỗi DB khi bắt đầu gửi vẫn trả link bản đã commit", async () => {
    const db = database([
      ...publicationReads(),
      { table: deliveries, rows: [] },
    ]);
    const result = await publishProposal(approver, "p", {
      confirmPublic: true,
    });
    expect(result.officialPath).toBe("/official/c");
    expect(result.notification.status).toBe("PENDING");
    expect(db.events).toContain("commit");
  });
  it("retry FAILED có thể thành SENT; không đụng revision", async () => {
    const db = database([
      {
        table: deliveries,
        rows: [{ id: "d", revisionId: "r", status: "FAILED", attempts: 1 }],
      },
      {
        table: publishedRevisions,
        rows: [{ caseId: "c", revisionNo: 1, content: "public" }],
      },
    ]);
    mocks.sendDiscord.mockResolvedValue({ status: "SENT", error: null });
    expect((await deliverRevision(approver, "d", {})).status).toBe("SENT");
    expect(db.updates).toEqual([
      {
        table: deliveries,
        value: {
          status: "SENT",
          error: null,
          attempts: 2,
          sentAt: expect.any(Date),
        },
      },
    ]);
    expect(db.locks).toEqual([deliveries]);
  });
  it("retry chặn SENT hoặc quá 3 lần", async () => {
    for (const row of [
      { status: "SENT", attempts: 1 },
      { status: "FAILED", attempts: 3 },
    ]) {
      database([{ table: deliveries, rows: [{ id: "d", ...row }] }]);
      await expect(deliverRevision(approver, "d", {})).rejects.toMatchObject({
        status: 409,
      });
    }
    expect(mocks.sendDiscord).not.toHaveBeenCalled();
  });
  it("mở đính chính không sửa bản công bố; chỉ Operator và PUBLISHED", async () => {
    await expect(startCorrection(approver, "c", {})).rejects.toMatchObject({
      status: 403,
    });
    let db = database([
      { table: cases, rows: [{ id: "c", status: "PUBLISHED" }] },
    ]);
    await startCorrection(operator, "c", {});
    expect(db.updates).toEqual([
      { table: cases, value: { status: "PENDING_VERIFICATION" } },
    ]);
    db = database([{ table: cases, rows: [{ id: "c", status: "APPROVED" }] }]);
    await expect(startCorrection(operator, "c", {})).rejects.toMatchObject({
      status: 409,
    });
    expect(db.updates).toEqual([]);
  });
  it("trang public chỉ đọc published revisions và loại trường nội bộ", async () => {
    database([
      {
        table: publishedRevisions,
        rows: [
          {
            revisionNo: 2,
            content: "public",
            publishedAt: new Date(0),
            approvalId: "private-id",
            question: "private-question",
            clauseSnapshot: {
              outcome: "GRANT",
              clauses: snapshot.clauses,
              verificationIds: ["private-id"],
            },
          },
        ],
      },
    ]);
    const result = await publicDecision("c");
    expect(result.revisions[0].revisionNo).toBe(2);
    expect(JSON.stringify(result)).not.toContain("private");
    expect(result.revisions[0].snapshot.clauses[0]).toEqual({
      code: "A",
      text: "Thể lệ giả lập",
      version: "v1",
    });
  });
});
