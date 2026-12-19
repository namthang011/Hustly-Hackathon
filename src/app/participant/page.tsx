import { requirePortal } from "../../server/auth/auth";
import { listCases } from "../../server/services/cases";
import Link from "next/link";
import { CaseList, type CaseRow } from "../../components/cases/case-list";
export default async function Participant() {
  const actor = await requirePortal("PARTICIPANT");
  let items: CaseRow[] = [];
  let unavailable = false;
  try {
    items = await listCases(actor);
  } catch {
    unavailable = true;
  }
  return (
    <main>
      <div className="page-heading">
        <div>
          <h1 className="detail-title">Câu hỏi của bạn</h1>
        </div>
      </div>
      <p><Link className="button" href="/participant/new">Gửi câu hỏi mới →</Link></p>
      <div>
        <section id="cases">
          <div className="section-title">
            <h2>Ca của bạn</h2>
            {!unavailable && <span className="badge">{items.length} ca</span>}
          </div>
          {unavailable ? (
            <p className="notice">
              Chưa tải được dữ liệu. Vui lòng kiểm tra kết nối và thử lại.
            </p>
          ) : (
            <CaseList items={items} role="PARTICIPANT" />
          )}
        </section>
      </div>
    </main>
  );
}
