import { describe, it, expect } from "vitest";
import { buildSourceExcerpts } from "../../src/domain/source-excerpts";
import { sanitizeSourceAnalysis } from "../../src/server/ai/analyze";
const rule = {
  id: "uuid-p08", code: "HUSTLY-BOOKLET-P08", version: "booklet-v1",
  text: "JUDGING\nTính thực tế \t25%\nMô tả khả thi.\nPrototype & AI \t10%",
  effectiveFrom: "2026-01-01", effectiveTo: null,
};
const raw = { category: "FAQ", evidence: "VERIFIED", relevant: true, claims: [], citations: [{ sourceId: "s1" }, { sourceId: "s3" }], draft: "Tính thực tế 25%, Prototype & AI 10%." };
describe("Trích dẫn bằng lựa chọn đoạn nguồn", () => {
  it("trả đúng dòng bảng nguyên văn, không để AI thêm dấu câu hoặc viết lại quote", () => {
    const result = sanitizeSourceAnalysis(raw, [rule]);
    expect(result.status).toBe("ANSWERED");
    expect(result.citations).toEqual([
      { clauseId: rule.id, quote: "Tính thực tế \t25%" },
      { clauseId: rule.id, quote: "Prototype & AI \t10%" },
    ]);
    expect(result.citations.every(citation => rule.text.includes(citation.quote))).toBe(true);
  });
  it("AI chỉ chọn mã, quote gửi kèm bị bỏ qua thay vì được tin dùng", () => {
    const result = sanitizeSourceAnalysis({ ...raw, citations: [{ sourceId: "s1", quote: "Tính thực tế: 90%" }] }, [rule]);
    expect(result.citations[0].quote).toBe("Tính thực tế \t25%");
    expect(result.citations[0].quote).not.toContain("90%");
  });
  it("không có đáp án hay trọng số gắn cứng, dữ liệu khác được lấy từ nguồn khác", () => {
    const other = { ...rule, id: "another-id", text: "Tiêu chí khác\t37%" };
    const result = sanitizeSourceAnalysis({ ...raw, citations: [{ sourceId: "s0" }], draft: "Tiêu chí khác 37%." }, [other]);
    expect(result.citations).toEqual([{ clauseId: other.id, quote: other.text }]);
  });
  it("một mã sai cũng làm toàn bộ draft không được trả lời tự động", () => {
    const result = sanitizeSourceAnalysis({ ...raw, citations: [{ sourceId: "s1" }, { sourceId: "not-in-context" }] }, [rule]);
    expect(result.status).toBe("PENDING_VERIFICATION");
    expect(result.draft).toBe("");
  });
  it("không bỏ qua hết hiệu lực, mâu thuẫn hay lời khai chưa xác minh", () => {
    expect(sanitizeSourceAnalysis(raw, [{ ...rule, effectiveTo: "2000-01-01" }]).status).toBe("PENDING_VERIFICATION");
    expect(sanitizeSourceAnalysis({ ...raw, claims: ["Tôi gặp sự cố"] }, [rule]).status).toBe("PENDING_VERIFICATION");
    expect(sanitizeSourceAnalysis({ ...raw, evidence: "CONFLICTED" }, [rule]).status).toBe("PENDING_VERIFICATION");
  });
  it("mã nguồn duy nhất trong mỗi request, mọi đoạn đều giữ nguyên chữ của đúng điều", () => {
    const rules = [rule, { ...rule, id: "second-id", text: "  Dòng khác  \n\nDòng cuối" }];
    const { sources } = buildSourceExcerpts(rules);
    expect(sources.size).toBe(6);
    for (const citation of sources.values()) expect(rules.find(rule => rule.id === citation.clauseId)!.text.includes(citation.quote)).toBe(true);
  });
  it("giữ giới hạn output và không suy đoán khi không có dữ liệu", () => {
    expect(() => sanitizeSourceAnalysis({ ...raw, citations: Array(21).fill({ sourceId: "s1" }) }, [rule])).toThrow();
    expect(() => sanitizeSourceAnalysis({ ...raw, draft: "a".repeat(8001) }, [rule])).toThrow();
    expect(sanitizeSourceAnalysis({ ...raw, relevant: false, evidence: "UNVERIFIED", citations: [], draft: "" }, []).status).toBe("PENDING_VERIFICATION");
  });
});
