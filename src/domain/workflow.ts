import { z } from "zod";
import type { Evidence } from "./evidence";
export const verifySchema = z.object({
  claimId: z.string().uuid(),
  source: z.string().trim().min(1, "Nhập nguồn xác minh.").max(2000),
  finding: z.string().trim().min(1, "Nhập kết quả xác minh.").max(4000),
  conclusion: z.enum(["VERIFIED", "UNVERIFIED", "CONFLICTED"]),
});
export const proposalSchema = z.object({
  outcome: z.enum(["GRANT", "DENY"]),
  content: z.string().trim().min(1, "Nhập nội dung đề xuất.").max(8000),
  rationale: z.string().trim().min(1, "Nhập căn cứ và lý do.").max(4000),
  clauseIds: z
    .array(z.string().uuid())
    .min(1, "Chọn ít nhất một điều khoản.")
    .max(30)
    .transform((ids) => [...new Set(ids)]),
  conflictResolution: z.string().trim().max(4000).default(""),
});
export const decisionSchema = z.object({
  decision: z.enum(["APPROVE", "REJECT"]),
  reason: z
    .string()
    .trim()
    .min(1, "Bắt buộc nhập lý do duyệt hoặc từ chối.")
    .max(4000),
});
export function proposalBlocker(input: {
  claimIds: string[];
  verifiedClaimIds: string[];
  claimEvidence: Evidence[];
  evidence: Evidence;
  outcome: "GRANT" | "DENY";
  conflictResolution: string;
}) {
  if (
    !input.claimIds.length ||
    input.claimIds.some((id) => !input.verifiedClaimIds.includes(id))
  )
    return "Cần ghi nhận xác minh cho mọi lời khai trước khi đề xuất.";
  if (
    input.outcome === "GRANT" &&
    (input.evidence === "UNVERIFIED" ||
      input.claimEvidence.includes("UNVERIFIED"))
  )
    return "Không thể GRANT khi còn bằng chứng chưa xác minh.";
  if (
    (input.evidence === "CONFLICTED" ||
      input.claimEvidence.includes("CONFLICTED")) &&
    !input.conflictResolution.trim()
  )
    return "Ca mâu thuẫn cần ghi rõ điều khoản áp dụng và cách xử lý mâu thuẫn.";
  return null;
}
export const snapshotSchema = z.object({
  clauses: z.array(
    z.object({
      id: z.string(),
      code: z.string(),
      text: z.string(),
      version: z.string(),
    }),
  ),
  verificationIds: z.array(z.string()),
  evidenceStatus: z.enum(["VERIFIED", "UNVERIFIED", "CONFLICTED"]),
  conflictResolution: z.string(),
});
