import { Icon } from "../layout/icon";
import { requirePortal } from "../../server/auth/auth";
import { listCases, listPublishedCases } from "../../server/services/cases";
import type { CaseRow } from "./case-list";
import { RefreshButton } from "../layout/refresh-button";
import { StaffCaseFilter } from "./staff-case-filter";
export async function StaffDashboard({
  role,
}: {
  role: "OPERATOR" | "APPROVER";
}) {
  const actor = await requirePortal(role);
  let items: CaseRow[] = [];
  let published: CaseRow[] = [];
  let failed = false;
  try {
    [items, published] = await Promise.all([
      listCases(actor, true),
      listPublishedCases(actor),
    ]);
  } catch {
    failed = true;
  }
  const actionable = items.filter((c) =>
    role === "OPERATOR"
      ? c.status === "PENDING_VERIFICATION"
      : c.status === "PENDING_APPROVAL" || c.status === "APPROVED",
  );
  const other = items.filter((c) => !actionable.includes(c));
  return (
    <main>
      <div className="page-heading">
        <div>
          <h1 className="detail-title">
            {role === "OPERATOR"
              ? "Xác minh và đề xuất"
              : "Phê duyệt và phát hành"}
          </h1>
        </div>
      </div>
      {!failed && (
        <div
          className="stats-strip"
          aria-label="Số ca trong danh sách hiện tại"
        >
          <div className="stat-card">
            <span className="stat-label">
              <Icon name="message" size={16} />
              Cần bạn xử lý
            </span>
            <strong className="stat-value">{actionable.length}</strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">
              <Icon name="history" size={16} />
              Đang ở bước khác
            </span>
            <strong className="stat-value">{other.length}</strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">
              <Icon name="check" size={16} />
              Đã công bố
            </span>
            <strong className="stat-value">{published.length}</strong>
          </div>
        </div>
      )}
      {failed ? (
        <section id="cases">
          <div className="section-title">
            <h2>Cần bạn xử lý</h2>
          </div>
          <p className="notice">Chưa tải được hàng chờ. Vui lòng thử lại.</p>
          <RefreshButton />
        </section>
      ) : (
        <StaffCaseFilter
          actionable={actionable}
          other={other}
          published={published}
          role={role}
        />
      )}
    </main>
  );
}
