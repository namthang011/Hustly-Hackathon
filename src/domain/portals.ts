import type { Role } from "./authority";
export const portals: Record<
  Role,
  { path: string; label: string; description: string; username: string }
> = {
  PARTICIPANT: {
    path: "/participant",
    label: "Thí sinh",
    description: "Gửi câu hỏi và theo dõi ca của bạn",
    username: "participant",
  },
  OPERATOR: {
    path: "/operator",
    label: "Ban tổ chức (BTC)",
    description:
      "Phản hồi AI, lưu bộ nhớ Cache, tạo cuộc thi bằng Agent, kênh Discord & thống kê",
    username: "operator",
  },
  APPROVER: {
    path: "/approver",
    label: "BTC Approver",
    description: "Duyệt đề xuất, phát hành và theo dõi thông báo",
    username: "approver",
  },
};
export const visibleLoginRoles: Role[] = ["PARTICIPANT", "OPERATOR"];
export function portalHome(role: Role) {
  return portals[role].path;
}
export function portalCase(role: Role, id: string) {
  return `${portalHome(role)}/cases/${encodeURIComponent(id)}`;
}
