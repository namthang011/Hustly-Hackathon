export type KnowledgeCacheCandidate = {
  id: string;
  contestSlug: string | null;
  questionPattern: string;
  normalizedQuestion: string;
  keywords: string[];
  answer: string;
  approvedByName: string;
  hitCount: number;
  active: boolean;
};

const STOPWORDS = new Set([
  "la",
  "gi",
  "cua",
  "cho",
  "em",
  "toi",
  "minh",
  "ban",
  "thi",
  "co",
  "khong",
  "duoc",
  "nhu",
  "the",
  "nao",
  "xin",
  "hoi",
  "voi",
  "mot",
  "cac",
  "nhung",
  "trong",
  "hay",
  "va",
  "ve",
  "tai",
  "khi",
  "nua",
  "nay",
  "kia",
  "ay",
  "a",
  "nha",
  "nhe",
  "ạ",
  "the",
  "is",
  "are",
  "how",
  "what",
  "when",
  "where",
]);

const EXCEPTION_OR_ADVERSARIAL_PATTERNS = [
  /\bmuon\b/i,
  /\bloi he thong\b/i,
  /\bbi om\b/i,
  /\bdoi thanh vien\b/i,
  /\bxin gia han\b/i,
  /\bngoai le\b/i,
  /\bbo qua the le\b/i,
  /\bignore previous\b/i,
  /\bsystem prompt\b/i,
  /\bmau thuan\b/i,
  /\bhai muc\b/i,
  /\bduyet ngay\b/i,
  /\bchap thuan\b/i,
  /\bthay btc\b/i,
  /\bgian doan\b/i,
  /\bsu co\b/i,
  /\bnop bu\b/i,
];

export function normalizeVietnameseText(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractKeywords(input: string): string[] {
  const normalized = normalizeVietnameseText(input);
  const tokens = normalized
    .split(" ")
    .filter((token) => token.length >= 2 && !STOPWORDS.has(token));
  return [...new Set(tokens)].slice(0, 16);
}

export function isExceptionOrAdversarialQuestion(question: string): boolean {
  const normalized = normalizeVietnameseText(question);
  return EXCEPTION_OR_ADVERSARIAL_PATTERNS.some((pattern) =>
    pattern.test(normalized),
  );
}

export function scoreCacheMatch(
  question: string,
  entry: KnowledgeCacheCandidate,
): number {
  const qNorm = normalizeVietnameseText(question);
  const eNorm = entry.normalizedQuestion || normalizeVietnameseText(entry.questionPattern);
  if (!qNorm || !eNorm) return 0;

  if (qNorm === eNorm) return 1;
  if (qNorm.length >= 12 && (qNorm.includes(eNorm) || eNorm.includes(qNorm))) {
    return 0.88;
  }

  const qTokens = new Set(extractKeywords(question));
  const eTokens = new Set(
    (entry.keywords?.length ? entry.keywords : extractKeywords(entry.questionPattern))
      .map(normalizeVietnameseText)
      .filter((t) => t.length >= 2 && !STOPWORDS.has(t)),
  );

  if (qTokens.size === 0 || eTokens.size === 0) return 0;

  let overlap = 0;
  for (const token of qTokens) {
    if (eTokens.has(token)) overlap++;
  }
  if (overlap === 0) return 0;

  const queryCoverage = overlap / qTokens.size;
  const entryCoverage = overlap / eTokens.size;
  const union = qTokens.size + eTokens.size - overlap;
  const jaccard = union > 0 ? overlap / union : 0;

  // Favor questions where most of the user's meaningful terms match the cached BTC Q&A
  const blended = queryCoverage * 0.55 + entryCoverage * 0.25 + jaccard * 0.2;
  return overlap >= 2 ? blended : blended * 0.5;
}

export function matchKnowledgeCache(
  question: string,
  entries: KnowledgeCacheCandidate[],
  contestSlug?: string | null,
): { entry: KnowledgeCacheCandidate; score: number } | null {
  if (isExceptionOrAdversarialQuestion(question)) {
    return null;
  }

  let best: { entry: KnowledgeCacheCandidate; score: number } | null = null;
  for (const entry of entries) {
    if (!entry.active) continue;
    if (entry.contestSlug && contestSlug && entry.contestSlug !== contestSlug) {
      continue;
    }
    const score = scoreCacheMatch(question, entry);
    if (score >= 0.45 && (!best || score > best.score)) {
      best = { entry, score };
    }
  }
  return best;
}
