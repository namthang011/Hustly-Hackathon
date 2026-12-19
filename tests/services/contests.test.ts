import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import {
  findContestBySlug,
  getContestsCatalog,
} from "../../src/server/services/contests";
import { GET } from "../../src/app/api/contests/route";
import { ContestShowcase } from "../../src/components/cases/contest-showcase";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Danh mục cuộc thi tham chiếu cho 3 portal", () => {
  it("mọi cuộc thi đều trỏ thẳng tới trang /competition/<uuid>/pool trên hustlyspace.com và có đủ câu FAQ + ngoại lệ", async () => {
    const catalog = await getContestsCatalog();
    expect(catalog.fetchedLive).toBe(false);
    expect(catalog.contests.length).toBeGreaterThanOrEqual(4);
    for (const contest of catalog.contests) {
      expect(contest.sourceUrl).toMatch(
        /^https:\/\/www\.hustlyspace\.com\/competition\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/pool$/,
      );
      expect(contest.imageUrl.length).toBeGreaterThan(5);
      expect(contest.faqQuestion.length).toBeGreaterThanOrEqual(10);
      expect(contest.sampleQuestion.length).toBeGreaterThanOrEqual(10);
    }

    const found = await findContestBySlug("vietnam-ai-innovation-2026");
    expect(found?.name).toContain("VIETNAM AI INNOVATION");
    expect(await findContestBySlug("nonexistent")).toBeNull();
  });

  it("endpoint GET /api/contests trả 200 và fallback an toàn khi CONTESTS_FEED_URL lỗi", async () => {
    vi.stubEnv("CONTESTS_FEED_URL", "https://unreachable.invalid/contests.json");
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network down"));

    const response = await GET();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.fetchedLive).toBe(false);
    expect(body.contests.length).toBeGreaterThanOrEqual(4);
  });

  it("ContestShowcase hiển thị link trực tiếp tới trang cuộc thi và nút đúng từng vai trò", async () => {
    const { contests, label } = await getContestsCatalog();

    const participantHtml = renderToStaticMarkup(
      createElement(ContestShowcase, { contests, label, role: "PARTICIPANT" }),
    );
    expect(participantHtml).toContain("Chat AI support");
    expect(participantHtml).toContain(
      "https://www.hustlyspace.com/competition/dfb412c1-ec5a-4fa9-a50f-fb537e3d22ce/pool",
    );
    expect(participantHtml).toContain("Xem trang cuộc thi");
    expect(participantHtml).toContain("<img");

    const operatorHtml = renderToStaticMarkup(
      createElement(ContestShowcase, { contests, label, role: "OPERATOR" }),
    );
    expect(operatorHtml).toContain("Tạo cuộc thi (Agent)");

    const approverHtml = renderToStaticMarkup(
      createElement(ContestShowcase, { contests, label, role: "APPROVER" }),
    );
    expect(approverHtml).toContain("Xem quyết định");
  });
});
