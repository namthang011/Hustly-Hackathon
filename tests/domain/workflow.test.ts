import { describe, it, expect } from "vitest";
import {
  verifySchema,
  proposalSchema,
  decisionSchema,
  proposalBlocker,
} from "../../src/domain/workflow";
const uuid = "10000000-0000-4000-8000-000000000001";
const base = {
  claimIds: ["c1", "c2"],
  verifiedClaimIds: ["c1", "c2"],
  claimEvidence: ["VERIFIED", "VERIFIED"] as (
    "VERIFIED" | "UNVERIFIED" | "CONFLICTED"
  )[],
  evidence: "VERIFIED" as const,
  outcome: "GRANT" as const,
  conflictResolution: "",
};
describe("Điều kiện xác minh và đề xuất", () => {
  it("xác minh cần nguồn và kết quả; không nhận trạng thái ngoài enum", () => {
    expect(
      verifySchema.safeParse({
        claimId: uuid,
        source: " ",
        finding: "log",
        conclusion: "VERIFIED",
      }).success,
    ).toBe(false);
    expect(
      verifySchema.safeParse({
        claimId: uuid,
        source: "log",
        finding: "ok",
        conclusion: "APPROVED",
      }).success,
    ).toBe(false);
  });
  it("duyệt và từ chối đều cần lý do", () => {
    for (const decision of ["APPROVE", "REJECT"]) {
      expect(decisionSchema.safeParse({ decision, reason: "  " }).success).toBe(
        false,
      );
      expect(
        decisionSchema.safeParse({ decision, reason: "Có căn cứ" }).success,
      ).toBe(true);
    }
  });
  it("đề xuất cần nội dung, căn cứ và ít nhất một điều khoản", () => {
    expect(
      proposalSchema.safeParse({
        outcome: "GRANT",
        content: "ok",
        rationale: "reason",
        clauseIds: [],
      }).success,
    ).toBe(false);
    const result = proposalSchema.parse({
      outcome: "DENY",
      content: "Không đủ căn cứ",
      rationale: "Đã kiểm tra",
      clauseIds: [uuid, uuid],
    });
    expect(result.clauseIds).toEqual([uuid]);
  });
  it("mọi lời khai phải được ghi nhận xác minh; DENY không bỏ qua bước này", () => {
    expect(proposalBlocker({ ...base, verifiedClaimIds: ["c1"] })).toBeTruthy();
    expect(
      proposalBlocker({ ...base, outcome: "DENY", verifiedClaimIds: [] }),
    ).toBeTruthy();
    expect(proposalBlocker({ ...base, claimIds: [] })).toBeTruthy();
  });
  it("GRANT chặn bằng chứng chưa xác minh, kể cả case bị gắn VERIFIED sai", () => {
    expect(proposalBlocker({ ...base, evidence: "UNVERIFIED" })).toBeTruthy();
    expect(
      proposalBlocker({ ...base, claimEvidence: ["UNVERIFIED"] }),
    ).toBeTruthy();
    expect(
      proposalBlocker({
        ...base,
        outcome: "DENY",
        evidence: "UNVERIFIED",
        claimEvidence: ["UNVERIFIED"],
      }),
    ).toBeNull();
  });
  it("mâu thuẫn cần cách xử lý có điều khoản, cho cả GRANT và DENY", () => {
    expect(proposalBlocker({ ...base, evidence: "CONFLICTED" })).toBeTruthy();
    expect(
      proposalBlocker({
        ...base,
        outcome: "DENY",
        claimEvidence: ["CONFLICTED"],
      }),
    ).toBeTruthy();
    expect(
      proposalBlocker({
        ...base,
        evidence: "CONFLICTED",
        conflictResolution: "Áp dụng điều khoản A vì có hiệu lực",
      }),
    ).toBeNull();
    expect(proposalBlocker(base)).toBeNull();
  });
});
