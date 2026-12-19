import Link from "next/link";
import { requirePortal } from "../../server/auth/auth";
import { listCases } from "../../server/services/cases";
import { getContestsCatalog } from "../../server/services/contests";
import { getTrendingContests } from "../../server/services/trending";
import { listDiscordChannels } from "../../server/services/discord-channels";
import type { CaseRow } from "../../components/cases/case-list";
import { parseParticipantTab } from "../../domain/workspace-tabs";
import { ParticipantWorkspace } from "../../components/cases/participant-workspace";

export default async function Participant({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const [actor, sp] = await Promise.all([
    requirePortal("PARTICIPANT"),
    searchParams,
  ]);
  const initialTab = parseParticipantTab(sp?.tab);

  const [catalog, trending, discordChannels] = await Promise.all([
    getContestsCatalog(),
    getTrendingContests(),
    listDiscordChannels({ includeInactive: false }),
  ]);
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
          <h1 className="detail-title">Không gian thí sinh</h1>
          <p className="muted">
            Khám phá cuộc thi đang nổi trên hustly.space, chat trực tiếp với AI
            support và tham gia kênh Discord cộng đồng.
          </p>
        </div>
        <Link className="button" href="/participant/new">
          Chat AI support →
        </Link>
      </div>
      <ParticipantWorkspace
        initialTab={initialTab}
        contests={catalog.contests}
        catalogLabel={catalog.label}
        trending={trending}
        discordChannels={discordChannels}
        cases={items}
        casesUnavailable={unavailable}
      />
    </main>
  );
}
