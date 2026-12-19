import Link from "next/link";
import { redirect } from "next/navigation";
import { portalHome } from "../../domain/portals";
import { currentUser } from "../../server/auth/auth";
import { getMonitorMetrics } from "../../server/services/monitor";
import { MonitorDashboard } from "../../components/cases/monitor-dashboard";

export const dynamic = "force-dynamic";

export default async function MonitorPage() {
  const actor = await currentUser();
  if (!actor) redirect("/login");
  if (actor.role === "PARTICIPANT") redirect(portalHome(actor.role));

  let initial;
  try {
    initial = await getMonitorMetrics(actor);
  } catch {
    return (
      <main>
        <Link href={portalHome(actor.role)}>← Quay lại bảng điều khiển</Link>
        <h1 className="detail-title">Monitor Harness &amp; Thống kê BTC</h1>
        <section>
          <p className="notice">
            Chưa tải được dữ liệu thống kê. Kiểm tra kết nối cơ sở dữ liệu và
            tải lại trang.
          </p>
        </section>
      </main>
    );
  }

  return (
    <main>
      <Link href={portalHome(actor.role)}>← Quay lại bảng điều khiển</Link>
      <div className="page-heading">
        <div>
          <h1 className="detail-title">Monitor Harness &amp; Thống kê BTC</h1>
          <p className="muted">
            Theo dõi trực tiếp hiệu suất AI Harness, tỷ lệ duyệt, điều phối
            Discord/Email và gửi email tổng hợp định kỳ cho BTC.
          </p>
        </div>
      </div>
      <MonitorDashboard initial={initial} />
    </main>
  );
}
