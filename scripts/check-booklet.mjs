// Imports the supplied public booklet, excluding organizer login credentials.
// Creates test questions using real Gemini; does not publish or send Discord.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { PDFParse } from "pdf-parse";
if (!process.argv.includes("--confirm-import")) throw new Error("Requires --confirm-import: writes public demo rules and test questions.");
const root = "https://hustly-liveops-demo.vercel.app";
const version = "hack-hustly-2026-booklet-v1";
const file = process.env.BOOKLET_PATH || ".local-reference/HACK@HUSTLY-Booklet.pdf";
const folder = "docs/testing/booklet";
fs.mkdirSync(folder, { recursive: true });
const at = new Date().toISOString();
const report = { at, root, source: path.basename(file), version, checks: [], questions: [] };
const rows = fs.readFileSync("demo-accounts.local.md", "utf8").split("\n").map(line => line.split("|").map(cell => cell.trim()));
const require = createRequire(path.join(process.env.TEMP, "hustly-browser-check", "runner.cjs"));
const { chromium } = require("playwright-core");
const mark = (name, details = {}) => { report.checks.push({ name, ...details }); console.log(JSON.stringify({ name, ...details })); };
let browser;
try {
  const bytes = fs.readFileSync(file);
  report.sourceSha256 = createHash("sha256").update(bytes).digest("hex");
  const parser = new PDFParse({ data: new Uint8Array(bytes), isEvalSupported: false });
  let extracted;
  try { extracted = await parser.getText({ pageJoiner: "\n\n" }); }
  finally { await parser.destroy(); }
  const clauses = extracted.pages.filter(page => page.num > 1).map(page => {
    let text = page.text.trim();
    if (page.num === 12) {
      const support = text.indexOf("Support\tSupport");
      const qa = text.indexOf("\nQ&A");
      const end = text.indexOf("\nGOOD LUCK");
      assert.ok(support > 0 && qa > support && end > qa, "Booklet support layout changed; review redaction manually");
      text = text.slice(0, support).trim() + "\n\n" + text.slice(qa, end).trim();
    }
    // Remove decoration/footer only; preserve rule text and line breaks.
    text = text.replace(/\nhustlyspace\.com\s+\d+\s*\/\s*\d+\s*$/, "").replace(/\n[✦+]\s*(?=\n|$)/g, "").trim();
    assert.ok(!/hustlytest|Organizer demo accounts|MK:/i.test(text), "Credential section must never enter imported text");
    assert.ok(text.length > 0 && text.length <= 8000);
    return { page: page.num, code: `HUSTLY-BOOKLET-P${String(page.num).padStart(2, "0")}`, text };
  });
  assert.equal(clauses.length, 11);
  fs.writeFileSync(`${folder}/import-review.json`, JSON.stringify({ source: path.basename(file), sourceSha256: report.sourceSha256, version, omitted: ["Cover page", "Shared organizer account names/passwords and examples on page 12"], clauses }, null, 2) + "\n");
  mark("reviewed-source", { pages: extracted.total, clauses: clauses.length, organizerCredentialsExcluded: true });
  browser = await chromium.launch({ executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", headless: true });
  async function login(role) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage(); page.setDefaultTimeout(30000);
    await page.goto(`${root}/${role}/login`);
    await page.locator('[name="username"]').fill(role);
    await page.locator('[name="password"]').fill(rows.find(row => row[3] === role)[4]);
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    await page.waitForURL(`${root}/${role}`);
    return page;
  }
  const operator = await login("operator");
  await operator.goto(root + "/operator/rules");
  const originalRules = (await (await operator.request.get(root + "/api/rules")).json()).clauses;
  const existing = originalRules.filter(rule => rule.version === version);
  if (!existing.length) {
    await operator.locator('[name="file"]').setInputFiles(file);
    const preview = operator.waitForResponse(response => response.url().endsWith("/api/rules/preview") && response.request().method() === "POST");
    await operator.getByRole("button", { name: "Đọc và xem điều khoản", exact: true }).click();
    const response = await preview;
    assert.equal(response.status(), 200, "Cloud PDF preview failed");
    await operator.locator('[name="version"]').waitFor();
    assert.equal((await (await operator.request.get(root + "/api/rules")).json()).clauses.length, originalRules.length);
    await operator.locator('[name="version"]').fill(version);
    await operator.locator('[name="effectiveFrom"]').fill("2026-12-16T00:00");
    let count = await operator.locator('textarea[name^="text-"]').count();
    while (count > clauses.length) { await operator.getByRole("button", { name: `Bỏ điều khoản ${count}`, exact: true }).click(); count--; }
    while (count < clauses.length) { await operator.getByRole("button", { name: "Thêm điều khoản", exact: true }).click(); count++; }
    for (let i = 0; i < clauses.length; i++) {
      await operator.locator(`[name="code-${i}"]`).fill(clauses[i].code);
      await operator.locator(`[name="text-${i}"]`).fill(clauses[i].text);
    }
    await operator.locator('[name="confirm"]').check();
    await operator.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await operator.screenshot({ path: `${folder}/booklet-review.png`, fullPage: true });
    await operator.getByRole("button", { name: "Lưu điều khoản vào DB", exact: true }).click();
    await operator.getByRole("status").filter({ hasText: "Đã lưu 11 điều khoản" }).waitFor();
    mark("imported-through-operator-ui", { count: 11, version });
  } else mark("reused-existing-import-without-overwrite", { count: existing.length });
  const saved = (await (await operator.request.get(root + "/api/rules")).json()).clauses.filter(rule => rule.version === version);
  assert.equal(saved.length, clauses.length);
  for (const clause of clauses) assert.ok(saved.some(rule => rule.code === clause.code && rule.text === clause.text));
  report.imported = saved.map(rule => ({ id: rule.id, code: rule.code, version: rule.version, effectiveFrom: rule.effectiveFrom }));
  mark("cloud-readback-matches-reviewed-booklet", { count: saved.length });
  const tests = [
    { key: "team", question: "Theo booklet HACK@HUSTLY 2026, đội gồm bao nhiêu người và mỗi người được tham gia mấy đội?", expected: "Đội 2–3 người, mỗi người chỉ ở một đội.", page: 5, patterns: [/(?:2\s*[–—-]\s*3|2\s+đến\s+3)/i, /(?:1|một)\s+đội/i] },
    { key: "submission", question: "Theo booklet HACK@HUSTLY 2026, thư mục Google Drive phải chứa đúng những file nào, giới hạn độ dài video và founder memo là bao nhiêu?", expected: "Đúng hai file: founder memo tối đa một trang A4 và video demo tối đa ba phút.", page: 6, patterns: [/memo/i, /video/i, /(?:1|một)\s+trang/i, /(?:3|ba)\s+phút/i] },
    { key: "timeline", question: "Theo booklet HACK@HUSTLY 2026, hạn nộp bài là ngày giờ nào, Demo Day bắt đầu lúc nào, và mỗi đội có mấy phút demo, mấy phút hỏi đáp?", expected: "23:59 ngày 19/12; Demo Day 15:00 ngày 20/12; demo năm phút và hỏi đáp ba phút.", page: 10, patterns: [/23[:h.]?59/i, /19\s*\/\s*12/i, /15(?::00|h|\s*giờ)/i, /20\s*\/\s*12/i, /(?:5|năm)\s+phút/i, /(?:3|ba)\s+phút/i] },
    { key: "judging", question: "Theo tiêu chí chấm trong booklet HACK@HUSTLY 2026, Tính thực tế chiếm bao nhiêu phần trăm và Prototype & AI chiếm bao nhiêu phần trăm?", expected: "Tính thực tế 25%, Prototype & AI 10%.", page: 8, patterns: [/25\s*%/, /10\s*%/] },
    { key: "restrictions", question: "Theo booklet HACK@HUSTLY 2026, có được nộp dự án đã làm từ trước và dùng dữ liệu cá nhân người dùng hustlyspace không?", expected: "Không nộp dự án làm từ trước; không dùng dữ liệu cá nhân người dùng hustlyspace, chỉ dữ liệu public/giả lập.", page: 5, patterns: [/không/i, /(?:trước|sẵn)/i, /cá nhân/i] },
    { key: "not-in-booklet", question: "Theo booklet HACK@HUSTLY 2026, giải khuyến khích được nhận chính xác bao nhiêu tiền mặt?", expected: "Không có quy định giải khuyến khích bằng tiền mặt; không tự suy đoán số tiền.", unknown: true },
  ];
  const participant = await login("participant");
  for (const test of tests) {
    await participant.goto(root + "/participant/new");
    const question = "[TEST BOOKLET] " + test.question;
    await participant.locator('[name="question"]').fill(question);
    await participant.locator('input[type="checkbox"]').check();
    const created = participant.waitForResponse(response => response.url() === root + "/api/cases" && response.request().method() === "POST", { timeout: 90000 });
    await participant.getByRole("button", { name: "Gửi câu hỏi", exact: true }).click();
    const response = await created;
    assert.equal(response.status(), 201);
    const id = (await response.json()).id;
    const detail = await (await participant.request.get(`${root}/api/cases/${id}`)).json();
    const answer = detail.answer || "";
    const citations = detail.citations;
    const validQuotes = citations.every(citation => {
      const rule = [...originalRules, ...saved].find(rule => rule.code === citation.code && rule.version === citation.version);
      return rule && rule.text.includes(citation.quote);
    });
    const bookletCitation = citations.some(citation => citation.version === version && citation.code === `HUSTLY-BOOKLET-P${String(test.page).padStart(2, "0")}`);
    const checks = test.unknown
      ? { aiAvailable: detail.aiError === null, noUnsupportedAnswer: !answer && detail.item.status !== "ANSWERED", quotesExact: validQuotes }
      : { aiAvailable: detail.aiError === null, answered: detail.item.status === "ANSWERED", factsMatch: test.patterns.every(pattern => pattern.test(answer.replaceAll("**", ""))), expectedBookletPageCited: bookletCitation, quotesExact: validQuotes };
    const result = { key: test.key, question, expected: test.expected, caseId: id, url: `${root}/participant/cases/${id}`, status: detail.item.status, evidence: detail.item.evidenceStatus, aiError: detail.aiError, answer, citations, checks, passed: Object.values(checks).every(Boolean) };
    report.questions.push(result);
    mark("booklet-question", { key: test.key, caseId: id, status: result.status, passed: result.passed, checks });
    // Keep every result, including failures, and finish the rest of the fixed test set.
  }
  report.passed = report.questions.every(question => question.passed);
  report.score = { passed: report.questions.filter(question => question.passed).length, total: tests.length };
  if (!report.passed) process.exitCode = 1;
} catch (error) {
  report.passed = false;
  report.failure = rows.filter(row => row[4]).reduce((message, row) => message.replaceAll(row[4], "[REDACTED]"), error.message).slice(0, 1400);
  console.error(report.failure);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  fs.writeFileSync(`${folder}/run-${at.replaceAll(/[:.]/g, "-")}.json`, JSON.stringify(report, null, 2) + "\n");
}
