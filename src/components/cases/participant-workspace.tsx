"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { DemoContest } from "../../domain/contests";
import type { SafeDiscordChannel } from "../../server/services/discord-channels";
import type { TrendingSnapshot } from "../../server/services/trending";
import { CaseList, type CaseRow } from "./case-list";
import { ContestShowcase } from "./contest-showcase";
import { DiscordCommunityCard } from "./discord-community-card";
import { TrendingContestsPanel } from "./trending-contests-panel";
import { Icon, type IconName } from "../layout/icon";
import type { ParticipantTab } from "../../domain/workspace-tabs";

export function ParticipantWorkspace({
  initialTab,
  contests,
  catalogLabel,
  trending,
  discordChannels,
  cases,
  casesUnavailable,
}: {
  initialTab: ParticipantTab;
  contests: DemoContest[];
  catalogLabel: string;
  trending: TrendingSnapshot;
  discordChannels: SafeDiscordChannel[];
  cases: CaseRow[];
  casesUnavailable: boolean;
}) {
  const router = useRouter();
  const [override, setOverride] = useState<{
    from: ParticipantTab;
    tab: ParticipantTab;
  } | null>(null);

  const activeTab =
    override && override.from === initialTab ? override.tab : initialTab;

  function handleSelectTab(nextTab: ParticipantTab) {
    setOverride({ from: initialTab, tab: nextTab });
    router.replace(`/participant?tab=${nextTab}`, { scroll: false });
  }

  const tabs: {
    id: ParticipantTab;
    label: string;
    icon: IconName;
    count?: number;
  }[] = [
    {
      id: "contests",
      label: "Khám phá cuộc thi",
      icon: "grid",
      count: contests.length,
    },
    {
      id: "trending",
      label: "Cuộc thi đang nổi (Top 5–10)",
      icon: "check",
      count: trending.items.length,
    },
    {
      id: "discord",
      label: "Kênh Discord cộng đồng",
      icon: "message",
      count: discordChannels.length,
    },
    {
      id: "history",
      label: "Lịch sử câu hỏi",
      icon: "history",
      count: casesUnavailable ? undefined : cases.length,
    },
  ];

  return (
    <div className="workspace-stack">
      <div
        className="workspace-tabs"
        role="tablist"
        aria-label="Khu vực thí sinh"
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`workspace-tab ${activeTab === tab.id ? "is-active" : ""}`}
            onClick={() => handleSelectTab(tab.id)}
          >
            <Icon name={tab.icon} size={16} />
            <span>{tab.label}</span>
            {typeof tab.count === "number" && (
              <span className="workspace-tab-count">{tab.count}</span>
            )}
          </button>
        ))}
      </div>

      <div className="workspace-panel" role="tabpanel">
        {activeTab === "contests" && (
          <ContestShowcase
            contests={contests}
            label={catalogLabel}
            role="PARTICIPANT"
          />
        )}

        {activeTab === "trending" && (
          <TrendingContestsPanel initialData={trending} role="PARTICIPANT" />
        )}

        {activeTab === "discord" &&
          (discordChannels.length > 0 ? (
            <DiscordCommunityCard channels={discordChannels} />
          ) : (
            <section id="discord-community">
              <div className="section-title">
                <h2>Kênh Discord cộng đồng</h2>
              </div>
              <div className="empty">
                <Icon name="message" size={26} />
                <span>Hiện chưa có kênh Discord cộng đồng nào đang mở.</span>
              </div>
            </section>
          ))}

        {activeTab === "history" && (
          <section id="history">
            <div className="section-title">
              <div>
                <h2>Lịch sử câu hỏi đã gửi</h2>
                <p className="muted">
                  Theo dõi các câu hỏi AI đã trả lời tự động hoặc đang chờ Ban
                  Tổ Chức xác minh chính thức.
                </p>
              </div>
              <Link className="button small-button" href="/participant/new">
                Đặt câu hỏi mới →
              </Link>
            </div>
            {casesUnavailable ? (
              <p className="notice">
                Chưa tải được lịch sử câu hỏi lúc này. Vui lòng thử lại sau.
              </p>
            ) : cases.length > 0 ? (
              <CaseList items={cases} role="PARTICIPANT" />
            ) : (
              <div className="empty">
                <Icon name="file" size={26} />
                <span>
                  Bạn chưa gửi câu hỏi nào. Hãy mở AI support để được giải đáp
                  ngay!
                </span>
                <Link className="button small-button" href="/participant/new">
                  Chat AI support →
                </Link>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
