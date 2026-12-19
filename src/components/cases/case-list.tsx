import { Icon } from "../layout/icon";
import type { Role } from "../../domain/authority";
import { portalCase } from "../../domain/portals";
import Link from "next/link";
export type CaseRow = {
  id: string;
  question: string;
  status: string;
  evidenceStatus: string;
  category: string;
  createdAt: Date;
};
export const statusLabels: Record<string, string> = {
  NEW: "Mới tiếp nhận",
  ANSWERED: "AI đã trả lời",
  PENDING_VERIFICATION: "Chờ xác minh",
  PENDING_APPROVAL: "Chờ phê duyệt",
  APPROVED: "Đã duyệt",
  PUBLISHED: "Đã công bố",
};
export function CaseList({ items, role }: { items: CaseRow[]; role: Role }) {
  return items.length ? (
    <div className="case-list">
      {items.map((c) => (
        <Link className="case-card" href={portalCase(role, c.id)} key={c.id}>
          <span className="case-avatar">
            <Icon name="message" size={18} />
          </span>
          <div className="case-card-content">
            <div className="badges">
              <span className="badge">
                {statusLabels[c.status] ?? c.status}
              </span>
              <span className={`badge ${c.evidenceStatus.toLowerCase()}`}>
                {c.evidenceStatus}
              </span>
              <span>{c.category}</span>
            </div>
            <h3>{c.question}</h3>
            <p className="muted">
              {new Intl.DateTimeFormat("vi-VN", {
                dateStyle: "short",
                timeStyle: "short",
                timeZone: "Asia/Bangkok",
              }).format(c.createdAt)}{" "}
              · Mở chi tiết →
            </p>
          </div>
          <span className="case-arrow">
            <Icon name="arrow" size={18} />
          </span>
        </Link>
      ))}
    </div>
  ) : (
    <div className="empty">
      <Icon name="file" size={26} />
      <span>Chưa có ca nào trong danh sách.</span>
    </div>
  );
}
