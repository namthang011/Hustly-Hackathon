import type { Role } from "./authority";

export const caseSteps = {
  PARTICIPANT: [
    { key: "tracking", label: "Theo dõi xử lý" },
    { key: "result", label: "Xem quyết định" },
  ],
  OPERATOR: [
    { key: "evidence", label: "Xác minh bằng chứng" },
    { key: "proposal", label: "Soạn đề xuất" },
    { key: "review", label: "Trạng thái duyệt" },
    { key: "publication", label: "Kết quả phát hành" },
  ],
  APPROVER: [
    { key: "evidence", label: "Xem hồ sơ" },
    { key: "review", label: "Duyệt / Từ chối" },
    { key: "publication", label: "Phát hành" },
    { key: "delivery", label: "Discord và revision" },
  ],
} satisfies Record<Role, { key: string; label: string }[]>;

export function defaultCaseStep(role: Role, status: string) {
  if (role === "PARTICIPANT") return status === "PUBLISHED" || status === "ANSWERED" ? "result" : "tracking";
  if (status === "PUBLISHED") return role === "APPROVER" ? "delivery" : "publication";
  if (status === "APPROVED") return "publication";
  if (status === "PENDING_APPROVAL") return "review";
  return "evidence";
}
