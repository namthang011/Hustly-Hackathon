import Link from "next/link";
import { requirePortal } from "../../server/auth/auth";
import { listCases, listPublishedCases } from "../../server/services/cases";
import { getContestsCatalog } from "../../server/services/contests";
import { getTrendingContests } from "../../server/services/trending";
import { listKnowledgeCache } from "../../server/services/knowledge-cache";
import { listDiscordChannels } from "../../server/services/discord-channels";
import type { CaseRow } from "./case-list";
import { parseStaffTab } from "../../domain/workspace-tabs";
import { StaffWorkspace } from "./staff-workspace";

export async function StaffDashboard({
  role,
  initialTab,
}: {
  role: "OPERATOR" | "APPROVER";
  initialTab?: string | string[];
}) {
  const actor = await requirePortal(role);
  const resolvedTab = parseStaffTab(initialTab);
  const [catalog, trending, discordChannels] = await Promise.all([
    getContestsCatalog(),
    getTrendingContests(),
    listDiscordChannels({ includeInactive: true }),
  ]);
  let items: CaseRow[] = [];
  let published: CaseRow[] = [];
  let cacheData: Awaited<ReturnType<typeof listKnowledgeCache>> = {
    entries: [],
    summary: { totalEntries: 0, activeEntries: 0, totalHits: 0 },
  };
  let failed = false;
  try {
    [items, published, cacheData] = await Promise.all([
      listCases(actor, true),
      listPublishedCases(actor),
      listKnowledgeCache().catch(() => ({
        entries: [],
        summary: { totalEntries: 0, activeEntries: 0, totalHits: 0 },
      })),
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
              ? "Điều phối phản hồi AI & BTC"
              : "Giám sát phản hồi & Phê duyệt BTC"}
          </h1>
          <p className="muted">
            Xem câu hỏi AI chưa trả lời được, sửa phản hồi trực tiếp và lưu vào
            AI Cache để tự động trả lời thí sinh lần sau.
          </p>
        </div>
        <div className="inline-actions">
          <Link className="button small-button" href="/operator/create-contest">
            + Tạo cuộc thi (Agent)
          </Link>
          <Link className="button secondary small-button" href="/operator/discord">
            Quản lý Discord ({discordChannels.length})
          </Link>
          <Link className="button secondary small-button" href="/monitor">
            Monitor Harness →
          </Link>
        </div>
      </div>

      <StaffWorkspace
        role={role}
        initialTab={resolvedTab}
        failed={failed}
        actionable={actionable}
        other={other}
        published={published}
        cacheEntries={cacheData.entries}
        cacheTotalHits={cacheData.summary.totalHits}
        cacheActiveEntries={cacheData.summary.activeEntries}
        trending={trending}
        contests={catalog.contests}
        catalogLabel={catalog.label}
      />
    </main>
  );
}
