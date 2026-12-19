import fs from "node:fs";
import { describe, it, expect } from "vitest";
import { previewRuleFile } from "../../src/server/services/rule-files";
describe("Đọc file thể lệ thật", () => {
  it("đọc TXT UTF-8 và không lưu DB", async () => {
    const result = await previewRuleFile(new File([fs.readFileSync("tests/fixtures/rules-test.txt")], "rules.txt"));
    expect(result.clauses).toHaveLength(2);
    expect(result.clauses[0].text).toContain("SENVANG42");
  });
  it("đọc DOCX raw text, không render HTML", async () => {
    const result = await previewRuleFile(new File([fs.readFileSync("tests/fixtures/rules-test.docx")], "rules.docx"));
    expect(result.text).toContain("SIMULATED: DOCX test rule.");
  });
  it("đọc PDF có lớp chữ", async () => {
    const result = await previewRuleFile(new File([fs.readFileSync("tests/fixtures/rules-test.pdf")], "rules.pdf"));
    expect(result.text).toContain("SIMULATED: PDF test rule.");
  });
  it("chặn file giả định dạng, UTF-8 lỗi và file quá lớn", async () => {
    for (const file of [new File(["test"], "bad.exe"), new File(["bad"], "bad.pdf"), new File(["bad"], "bad.docx"), new File([new Uint8Array([255, 254])], "bad.txt")]) {
      await expect(previewRuleFile(file)).rejects.toMatchObject({ status: 400 });
    }
    await expect(previewRuleFile(new File(["a".repeat(3 * 1024 * 1024 + 1)], "big.txt"))).rejects.toMatchObject({ status: 413 });
  });
  it("Markdown giữ tiêu đề và DOCX khai báo dung lượng giải nén quá lớn bị chặn", async () => {
    const markdown = await previewRuleFile(new File([fs.readFileSync("tests/fixtures/rules-test.md")], "rules.md"));
    expect(markdown.clauses).toHaveLength(2);
    expect(markdown.clauses[0].text).toContain("# Điều 1.");
    const buffer = fs.readFileSync("tests/fixtures/rules-test.docx");
    const directory = buffer.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    buffer.writeUInt32LE(21 * 1024 * 1024, directory + 24);
    await expect(previewRuleFile(new File([buffer], "too-large.docx"))).rejects.toMatchObject({ status: 400 });
  });
});
