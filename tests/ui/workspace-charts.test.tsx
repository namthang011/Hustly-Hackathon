import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));

import { BarChart, LineChart } from "../../src/components/charts/analytics-charts";
import { TrendingContestsPanel } from "../../src/components/cases/trending-contests-panel";
import { ParticipantWorkspace } from "../../src/components/cases/participant-workspace";
import { StaffWorkspace } from "../../src/components/cases/staff-workspace";
import {
  parseParticipantTab,
  parseStaffTab,
} from "../../src/domain/workspace-tabs";
import {
  clearTrendingCache,
  getTrendingContests,
} from "../../src/server/services/trending";
import { getContestsCatalog } from "../../src/server/services/contests";

describe("Biểu đồ SVG & Không gian làm việc theo Tab", () => {
  it("BarChart và LineChart render SVG gradient VNPT Blue–Cyan với đầy đủ nhãn", () => {
    const barHtml = renderToStaticMarkup(
      createElement(BarChart, {
        title: "Phân bổ ca",
        subtitle: "Tổng quan",
        data: [
          { label: "Đã trả lời AI", value: 12, hint: "60%" },
          { label: "Chờ xác minh", value: 5 },
        ],
        valueUnit: " ca",
      }),
    );
    expect(barHtml).toContain("<svg");
    expect(barHtml).toContain("#0e4bbd");
    expect(barHtml).toContain("#02aafa");
    expect(barHtml).toContain("12 ca");
    expect(barHtml).toContain("Đã trả lời AI");

    const lineHtml = renderToStaticMarkup(
      createElement(LineChart, {
        title: "Hiệu suất Harness",
        data: [
          { label: "Khả dụng AI", value: 95 },
          { label: "Chặn RBAC", value: 100 },
        ],
        valueUnit: "%",
      }),
    );
    expect(lineHtml).toContain("<svg");
    expect(lineHtml).toContain("#38e2f7");
    expect(lineHtml).toContain("95%");
    expect(lineHtml).toContain("100%");
  });

  it("Trending mock snapshot có ít nhất 8 cuộc thi và TrendingContestsPanel render Top 5/8/10 + đổi biểu đồ", async () => {
    clearTrendingCache();
    const snapshot = await getTrendingContests();
    expect(snapshot.items.length).toBeGreaterThanOrEqual(8);
    expect(snapshot.items.some((i) => i.name.includes("VIBE-CODING"))).toBe(
      true,
    );

    const html = renderToStaticMarkup(
      createElement(TrendingContestsPanel, {
        initialData: snapshot,
        role: "PARTICIPANT",
      }),
    );
    expect(html).toContain("Top 5");
    expect(html).toContain("Top 8");
    expect(html).toContain("Top 10");
    expect(html).toContain("Biểu đồ cột");
    expect(html).toContain("Biểu đồ đường");
    expect(html).toContain("<svg");
  });

  it("ParticipantWorkspace chỉ render đúng tab đang chọn (không xả dài toàn bộ section)", async () => {
    clearTrendingCache();
    const [catalog, trending] = await Promise.all([
      getContestsCatalog(),
      getTrendingContests(),
    ]);

    expect(parseParticipantTab("trending")).toBe("trending");
    expect(parseParticipantTab("unknown")).toBe("contests");

    const contestsHtml = renderToStaticMarkup(
      createElement(ParticipantWorkspace, {
        initialTab: "contests",
        contests: catalog.contests,
        catalogLabel: catalog.label,
        trending,
        discordChannels: [],
        cases: [],
        casesUnavailable: false,
      }),
    );
    expect(contestsHtml).toContain('id="contests"');
    expect(contestsHtml).not.toContain('id="trending"');
    expect(contestsHtml).not.toContain('id="discord-community"');

    const trendingHtml = renderToStaticMarkup(
      createElement(ParticipantWorkspace, {
        initialTab: "trending",
        contests: catalog.contests,
        catalogLabel: catalog.label,
        trending,
        discordChannels: [],
        cases: [],
        casesUnavailable: false,
      }),
    );
    expect(trendingHtml).toContain('id="trending"');
    expect(trendingHtml).not.toContain('id="contests"');
  });

  it("StaffWorkspace chỉ render đúng tab đang chọn và giữ nguyên KPI strip", async () => {
    clearTrendingCache();
    const [catalog, trending] = await Promise.all([
      getContestsCatalog(),
      getTrendingContests(),
    ]);

    expect(parseStaffTab("ai-cache")).toBe("ai-cache");
    expect(parseStaffTab("invalid")).toBe("cases");

    const casesHtml = renderToStaticMarkup(
      createElement(StaffWorkspace, {
        role: "OPERATOR",
        initialTab: "cases",
        failed: false,
        actionable: [],
        other: [],
        published: [],
        cacheEntries: [],
        cacheTotalHits: 4,
        cacheActiveEntries: 2,
        trending,
        contests: catalog.contests,
        catalogLabel: catalog.label,
      }),
    );
    expect(casesHtml).toContain('id="cases"');
    expect(casesHtml).not.toContain('id="ai-cache"');
    expect(casesHtml).not.toContain('id="trending"');

    const cacheHtml = renderToStaticMarkup(
      createElement(StaffWorkspace, {
        role: "OPERATOR",
        initialTab: "ai-cache",
        failed: false,
        actionable: [],
        other: [],
        published: [],
        cacheEntries: [],
        cacheTotalHits: 4,
        cacheActiveEntries: 2,
        trending,
        contests: catalog.contests,
        catalogLabel: catalog.label,
      }),
    );
    expect(cacheHtml).toContain('id="ai-cache"');
    expect(cacheHtml).not.toContain('id="cases"');
  });
});
