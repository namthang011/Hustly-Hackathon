import { z } from "zod";
const MAX_RULE_TEXT = 100000;
export const MAX_RULE_FILE = 3 * 1024 * 1024;
export const ruleImportSchema = z.object({
  confirm: z.literal(true, { message: "Cần xác nhận đã kiểm tra nội dung thể lệ." }),
  version: z.string().trim().min(1).max(80),
  effectiveFrom: z.iso.datetime({ offset: true }),
  effectiveTo: z.iso.datetime({ offset: true }).nullable(),
  clauses: z.array(z.object({
    code: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/, "Mã điều khoản chỉ gồm chữ, số, dấu chấm, gạch ngang hoặc gạch dưới."),
    text: z.string().trim().min(1).max(8000),
  })).min(1).max(100),
}).superRefine((value, ctx) => {
  if (value.effectiveTo && new Date(value.effectiveTo) <= new Date(value.effectiveFrom))
    ctx.addIssue({ code: "custom", path: ["effectiveTo"], message: "Ngày hết hiệu lực phải sau ngày bắt đầu." });
  const codes = value.clauses.map(clause => clause.code.toUpperCase());
  if (new Set(codes).size !== codes.length)
    ctx.addIssue({ code: "custom", path: ["clauses"], message: "Mã điều khoản trong lần nhập không được trùng nhau." });
  if (value.clauses.reduce((sum, clause) => sum + clause.text.length, 0) > MAX_RULE_TEXT)
    ctx.addIssue({ code: "custom", path: ["clauses"], message: "Tổng nội dung tối đa 100.000 ký tự." });
});
export type RuleImport = z.infer<typeof ruleImportSchema>;
export function splitRuleText(raw: string) {
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").replace(/\u0000/g, "").trim();
  if (!text) throw new Error("Không đọc được chữ. Với PDF scan, cần chuyển OCR hoặc tải bản có lớp chữ.");
  if (text.length > MAX_RULE_TEXT) throw new Error("Tài liệu tối đa 100.000 ký tự; hãy chia thành các file nhỏ hơn.");
  const hasHeadings = /^(?:#{1,6}\s+|Điều\s+\d+[.:\s]|Article\s+\d+[.:\s])/im.test(text);
  const parts = hasHeadings
    ? text.split(/\n(?=(?:#{1,6}\s+|Điều\s+\d+[.:\s]|Article\s+\d+[.:\s]))/i)
    : text.split(/\n\s*\n/);
  const clauses = parts.map(part => part.trim()).filter(Boolean);
  if (clauses.length > 100 || clauses.some(part => part.length > 8000))
    throw new Error("Tối đa 100 điều khoản, mỗi điều tối đa 8.000 ký tự. Hãy chia file theo điều/mục hoặc đoạn trống.");
  return { text, clauses: clauses.map((text, index) => ({ code: `RULE-${String(index + 1).padStart(3, "0")}`, text })) };
}
export function intervalsOverlap(a: { effectiveFrom: Date; effectiveTo: Date | null }, b: { effectiveFrom: Date; effectiveTo: Date | null }) {
  return a.effectiveFrom.getTime() < (b.effectiveTo?.getTime() ?? Infinity) && b.effectiveFrom.getTime() < (a.effectiveTo?.getTime() ?? Infinity);
}
