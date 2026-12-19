import { beforeEach, describe, it, expect, vi } from "vitest";
import {
  cases,
  claims,
  verifications,
  proposals,
  approvals,
  ruleClauses,
} from "../../src/server/db/schema";
import { demoUsers } from "../../src/domain/demo-users";
const mocks = vi.hoisted(() => ({ getDb: vi.fn() }));
vi.mock("../../src/server/db/client", () => ({ getDb: mocks.getDb }));
import {
  verifyClaim,
  createProposal,
  decideProposal,
} from "../../src/server/services/workflow";
const [participant, operator, approver] = demoUsers;
const caseId = "30000000-0000-4000-8000-000000000001";
const claimId = "30000000-0000-4000-8000-000000000002";
const clauseId = "30000000-0000-4000-8000-000000000003";
const proposalId = "30000000-0000-4000-8000-000000000004";
const input = {
  claimId,
  source: "Log giả lập",
  finding: "Đã kiểm tra thời điểm",
  conclusion: "VERIFIED",
};
const proposalInput = {
  outcome: "GRANT",
  content: "Cho phép nộp bổ sung",
  rationale: "Log xác nhận sự cố",
  clauseIds: [clauseId],
  conflictResolution: "",
};
const snapshot = {
  clauses: [
    { id: clauseId, code: "A", text: "Điều khoản giả lập", version: "v1" },
  ],
  verificationIds: ["v1"],
  evidenceStatus: "VERIFIED",
  conflictResolution: "",
};
function database(
  reads: { table: unknown; rows: Record<string, unknown>[] }[],
) {
  const writes: { table: unknown; value: Record<string, unknown> }[] = [];
  const updates: { table: unknown; value: Record<string, unknown> }[] = [];
  const locks: unknown[] = [];
  const tx = {
    select: () => ({
      from: (table: unknown) => {
        const next = reads.shift();
        expect(next?.table).toBe(table);
        const rows = next?.rows ?? [];
        const query = {
          where: vi.fn(() => query),
          orderBy: vi.fn(() => query),
          limit: vi.fn(() => query),
          for: vi.fn(() => {
            locks.push(table);
            return query;
          }),
          then: (resolve: (value: Record<string, unknown>[]) => unknown) =>
            Promise.resolve(rows).then(resolve),
        };
        return query;
      },
    }),
    insert: (table: unknown) => ({
      values: (value: Record<string, unknown>) => {
        writes.push({ table, value });
        return {
          returning: async () => [{ id: "saved-record" }],
          onConflictDoNothing: async () => undefined,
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
    transaction: async (fn: (tx: unknown) => unknown) => fn(tx),
  });
  return { writes, updates, locks, reads };
}
beforeEach(() => vi.resetAllMocks());
describe("Workflow transaction và trạng thái", () => {
  it("chặn vai sai trước DB", async () => {
    await expect(verifyClaim(approver, caseId, input)).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      createProposal(participant, caseId, proposalInput),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      decideProposal(operator, proposalId, {
        decision: "APPROVE",
        reason: "ok",
      }),
    ).rejects.toMatchObject({ status: 403 });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it("ca đang duyệt không cho sửa bằng chứng", async () => {
    const db = database([
      { table: cases, rows: [{ status: "PENDING_APPROVAL" }] },
    ]);
    await expect(verifyClaim(operator, caseId, input)).rejects.toMatchObject({
      status: 409,
    });
    expect(db.writes).toEqual([]);
    expect(db.locks).toEqual([cases]);
  });
  it("không xác minh claim của ca khác", async () => {
    const db = database([
      { table: cases, rows: [{ status: "PENDING_VERIFICATION" }] },
      { table: claims, rows: [] },
    ]);
    await expect(verifyClaim(operator, caseId, input)).rejects.toMatchObject({
      status: 404,
    });
    expect(db.writes).toEqual([]);
  });
  it("xác minh có operator và giữ xung đột điều khoản ở mức ca", async () => {
    const db = database([
      {
        table: cases,
        rows: [
          {
            category: "CONFLICT",
            status: "PENDING_VERIFICATION",
            evidenceStatus: "CONFLICTED",
          },
        ],
      },
      { table: claims, rows: [{ id: claimId }] },
      { table: claims, rows: [{ id: claimId, evidenceStatus: "VERIFIED" }] },
    ]);
    await verifyClaim(operator, caseId, input);
    expect(
      db.writes.find((w) => w.table === verifications)?.value,
    ).toMatchObject({ ...input, caseId, operatorId: operator.id });
    expect(db.updates.find((w) => w.table === cases)?.value).toEqual({
      evidenceStatus: "CONFLICTED",
    });
  });
  it("ca EXCEPTION phục hồi từ CONFLICTED sang VERIFIED khi xác minh lại lời khai", async () => {
    const db = database([
      {
        table: cases,
        rows: [
          {
            category: "EXCEPTION",
            status: "PENDING_VERIFICATION",
            evidenceStatus: "CONFLICTED",
          },
        ],
      },
      { table: claims, rows: [{ id: claimId }] },
      { table: claims, rows: [{ id: claimId, evidenceStatus: "VERIFIED" }] },
    ]);
    await verifyClaim(operator, caseId, input);
    expect(db.updates.find((w) => w.table === cases)?.value).toEqual({
      evidenceStatus: "VERIFIED",
    });
  });
  it("không tạo đề xuất thứ hai khi đang chờ duyệt", async () => {
    const db = database([
      { table: cases, rows: [{ status: "PENDING_APPROVAL" }] },
    ]);
    await expect(
      createProposal(operator, caseId, proposalInput),
    ).rejects.toMatchObject({ status: 409 });
    expect(db.writes).toEqual([]);
  });
  it("đề xuất hợp lệ lưu snapshot và chuyển chờ duyệt", async () => {
    const db = database([
      {
        table: cases,
        rows: [{ status: "PENDING_VERIFICATION", evidenceStatus: "VERIFIED" }],
      },
      { table: claims, rows: [{ id: claimId, evidenceStatus: "VERIFIED" }] },
      { table: verifications, rows: [{ id: "v1", claimId }] },
      {
        table: ruleClauses,
        rows: [
          {
            id: clauseId,
            code: "A",
            text: "Điều khoản giả lập",
            version: "v1",
            effectiveFrom: new Date(0),
            effectiveTo: null,
          },
        ],
      },
    ]);
    await createProposal(operator, caseId, proposalInput);
    expect(db.writes.find((w) => w.table === proposals)?.value).toMatchObject({
      createdBy: operator.id,
      outcome: "GRANT",
      clauseSnapshot: snapshot,
    });
    expect(db.updates.find((w) => w.table === cases)?.value).toEqual({
      status: "PENDING_APPROVAL",
    });
    expect(db.locks).toEqual([cases]);
  });
  it("không áp dụng điều khoản hết hiệu lực", async () => {
    const db = database([
      {
        table: cases,
        rows: [{ status: "PENDING_VERIFICATION", evidenceStatus: "VERIFIED" }],
      },
      { table: claims, rows: [{ id: claimId, evidenceStatus: "VERIFIED" }] },
      { table: verifications, rows: [{ id: "v1", claimId }] },
      {
        table: ruleClauses,
        rows: [
          {
            id: clauseId,
            effectiveFrom: new Date(0),
            effectiveTo: new Date(1),
          },
        ],
      },
    ]);
    await expect(
      createProposal(operator, caseId, proposalInput),
    ).rejects.toMatchObject({ status: 400 });
    expect(db.writes).toEqual([]);
  });
  for (const decision of ["APPROVE", "REJECT"]) {
    it(`${decision} lưu lý do và trạng thái đúng`, async () => {
      const db = database([
        {
          table: proposals,
          rows: [
            {
              id: proposalId,
              caseId,
              createdBy: operator.id,
              clauseSnapshot: snapshot,
            },
          ],
        },
        { table: cases, rows: [{ status: "PENDING_APPROVAL" }] },
        { table: approvals, rows: [] },
        { table: proposals, rows: [{ id: proposalId }] },
      ]);
      await decideProposal(approver, proposalId, {
        decision,
        reason: "Lý do có căn cứ",
      });
      expect(db.writes.find((w) => w.table === approvals)?.value).toMatchObject(
        {
          proposalId,
          decision,
          reason: "Lý do có căn cứ",
          approverId: approver.id,
        },
      );
      expect(db.updates.find((w) => w.table === cases)?.value).toEqual({
        status: decision === "APPROVE" ? "APPROVED" : "PENDING_VERIFICATION",
      });
      expect(db.locks).toEqual([cases]);
    });
  }
  it("không tự duyệt", async () => {
    const db = database([
      {
        table: proposals,
        rows: [{ id: proposalId, caseId, createdBy: approver.id }],
      },
      { table: cases, rows: [{ status: "PENDING_APPROVAL" }] },
    ]);
    await expect(
      decideProposal(approver, proposalId, {
        decision: "APPROVE",
        reason: "ok",
      }),
    ).rejects.toMatchObject({ status: 403 });
    expect(db.writes).toEqual([]);
  });
  it("chặn duyệt trùng và đề xuất cũ", async () => {
    let db = database([
      {
        table: proposals,
        rows: [{ id: proposalId, caseId, createdBy: operator.id }],
      },
      { table: cases, rows: [{ status: "PENDING_APPROVAL" }] },
      { table: approvals, rows: [{ id: "old" }] },
    ]);
    await expect(
      decideProposal(approver, proposalId, {
        decision: "APPROVE",
        reason: "ok",
      }),
    ).rejects.toMatchObject({ status: 409 });
    expect(db.writes).toEqual([]);
    db = database([
      {
        table: proposals,
        rows: [{ id: proposalId, caseId, createdBy: operator.id }],
      },
      { table: cases, rows: [{ status: "PENDING_APPROVAL" }] },
      { table: approvals, rows: [] },
      { table: proposals, rows: [{ id: "newer" }] },
    ]);
    await expect(
      decideProposal(approver, proposalId, {
        decision: "REJECT",
        reason: "ok",
      }),
    ).rejects.toMatchObject({ status: 409 });
    expect(db.writes).toEqual([]);
  });
  it("không duyệt đề xuất thiếu căn cứ; vẫn có thể trả về Operator để sửa", async () => {
    const setup = () =>
      database([
        {
          table: proposals,
          rows: [
            {
              id: proposalId,
              caseId,
              createdBy: operator.id,
              clauseSnapshot: {},
            },
          ],
        },
        { table: cases, rows: [{ status: "PENDING_APPROVAL" }] },
        { table: approvals, rows: [] },
        { table: proposals, rows: [{ id: proposalId }] },
      ]);
    let db = setup();
    await expect(
      decideProposal(approver, proposalId, {
        decision: "APPROVE",
        reason: "ok",
      }),
    ).rejects.toMatchObject({ status: 409 });
    expect(db.writes).toEqual([]);
    db = setup();
    await expect(
      decideProposal(approver, proposalId, {
        decision: "REJECT",
        reason: "Bổ sung căn cứ",
      }),
    ).resolves.toEqual({ id: "saved-record" });
    expect(db.updates.find((w) => w.table === cases)?.value).toEqual({
      status: "PENDING_VERIFICATION",
    });
  });
});
