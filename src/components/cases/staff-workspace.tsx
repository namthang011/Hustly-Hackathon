"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { DemoContest } from "../../domain/contests";
import type { TrendingSnapshot } from "../../server/services/trending";
import type { CaseRow } from "./case-list";
import { ContestShowcase } from "./contest-showcase";
import { StaffCaseFilter } from "./staff-case-filter";
import { TrendingContestsPanel } from "./trending-contests-panel";
import {
  KnowledgeCacheManager,
  type CacheItem,
} from "../workflow/knowledge-cache-manager";
import { RefreshButton } from "../layout/refresh-button";
import { Icon, type IconName } from "../layout/icon";
import type { StaffTab } from "../../domain/workspace-tabs";

export function StaffWorkspace({
  role,
  initialTab,
  failed,
  actionable,
  other,
  published,
  cacheEntries,
  cacheTotalHits,
  cacheActiveEntries,
  trending,
  contests,
  catalogLabel,
}: {
  role: "OPERATOR" | "APPROVER";
  initialTab: StaffTab;
  failed: boolean;
  actionable: CaseRow[];
  other: CaseRow[];
  published: CaseRow[];
  cacheEntries: CacheItem[];
  cacheTotalHits: number;
  cacheActiveEntries: number;
  trending: TrendingSnapshot;
  contests: DemoContest[];
  catalogLabel: string;
}) {
  const router = useRouter();
  const [override, setOverride] = useState<{
    from: StaffTab;
    tab: StaffTab;
  } | null>(null);
  const homePath = role === "OPERATOR" ? "/operator" : "/approver";

  const activeTab =
    override && override.from === initialTab ? override.tab : initialTab;

  function handleSelectTab(nextTab: StaffTab) {
    setOverride({ from: initialTab, tab: nextTab });
    router.replace(`${homePath}?tab=${nextTab}`, { scroll: false });
  }

  const tabs: {
    id: StaffTab;
    label: string;
    icon: IconName;
    count: number;
  }[] = [
    {
      id: "cases",
      label: "Cần BTC phản hồi",
      icon: "message",
      count: actionable.length,
    },
    {
      id: "ai-cache",
      label: "Bộ nhớ AI Cache",
      icon: "robot",
      count: cacheEntries.length,
    },
    {
      id: "trending",
      label: "Cuộc thi đang nổi (Top 5–10)",
      icon: "file",
      count: trending.items.length,
    },
    {
      id: "contests",
      label: "Cuộc thi đang vận hành",
      icon: "grid",
      count: contests.length,
    },
  ];

  return (
    <div className="workspace-stack">
      {!failed && (
        <div
          className="stats-strip"
          aria-label="Thống kê vận hành BTC hiện tại"
        >
          <div className="stat-card">
            <span className="stat-label">
              <Icon name="message" size={16} />
              Cần BTC phản hồi
            </span>
            <strong className="stat-value">{actionable.length}</strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">
              <Icon name="robot" size={16} />
              AI Cache tự trả lời
            </span>
            <strong className="stat-value">{cacheTotalHits}</strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">
              <Icon name="check" size={16} />
              Mục tri thức Cache
            </span>
            <strong className="stat-value">{cacheActiveEntries}</strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">
              <Icon name="history" size={16} />
              Đã công bố
            </span>
            <strong className="stat-value">{published.length}</strong>
          </div>
        </div>
      )}

      <div
        className="workspace-tabs"
        role="tablist"
        aria-label="Khu vực làm việc Ban Tổ Chức"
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
            <span className="workspace-tab-count">{tab.count}</span>
          </button>
        ))}
      </div>

      <div className="workspace-panel" role="tabpanel">
        {activeTab === "cases" &&
          (failed ? (
            <section id="cases">
              <div className="section-title">
                <h2>Cần bạn xử lý</h2>
              </div>
              <p className="notice">
                Chưa tải được hàng chờ. Vui lòng thử lại.
              </p>
              <RefreshButton />
            </section>
          ) : (
            <StaffCaseFilter
              actionable={actionable}
              other={other}
              published={published}
              role={role}
            />
          ))}

        {activeTab === "ai-cache" && (
          <KnowledgeCacheManager
            initialEntries={cacheEntries}
            totalHits={cacheTotalHits}
          />
        )}

        {activeTab === "trending" && (
          <TrendingContestsPanel initialData={trending} role={role} />
        )}

        {activeTab === "contests" && (
          <ContestShowcase
            contests={contests}
            label={catalogLabel}
            role={role}
          />
        )}
      </div>
    </div>
  );
}
