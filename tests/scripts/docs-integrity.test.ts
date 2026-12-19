import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const DOC_FILES = [
  "README.md",
  "docs/ARCHITECTURE.md",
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

const MERMAID_SEQUENCE_KEYWORDS = new Set([
  "participant",
  "actor",
  "loop",
  "alt",
  "else",
  "opt",
  "par",
  "and",
  "rect",
  "end",
  "note",
  "activate",
  "deactivate",
  "box",
  "break",
  "critical",
  "option",
  "autonumber",
]);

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

  it("README dẫn link sang docs/ARCHITECTURE.md và các sơ đồ Mermaid hợp lệ", () => {
    const readme = fs.readFileSync("README.md", "utf8");
    expect((readme.match(/```/g) ?? []).length % 2).toBe(0);
    expect(readme.includes("docs/ARCHITECTURE.md")).toBe(true);
    expect(readme.includes("```mermaid")).toBe(false);

    const arch = fs.readFileSync("docs/ARCHITECTURE.md", "utf8");
    expect((arch.match(/```/g) ?? []).length % 2).toBe(0);

    const mermaidBlocks = [...arch.matchAll(/```mermaid\r?\n([\s\S]*?)```/g)].map((m) =>
      m[1].trim(),
    );
    expect(mermaidBlocks.length).toBe(3);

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

    // Regression guard for Mermaid sequenceDiagram parser on GitHub
    const seqBlock = mermaidBlocks.find((b) => b.startsWith("sequenceDiagram"))!;
    for (const line of seqBlock.split(/\r?\n/)) {
      const declMatch = line.match(/^\s*(?:actor|participant)\s+([A-Za-z0-9_]+)\b/i);
      if (declMatch) {
        const id = declMatch[1];
        expect(
          MERMAID_SEQUENCE_KEYWORDS.has(id.toLowerCase()),
          `Sequence actor/participant ID cannot be a reserved Mermaid keyword: ${id}`,
        ).toBe(false);
      }
      const msgMatch = line.match(/^\s*([A-Za-z0-9_]+)(?:-->>|->>|->|-->)([A-Za-z0-9_]+):\s*(.+)$/);
      if (msgMatch) {
        const [, from, to, message] = msgMatch;
        expect(MERMAID_SEQUENCE_KEYWORDS.has(from.toLowerCase()), `Reserved sender keyword: ${from}`).toBe(false);
        expect(MERMAID_SEQUENCE_KEYWORDS.has(to.toLowerCase()), `Reserved target keyword: ${to}`).toBe(false);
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
