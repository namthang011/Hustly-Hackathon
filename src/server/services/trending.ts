import { getContestsCatalog } from "./contests";

export type TrendingContest = {
  rank: number;
  id: string;
  slug: string;
  name: string;
  category: string;
  status: string;
  registrations: number;
  views: number;
  trendDeltaPct: number;
  hotScore: number;
  poolUrl: string;
  imageUrl: string;
  isMockMetric: boolean;
};

export type TrendingSnapshot = {
  dataSource: "LIVE_CRAWL" | "MOCK_SNAPSHOT";
  sourceLabel: string;
  refreshIntervalHours: number;
  lastSyncedAt: string;
  nextSyncAt: string;
  totalCompetitionsScanned: number;
  totalRegistrations: number;
  totalViews: number;
  items: TrendingContest[];
};

const DEFAULT_REFRESH_HOURS = 3;
const HUSTLY_PUBLIC_API =
  "https://api.backend.hustlyspace.com/api/v1/competitions";

const TEST_NAME_PATTERN = /^(test|testing|ht test|xyz|abc|demo|cuộc thi ăn bánh|mega cooking)/i;

type GlobalTrendingCache = {
  snapshot?: TrendingSnapshot;
  expiresAt?: number;
};

const globalStore = globalThis as unknown as {
  __hustlyTrendingCache?: GlobalTrendingCache;
};

function getCacheStore(): GlobalTrendingCache {
  if (!globalStore.__hustlyTrendingCache) {
    globalStore.__hustlyTrendingCache = {};
  }
  return globalStore.__hustlyTrendingCache;
}

export function clearTrendingCache() {
  globalStore.__hustlyTrendingCache = {};
}

function getRefreshHours(): number {
  const raw = Number(process.env.TRENDING_CACHE_TTL_HOURS ?? DEFAULT_REFRESH_HOURS);
  if (!Number.isFinite(raw) || raw < 1 || raw > 24) return DEFAULT_REFRESH_HOURS;
  return Math.round(raw);
}

function safeImageUrl(raw: string | null | undefined, fallback: string): string {
  if (!raw || typeof raw !== "string") return fallback;
  if (raw.includes("storage.googleapis.com/hustly_bucket")) return fallback;
  if (raw.startsWith("https://files.hustlyspace.com/")) return raw;
  return fallback;
}

async function buildMockSnapshot(now: Date, refreshHours: number): Promise<TrendingSnapshot> {
  const catalog = await getContestsCatalog();
  const mockMetrics: Record<
    string,
    { registrations: number; views: number; trendDeltaPct: number }
  > = {
    "vietnam-ai-innovation-2026": {
      registrations: 1684,
      views: 14820,
      trendDeltaPct: 38,
    },
    "fire-business-case-2026": {
      registrations: 942,
      views: 8740,
      trendDeltaPct: 24,
    },
    "seee-iec-game-challenge-2026": {
      registrations: 618,
      views: 5930,
      trendDeltaPct: 19,
    },
    "vimcc-2026": {
      registrations: 524,
      views: 4860,
      trendDeltaPct: 14,
    },
  };

  const extraRealContests: Array<{
    id: string;
    slug: string;
    name: string;
    category: string;
    status: string;
    registrations: number;
    views: number;
    trendDeltaPct: number;
    poolUrl: string;
    imageUrl: string;
  }> = [
    {
      id: "a18bc7d3-207c-4f6e-9013-8bb37c865a5c",
      slug: "vibe-coding-2026",
      name: "VIBE-CODING 2026",
      category: "Hackathon · AI Coding",
      status: "Đang mở",
      registrations: 486,
      views: 4410,
      trendDeltaPct: 31,
      poolUrl:
        "https://www.hustlyspace.com/competition/a18bc7d3-207c-4f6e-9013-8bb37c865a5c/pool",
      imageUrl: "/images/vietnam-ai-cover.svg",
    },
    {
      id: "9a2852c8-a876-4a7d-aa47-3ce5f9a909fe",
      slug: "mit-50k-vietnam-entrepreneurship",
      name: "MIT $50K Vietnam Entrepreneurship Competition",
      category: "Entrepreneurship · Startup",
      status: "Đang mở",
      registrations: 412,
      views: 3920,
      trendDeltaPct: 22,
      poolUrl:
        "https://www.hustlyspace.com/competition/9a2852c8-a876-4a7d-aa47-3ce5f9a909fe/pool",
      imageUrl: "/images/vietnam-ai-cover.svg",
    },
    {
      id: "0dcc2ae0-ec86-4074-864f-b8c9d8ee1663",
      slug: "acsl-2026-2027",
      name: "American Computer Science League (ACSL) 2026–2027",
      category: "Computer Science · Olympiad",
      status: "Đang mở",
      registrations: 358,
      views: 3480,
      trendDeltaPct: 17,
      poolUrl:
        "https://www.hustlyspace.com/competition/0dcc2ae0-ec86-4074-864f-b8c9d8ee1663/pool",
      imageUrl: "/images/vietnam-ai-cover.svg",
    },
    {
      id: "263d26bb-57c9-4bc6-a513-e5c4ae5d0e20",
      slug: "the-diamond-challenge-2026-2027",
      name: "The Diamond Challenge 2026–2027",
      category: "Business · Innovation",
      status: "Đang mở",
      registrations: 295,
      views: 2890,
      trendDeltaPct: 15,
      poolUrl:
        "https://www.hustlyspace.com/competition/263d26bb-57c9-4bc6-a513-e5c4ae5d0e20/pool",
      imageUrl: "/images/vietnam-ai-cover.svg",
    },
  ];

  const catalogItems: TrendingContest[] = catalog.contests.map((contest, idx) => {
    const m = mockMetrics[contest.slug] ?? {
      registrations: Math.max(120, 450 - idx * 60),
      views: Math.max(1100, 3800 - idx * 500),
      trendDeltaPct: 12,
    };
    return {
      rank: 0,
      id: contest.slug,
      slug: contest.slug,
      name: contest.name,
      category: contest.category,
      status: contest.status,
      registrations: m.registrations,
      views: m.views,
      trendDeltaPct: m.trendDeltaPct,
      hotScore: m.registrations * 10 + Math.round(m.views / 5),
      poolUrl: contest.sourceUrl,
      imageUrl: contest.imageUrl,
      isMockMetric: true,
    };
  });

  const existingSlugs = new Set(catalogItems.map((i) => i.slug));
  const extraItems: TrendingContest[] = extraRealContests
    .filter((c) => !existingSlugs.has(c.slug))
    .map((c) => ({
      rank: 0,
      id: c.id,
      slug: c.slug,
      name: c.name,
      category: c.category,
      status: c.status,
      registrations: c.registrations,
      views: c.views,
      trendDeltaPct: c.trendDeltaPct,
      hotScore: c.registrations * 10 + Math.round(c.views / 5),
      poolUrl: c.poolUrl,
      imageUrl: c.imageUrl,
      isMockMetric: true,
    }));

  const items: TrendingContest[] = [...catalogItems, ...extraItems]
    .sort((a, b) => b.hotScore - a.hotScore)
    .map((item, idx) => ({ ...item, rank: idx + 1 }));

  const nextSync = new Date(now.getTime() + refreshHours * 60 * 60 * 1000);
  return {
    dataSource: "MOCK_SNAPSHOT",
    sourceLabel: `Snapshot giả lập (mock crawl · làm mới tự động mỗi ${refreshHours} giờ)`,
    refreshIntervalHours: refreshHours,
    lastSyncedAt: now.toISOString(),
    nextSyncAt: nextSync.toISOString(),
    totalCompetitionsScanned: items.length,
    totalRegistrations: items.reduce((sum, i) => sum + i.registrations, 0),
    totalViews: items.reduce((sum, i) => sum + i.views, 0),
    items,
  };
}

type RawCompetition = {
  id?: string;
  slug?: string;
  name?: string;
  type?: string;
  status?: string;
  totalParticipants?: number;
  viewCount?: number;
  coverImgLink?: string | null;
  previewImgLink?: string | null;
};

async function fetchLiveHustlyTrending(
  now: Date,
  refreshHours: number,
): Promise<TrendingSnapshot | null> {
  if (
    process.env.NODE_ENV === "test" ||
    process.env.TRENDING_CRAWL_ENABLED === "false"
  ) {
    return null;
  }

  const allItems: RawCompetition[] = [];
  for (const offset of [0, 1, 2]) {
    const res = await fetch(`${HUSTLY_PUBLIC_API}?limit=100&offset=${offset}`, {
      signal: AbortSignal.timeout(4000),
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: { items?: RawCompetition[] };
    };
    const items = json?.data?.items ?? [];
    allItems.push(...items);
    if (items.length < 100) break;
  }

  const valid = allItems.filter(
    (item) =>
      typeof item.id === "string" &&
      typeof item.name === "string" &&
      item.name.trim().length >= 4 &&
      !TEST_NAME_PATTERN.test(item.name.trim()),
  );

  if (valid.length === 0) return null;

  const ranked = valid
    .map((item) => {
      const registrations = Math.max(0, Number(item.totalParticipants ?? 0));
      const views = Math.max(0, Number(item.viewCount ?? 0));
      const hotScore = registrations * 10 + Math.round(views / 5);
      // Deterministic proxy delta based on registration-to-view engagement ratio
      const engagementRatio = views > 0 ? Math.min(48, Math.round((registrations / views) * 180) + 6) : 8;
      return {
        rank: 0,
        id: item.id as string,
        slug: item.slug ?? (item.id as string),
        name: (item.name as string).trim(),
        category: item.type || "Competition",
        status: item.status === "Open" ? "Đang mở" : item.status || "Đang mở",
        registrations,
        views,
        trendDeltaPct: engagementRatio,
        hotScore,
        poolUrl: `https://www.hustlyspace.com/competition/${item.id}/pool`,
        imageUrl: safeImageUrl(
          item.coverImgLink ?? item.previewImgLink,
          "/images/vietnam-ai-cover.svg",
        ),
        isMockMetric: false,
      };
    })
    .sort((a, b) => b.hotScore - a.hotScore || b.views - a.views)
    .slice(0, 10)
    .map((item, idx) => ({ ...item, rank: idx + 1 }));

  const nextSync = new Date(now.getTime() + refreshHours * 60 * 60 * 1000);
  return {
    dataSource: "LIVE_CRAWL",
    sourceLabel: `Đồng bộ trực tiếp hustlyspace.com (cache ${refreshHours} giờ/lần)`,
    refreshIntervalHours: refreshHours,
    lastSyncedAt: now.toISOString(),
    nextSyncAt: nextSync.toISOString(),
    totalCompetitionsScanned: valid.length,
    totalRegistrations: valid.reduce(
      (sum, item) => sum + Math.max(0, Number(item.totalParticipants ?? 0)),
      0,
    ),
    totalViews: valid.reduce(
      (sum, item) => sum + Math.max(0, Number(item.viewCount ?? 0)),
      0,
    ),
    items: ranked,
  };
}

export async function getTrendingContests(options?: {
  forceRefresh?: boolean;
}): Promise<TrendingSnapshot> {
  const store = getCacheStore();
  const now = new Date();
  const refreshHours = getRefreshHours();

  if (
    !options?.forceRefresh &&
    store.snapshot &&
    store.expiresAt &&
    now.getTime() < store.expiresAt
  ) {
    return store.snapshot;
  }

  let snapshot: TrendingSnapshot | null = null;
  try {
    snapshot = await fetchLiveHustlyTrending(now, refreshHours);
  } catch {
    snapshot = null;
  }

  if (!snapshot) {
    snapshot = await buildMockSnapshot(now, refreshHours);
  }

  store.snapshot = snapshot;
  store.expiresAt = now.getTime() + refreshHours * 60 * 60 * 1000;
  return snapshot;
}
