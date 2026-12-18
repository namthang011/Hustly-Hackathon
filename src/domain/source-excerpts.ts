import type { Citation, Clause } from "./evidence";

export function buildSourceExcerpts(clauses: Clause[]) {
  const sources = new Map<string, Citation>();
  const context = clauses.map(clause => {
    // A line is an exact source span, including table rows such as label + tab + %.
    // Group only very long lists to keep the per-clause source index bounded.
    const lines = [...clause.text.matchAll(/[^\n]+/g)].filter(match => match[0].trim());
    const size = Math.max(1, Math.ceil(lines.length / 80));
    const excerpts: { sourceId: string; text: string }[] = [];
    for (let i = 0; i < lines.length; i += size) {
      const first = lines[i];
      const last = lines[Math.min(i + size - 1, lines.length - 1)];
      const quote = clause.text.slice(first.index!, last.index! + last[0].length).trim();
      const sourceId = `s${sources.size}`;
      sources.set(sourceId, { clauseId: clause.id, quote });
      excerpts.push({ sourceId, text: quote });
    }
    return { ...clause, sourceExcerpts: excerpts };
  });
  return { sources, context };
}

export function resolveSourceCitations(sourceIds: string[], sources: Map<string, Citation>): Citation[] {
  // Keep invalid entries until the existing validator rejects them: silently
  // dropping one could let a partly unsupported draft become ANSWERED.
  return sourceIds.map(id => sources.get(id) ?? { clauseId: "", quote: "UNKNOWN_SOURCE" });
}
