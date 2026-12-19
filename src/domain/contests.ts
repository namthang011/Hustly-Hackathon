import { z } from "zod";

export const contestSchema = z.object({
  slug: z.string().min(1).max(80),
  name: z.string().min(1).max(160),
  category: z.string().min(1).max(80),
  organizer: z.string().min(1).max(120),
  status: z.string().min(1).max(60),
  deadline: z.string().min(1).max(80),
  teamSize: z.string().min(1).max(60),
  summary: z.string().min(1).max(400),
  sourceUrl: z.string().url(),
  imageUrl: z.string().min(1).max(500),
  dataOrigin: z.string().min(1).max(160),
  faqQuestion: z.string().min(10).max(500),
  sampleQuestion: z.string().min(10).max(500),
});

export const contestCatalogSchema = z.object({
  label: z.string().min(1),
  source: z.string().min(1),
  contests: z.array(contestSchema).min(1).max(20),
});

export type DemoContest = z.infer<typeof contestSchema>;
export type ContestCatalog = z.infer<typeof contestCatalogSchema>;
