import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const DOC_FILES = [
  "README.md",
  "docs/DEMO.md",
  "docs/LOCAL_SETUP.md",
  "docs/DEPLOYMENT.md",
  "docs/testing/README.md",
];

const SUPPORTED_MERMAID_HEADERS = [
  "classDiagram",
  "sequenceDiagram",
  "stateDiagram-v2",
  "stateDiagram",
  "flowchart",
  "graph",
  "erDiagram",
];

describe("Tính toàn vẹn tài liệu & sơ đồ UML", () => {
  it("mọi liên kết nội bộ trong README và docs đều trỏ tới file tồn tại", () => {
    const missing: string[] = [];
    for (const file of DOC_FILES) {
      const content = fs.readFileSync(file, "utf8");
      for (const match of content.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
        const target = match[1].trim();
        if (target.startsWith("http://") || target.startsWith("https://") || target.startsWith("#")) {
          continue;
        }
        const cleanTarget = target.split("#")[0];
        if (!cleanTarget) continue;
        const resolved = path.resolve(path.dirname(file), cleanTarget);
        if (!fs.existsSync(resolved)) {
          missing.push(`${file} -> ${target}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("các khối mã và sơ đồ Mermaid trong README đóng mở cân đối và đúng loại hỗ trợ", () => {
    const readme = fs.readFileSync("README.md", "utf8");
    const fenceCount = (readme.match(/```/g) ?? []).length;
    expect(fenceCount % 2).toBe(0);

    const mermaidBlocks = [...readme.matchAll(/```mermaid\r?\n([\s\S]*?)```/g)].map((m) =>
      m[1].trim(),
    );
    expect(mermaidBlocks.length).toBeGreaterThanOrEqual(3);

    const headers = mermaidBlocks.map((block) => block.split(/\r?\n/)[0].trim());
    for (const firstLine of headers) {
      expect(
        SUPPORTED_MERMAID_HEADERS.some((header) => firstLine.startsWith(header)),
        `Unsupported Mermaid header: ${firstLine}`,
      ).toBe(true);
    }
    expect(headers.some((h) => h.startsWith("flowchart"))).toBe(true);
    expect(headers.some((h) => h.startsWith("classDiagram"))).toBe(false);
    expect(headers.some((h) => h.startsWith("sequenceDiagram"))).toBe(true);
    expect(headers.some((h) => h.startsWith("stateDiagram"))).toBe(true);

    // Regression guard: Mermaid sequenceDiagram breaks when message text contains "->" or extra ":"
    const seqBlock = mermaidBlocks.find((b) => b.startsWith("sequenceDiagram"))!;
    for (const line of seqBlock.split(/\r?\n/)) {
      const msgMatch = line.match(/^\s*[A-Za-z0-9_]+(?:-->>|->>|->|-->)[A-Za-z0-9_]+:\s*(.+)$/);
      if (msgMatch) {
        const message = msgMatch[1];
        expect(message.includes("->"), `Sequence message must not contain "->": ${line}`).toBe(false);
        expect(message.includes(":"), `Sequence message must not contain ":": ${line}`).toBe(false);
      }
    }
  });

  it("không chứa mẫu secret hoặc mật khẩu tài khoản BTC trong README và docs", () => {
    const forbiddenPatterns = [
      /AIza[0-9A-Za-z_-]{30,}/,
      /https:\/\/(?:discord|discordapp)\.com\/api\/(?:v\d+\/)?webhooks\/\d{15,}\/[A-Za-z0-9_-]{30,}/,
      /hustlytest(?:\d+|\[s[^\]]+\])@?/iu,
    ];
    for (const file of DOC_FILES) {
      const content = fs.readFileSync(file, "utf8");
      for (const pattern of forbiddenPatterns) {
        expect(pattern.test(content), `Forbidden pattern ${pattern} matched in ${file}`).toBe(false);
      }
    }
  });
});
