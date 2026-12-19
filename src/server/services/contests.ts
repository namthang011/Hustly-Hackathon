import rawCatalog from "../../../data/contests.sample.json";
import {
  contestCatalogSchema,
  type ContestCatalog,
  type DemoContest,
} from "../../domain/contests";

const localCatalog: ContestCatalog = contestCatalogSchema.parse(rawCatalog);

export async function getContestsCatalog(): Promise<
  ContestCatalog & { fetchedLive: boolean }
> {
  const feedUrl = process.env.CONTESTS_FEED_URL?.trim();
  if (feedUrl) {
    try {
      const url = new URL(feedUrl);
      if (url.protocol === "https:") {
        const res = await fetch(url, {
          signal: AbortSignal.timeout(4000),
          headers: { Accept: "application/json" },
          next: { revalidate: 300 },
        });
        if (res.ok) {
          const parsed = contestCatalogSchema.safeParse(await res.json());
          if (parsed.success) {
            return { ...parsed.data, fetchedLive: true };
          }
        }
      }
    } catch {
      // Gracefully fall back to the vetted local public/demo catalog.
    }
  }
  return { ...localCatalog, fetchedLive: false };
}

export async function findContestBySlug(
  slug: string | undefined,
): Promise<DemoContest | null> {
  if (!slug) return null;
  const { contests } = await getContestsCatalog();
  return contests.find((item) => item.slug === slug) ?? null;
}
