import { describe, it, expect } from "vitest";
import { aggregateEvidence, validateCitations } from "../../src/domain/evidence";
import { canAct, canReadCase } from "../../src/domain/authority";
import { sanitizeAnalysis, analyze, analysisResponseSchema } from "../../src/server/ai/analyze";
const clause = {
  id: "c1",
  code: "D",
  text: "Hạn nộp là 23:59.",
  version: "v1",
  effectiveFrom: "2026-01-01",
  effectiveTo: null,
};
const raw = {
  category: "FAQ",
  evidence: "VERIFIED",
  relevant: true,
  claims: [],
  citations: [{ clauseId: "c1", quote: "Hạn nộp là 23:59." }],
  draft: "Hạn nộp là 23:59.",
};
describe("Evidence và trích dẫn", () => {
  it("schema Gemini ràng buộc mã đoạn nguồn; server vẫn không nhận code như UUID", () => {
    const schema = analysisResponseSchema([clause]);
    expect(schema).toMatchObject({ properties: { citations: { items: { properties: { sourceId: { enum: ["s0"] } } } } } });
    expect(validateCitations([{ clauseId: clause.code, quote: clause.text }], [clause])).toEqual([]);
  });
  it("vẫn chặn output quá dài ở server khi schema gửi Gemini được giản lược", () => {
    expect(() => sanitizeAnalysis({ ...raw, claims: Array(21).fill("claim") }, [clause])).toThrow();
    expect(() => sanitizeAnalysis({ ...raw, citations: Array(21).fill(raw.citations[0]) }, [clause])).toThrow();
    expect(() => sanitizeAnalysis({ ...raw, draft: "a".repeat(8001) }, [clause])).toThrow();
  });
  it("trích dẫn PDF khác khoảng trắng được trả về đúng nguyên văn DB", () => {
    const source = { ...clause, text: "Tính thực tế\t25%\nMỗi đội có 5 phút demo và 3 phút\nhỏi đáp." };
    const result = validateCitations([{ clauseId: source.id, quote: "Mỗi đội có 5 phút demo và 3 phút hỏi đáp." }], [source]);
    expect(result[0].quote).toBe("Mỗi đội có 5 phút demo và 3 phút\nhỏi đáp.");
    expect(source.text.includes(result[0].quote)).toBe(true);
    expect(validateCitations([{ clauseId: source.id, quote: "Tính thực tế 25%" }], [source])[0].quote).toBe("Tính thực tế\t25%");
  });
  it("không tự sửa số, dấu câu, từ phủ định hoặc dùng điều hết hiệu lực", () => {
    const source = { ...clause, text: "Không nộp dự án đã làm từ trước.\nTính thực tế\t25%." };
    for (const quote of ["Được nộp dự án đã làm từ trước.", "Tính thực tế 2 5%.", "Tính thực tế 25%!", "Không được nộp dự án đã làm từ trước."]) {
      expect(validateCitations([{ clauseId: source.id, quote }], [source])).toEqual([]);
    }
    expect(validateCitations([{ clauseId: source.id, quote: "Tính thực tế 25%." }], [{ ...source, effectiveTo: "2000-01-01" }])).toEqual([]);
  });
  it("ưu tiên mâu thuẫn và không xác minh khi rỗng", () => {
    expect(aggregateEvidence([])).toBe("UNVERIFIED");
    expect(aggregateEvidence(["VERIFIED", "UNVERIFIED"])).toBe("UNVERIFIED");
    expect(aggregateEvidence(["CONFLICTED", "UNVERIFIED"])).toBe("CONFLICTED");
  });
  it("loại trích dẫn bịa, hết hiệu lực và rỗng", () => {
    expect(
      validateCitations(
        [
          { clauseId: "c1", quote: "không có" },
          { clauseId: "c1", quote: " " },
        ],
        [clause],
      ),
    ).toEqual([]);
    expect(
      validateCitations(raw.citations, [
        { ...clause, effectiveTo: "2026-02-01" },
      ]),
    ).toEqual([]);
  });
  it("FAQ có căn cứ mới trả lời", () => {
    expect(sanitizeAnalysis(raw, [clause]).status).toBe("ANSWERED");
  });
  it("AI không xác minh lời khai hoặc trả kết luận thiếu căn cứ", () => {
    for (const input of [
      { ...raw, claims: ["hệ thống lỗi"] },
      { ...raw, citations: [] },
      { ...raw, relevant: false },
      { ...raw, citations: [{ clauseId: "c1", quote: "bịa" }] },
    ]) {
      const result = sanitizeAnalysis(input, [clause]);
      expect(result.evidence).toBe("UNVERIFIED");
      expect(result.status).toBe("PENDING_VERIFICATION");
      expect(result.draft).toBe("");
    }
  });
  it("mâu thuẫn luôn chuyển BTC", () => {
    expect(
      sanitizeAnalysis({ ...raw, evidence: "CONFLICTED" }, [clause]).status,
    ).toBe("PENDING_VERIFICATION");
  });
  it("schema sai bị từ chối", () => {
    expect(() => sanitizeAnalysis({ category: "APPROVE" }, [clause])).toThrow();
  });
  it("thiếu cấu hình AI chuyển người, không đoán", async () => {
    const previous = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const result = await analyze("Lỗi hệ thống", [clause]);
      expect(result.status).toBe("PENDING_VERIFICATION");
      expect(result.error).toBe("AI_UNAVAILABLE");
      expect(result.claims).toEqual(["Lỗi hệ thống"]);
    } finally {
      if (previous) process.env.GEMINI_API_KEY = previous;
    }
  });
});
describe("Quyền và trạng thái", () => {
  it("thí sinh chỉ đọc ca của mình", () => {
    expect(canReadCase({ id: "p1", role: "PARTICIPANT" }, "p2")).toBe(false);
    expect(canReadCase({ id: "p1", role: "PARTICIPANT" }, "p1")).toBe(true);
  });
  it("Operator không duyệt và Approver không tự duyệt", () => {
    expect(canAct({ id: "o", role: "OPERATOR" }, "approve", "o")).toBe(false);
    expect(canAct({ id: "a", role: "APPROVER" }, "approve", "a")).toBe(false);
    expect(canAct({ id: "a", role: "APPROVER" }, "approve", "o")).toBe(true);
    expect(canAct({ id: "p", role: "PARTICIPANT" }, "publish")).toBe(false);
  });
});
