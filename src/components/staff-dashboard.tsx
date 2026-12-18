import { Icon } from "./icon";
import Link from "next/link";
import { requirePortal } from "../server/auth";
import { listCases, listPublishedCases } from "../server/cases";
import { portalHome } from "../domain/portals";
import { CaseList, type CaseRow } from "./case-list";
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
      <section id="cases">
        <div className="section-title">
          <h2>Cần bạn xử lý</h2>
          {!failed && <span className="badge">{actionable.length} ca</span>}
        </div>
        {failed ? (
          <p className="notice">Chưa tải được hàng chờ. Vui lòng thử lại.</p>
        ) : (
          <CaseList items={actionable} role={role} />
        )}
        <Link className="button secondary" href={portalHome(role)}>
          Tải lại hàng chờ
        </Link>
      </section>
      {!failed && (
        <>
          <section>
            <h2>Đang ở bước khác</h2>
            <CaseList items={other} role={role} />
          </section>
          <section id="published">
            <div className="section-title">
              <h2>Ca đã công bố</h2>
              <span className="badge">{published.length} ca</span>
            </div>
            <CaseList items={published} role={role} />
          </section>
        </>
      )}
    </main>
  );
}
