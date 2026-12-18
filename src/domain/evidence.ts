export type Evidence = "VERIFIED" | "UNVERIFIED" | "CONFLICTED";
export interface Clause {
  id: string;
  code: string;
  text: string;
  version: string;
  effectiveFrom: string;
  effectiveTo: string | null;
}
export interface Citation {
  clauseId: string;
  quote: string;
}
function originalQuote(text: string, quote: string) {
  const wanted = quote.trim().replace(/\s+/g, " ");
  if (!wanted) return null;
  // PDF line wraps/tabs may differ in the model response. Match whitespace only,
  // then return the actual DB substring. Never repair words, numbers or punctuation.
  let normalized = "";
  const positions: number[] = [];
  for (let i = 0; i < text.length; i++) {
    if (/\s/.test(text[i])) {
      if (normalized.endsWith(" ")) continue;
      normalized += " ";
    } else normalized += text[i];
    positions.push(i);
  }
  const start = normalized.indexOf(wanted);
  if (start < 0) return null;
  return text.slice(positions[start], positions[start + wanted.length - 1] + 1);
}
export function aggregateEvidence(values: Evidence[]): Evidence {
  if (values.includes("CONFLICTED")) return "CONFLICTED";
  return !values.length || values.includes("UNVERIFIED")
    ? "UNVERIFIED"
    : "VERIFIED";
}
export function validateCitations(
  citations: Citation[],
  clauses: Clause[],
  now = new Date(),
) {
  return citations.flatMap(citation => {
    const rule = clauses.find(rule => rule.id === citation.clauseId && new Date(rule.effectiveFrom) <= now && (!rule.effectiveTo || now < new Date(rule.effectiveTo)));
    if (!rule) return [];
    const quote = originalQuote(rule.text, citation.quote);
    return quote ? [{ ...citation, quote }] : [];
  });
}
export function canAnswerFaq(input: {
  category: string;
  evidence: Evidence;
  claims: string[];
  citations: Citation[];
  invalidCitations: boolean;
  relevant: boolean;
}) {
  return (
    input.category === "FAQ" &&
    input.evidence === "VERIFIED" &&
    !input.claims.length &&
    input.citations.length > 0 &&
    !input.invalidCitations &&
    input.relevant
  );
}
