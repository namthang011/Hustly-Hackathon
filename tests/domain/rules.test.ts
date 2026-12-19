import { describe, it, expect } from "vitest";
import { intervalsOverlap, ruleImportSchema, splitRuleText } from "../../src/domain/rules";
const input = { confirm: true, version: "test-v1", effectiveFrom: "2026-12-01T00:00:00Z", effectiveTo: null, clauses: [{ code: "TEST-1", text: "Dữ liệu giả lập" }] };
describe("Nạp thể lệ có xác nhận", () => {
  it("tách theo tiêu đề điều, giữ nội dung nguyên văn sau chuẩn hóa xuống dòng", () => {
    const result = splitRuleText("\uFEFFĐiều 1. Đội\r\nĐội có 3 người.\r\n\r\nĐiều 2. Hạn\r\nHạn là 20:00.");
    expect(result.clauses).toHaveLength(2);
    expect(result.clauses[0].text).toBe("Điều 1. Đội\nĐội có 3 người.");
    expect(result.clauses[1].text).toContain("Hạn là 20:00.");
    expect(splitRuleText("Đoạn một\n\nĐoạn hai").clauses).toHaveLength(2);
  });
  it("chặn file rỗng, quá dài và không âm thầm cắt dữ liệu", () => {
    expect(() => splitRuleText("  ")).toThrow("OCR");
    expect(() => splitRuleText("a".repeat(100001))).toThrow("100.000");
    expect(() => splitRuleText("a".repeat(8001))).toThrow("8.000");
  });
  it("bắt buộc xác nhận, không nhận mã trùng/không hợp lệ hoặc ngày đảo", () => {
    expect(ruleImportSchema.safeParse(input).success).toBe(true);
    for (const change of [
      { confirm: false }, { version: " " }, { effectiveFrom: "bad" },
      { effectiveTo: "2026-11-01T00:00:00Z" },
      { clauses: [{ code: "x", text: "A" }, { code: "X", text: "B" }] },
      { clauses: [{ code: "<script>", text: "A" }] }, { clauses: [] },
    ]) expect(ruleImportSchema.safeParse({ ...input, ...change }).success).toBe(false);
  });
  it("các khoảng liên tiếp không bị coi là trùng, không có ngày hết là vô hạn", () => {
    const a = { effectiveFrom: new Date("2026-01-01"), effectiveTo: new Date("2026-02-01") };
    expect(intervalsOverlap(a, { effectiveFrom: new Date("2026-02-01"), effectiveTo: null })).toBe(false);
    expect(intervalsOverlap(a, { effectiveFrom: new Date("2026-01-10"), effectiveTo: null })).toBe(true);
  });
});
