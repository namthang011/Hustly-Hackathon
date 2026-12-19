import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "../../../server/auth/auth";
import { listOrchestratedOverview } from "../../../server/services/contest-orchestrator";
import { ContestLaunchAgent } from "../../../components/workflow/contest-launch-agent";
import { portalHome } from "../../../domain/portals";

export default async function OperatorCreateContestPage() {
  const actor = await currentUser();
  if (!actor) redirect("/operator/login");
  if (actor.role !== "OPERATOR" && actor.role !== "APPROVER") {
    redirect(portalHome(actor.role));
  }

  const overview = await listOrchestratedOverview();

  return (
    <main>
      <div className="page-heading">
        <div>
          <Link href={portalHome(actor.role)}>← Quay lại bảng điều khiển</Link>
          <h1 className="detail-title">
            Agent Tạo &amp; Điều Phối Cuộc Thi (BTC Launch Studio)
          </h1>
          <p className="muted">
            Nhập mô tả sơ bộ → AI mở rộng thể lệ, giới hạn &amp; kênh Discord →
            Một chạm để Agent lưu cuộc thi, nạp luật cho AI hỗ trợ, mở kênh
            Discord, thêm Gmail BTC vào Ban tổ chức và gửi email tới thí sinh.
          </p>
        </div>
      </div>
      <ContestLaunchAgent
        initialContests={overview.contests}
        initialOrganizers={overview.organizers}
        participantDbCount={overview.participantDbCount}
        mockInboxConfigured={overview.mockInboxConfigured}
      />
    </main>
  );
}
