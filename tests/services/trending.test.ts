import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearTrendingCache,
  getTrendingContests,
} from "../../src/server/services/trending";

const mocks = vi.hoisted(() => ({ currentUser: vi.fn() }));
vi.mock("../../src/server/auth/auth", () => ({ currentUser: mocks.currentUser }));

import { GET, POST } from "../../src/app/api/contests/trending/route";

function sameOriginPost() {
  return new Request("http://localhost/api/contests/trending", {
    method: "POST",
    headers: { origin: "http://localhost" },
  });
}

beforeEach(() => {
  clearTrendingCache();
  vi.resetAllMocks();
});

describe("Bảng thống kê cuộc thi đang nổi (crawl & cache 3 giờ)", () => {
  it("trả về snapshot xếp hạng theo lượt đăng ký và cache lại giữa các lần gọi", async () => {
    const first = await getTrendingContests();
    expect(first.dataSource).toBe("MOCK_SNAPSHOT");
    expect(first.refreshIntervalHours).toBe(3);
    expect(first.items.length).toBeGreaterThanOrEqual(4);
    expect(first.items[0].rank).toBe(1);
    expect(first.items[0].hotScore).toBeGreaterThanOrEqual(first.items[1].hotScore);
    expect(first.items[0].poolUrl).toMatch(
      /^https:\/\/www\.hustlyspace\.com\/competition\/[0-9a-f-]{36}\/pool$/,
    );

    const second = await getTrendingContests();
    expect(second.lastSyncedAt).toBe(first.lastSyncedAt);
  });

  it("GET /api/contests/trending mở cho cả thí sinh và BTC", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items.length).toBeGreaterThanOrEqual(4);
  });

  it("POST /api/contests/trending chặn ẩn danh (401) và Thí sinh (403), cho phép BTC (200)", async () => {
    mocks.currentUser.mockResolvedValueOnce(null);
    const r401 = await POST(sameOriginPost());
    expect(r401.status).toBe(401);

    mocks.currentUser.mockResolvedValueOnce({
      id: "10000000-0000-4000-8000-000000000001",
      role: "PARTICIPANT",
      name: "Thí sinh",
    });
    const r403 = await POST(sameOriginPost());
    expect(r403.status).toBe(403);

    mocks.currentUser.mockResolvedValueOnce({
      id: "10000000-0000-4000-8000-000000000002",
      role: "OPERATOR",
      name: "BTC Operator",
    });
    const r200 = await POST(sameOriginPost());
    expect(r200.status).toBe(200);
  });
});
