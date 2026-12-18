// Real UI + database + Gemini test; inserts simulated rules and a question, no Discord send.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(path.join(process.env.TEMP, "hustly-browser-check", "runner.cjs"));
const { chromium } = require("playwright-core");
const root = new URL(process.env.DEMO_BASE_URL || "http://localhost:3000").origin;
assert.ok(root.startsWith("https://") || root === "http://localhost:3000");
const folder = "docs/testing/rule-import";
fs.mkdirSync(folder, { recursive: true });
const report = { at: new Date().toISOString(), root, simulated: true, checks: [], pageErrors: [] };
const stamp = Date.now().toString(36).toUpperCase();
const rows = fs.readFileSync("demo-accounts.local.md", "utf8").split("\n").map(line => line.split("|").map(cell => cell.trim()));
const browser = await chromium.launch({ executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", headless: true });
const mark = (name, details = {}) => { report.checks.push({ name, ...details }); console.log(JSON.stringify({ name, ...details })); };
try {
  const pages = {};
  for (const role of ["operator", "participant", "approver"]) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage(); page.setDefaultTimeout(25000);
    page.on("pageerror", error => report.pageErrors.push(error.message.split("\n")[0]));
    await page.goto(`${root}/${role}/login`);
    await page.locator('[name="username"]').fill(role);
    await page.locator('[name="password"]').fill(rows.find(row => row[3] === role)[4]);
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    await page.waitForURL(root + "/" + role);
    pages[role] = page;
  }
  const operator = pages.operator;
  for (const role of ["participant", "approver"]) {
    const page = pages[role];
    const denied = await page.request.post(root + "/api/rules", { headers: { Origin: root }, data: {} });
    assert.equal(denied.status(), 403);
    await page.goto(root + "/operator/rules");
    await page.waitForURL(root + "/" + role);
  }
  mark("non-operator-api-and-page-denied");
  await operator.getByRole("link", { name: "Quản lý thể lệ", exact: true }).click();
  await operator.waitForURL(root + "/operator/rules");
  const before = (await (await operator.request.get(root + "/api/rules")).json()).clauses.length;
  for (const extension of ["pdf", "docx", "md", "txt"]) {
    await operator.locator('[name="file"]').setInputFiles(`tests/fixtures/rules-test.${extension}`);
    const parsed = operator.waitForResponse(response => response.url().endsWith("/api/rules/preview") && response.request().method() === "POST");
    await operator.getByRole("button", { name: "Đọc và xem điều khoản", exact: true }).click();
    const previewResponse = await parsed;
    assert.equal(previewResponse.status(), 200, `Preview ${extension}: ${JSON.stringify(await previewResponse.json())}`);
    await operator.locator('[name="version"]').waitFor();
    assert.ok((await operator.locator('[name="text-0"]').inputValue()).length > 10);
    const count = (await (await operator.request.get(root + "/api/rules")).json()).clauses.length;
    assert.equal(count, before);
    mark("preview-without-db-write", { format: extension, databaseCount: count });
    if (extension !== "txt") await operator.getByRole("button", { name: "Chọn file khác", exact: true }).click();
  }
  assert.equal(await operator.getByRole("button", { name: "Lưu điều khoản vào DB" }).isEnabled(), false);
  await operator.locator('[name="version"]').fill(`test-${stamp}`);
  const textCount = await operator.locator('textarea[name^="text-"]').count();
  for (let i = 0; i < textCount; i++) await operator.locator(`[name="code-${i}"]`).fill(`IMPORT-${stamp}-${i + 1}`);
  await operator.locator('[name="confirm"]').check();
  await operator.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await operator.screenshot({ path: `${folder}/${stamp}-review.png`, fullPage: true });
  await operator.getByRole("button", { name: "Lưu điều khoản vào DB" }).click();
  await operator.getByRole("status").filter({ hasText: `Đã lưu ${textCount} điều khoản` }).waitFor();
  const after = (await (await operator.request.get(root + "/api/rules")).json()).clauses;
  assert.equal(after.length, before + textCount);
  const imported = after.filter(rule => rule.version === `test-${stamp}`);
  assert.equal(imported.length, textCount);
  report.imported = imported.map(rule => ({ id: rule.id, code: rule.code, version: rule.version, text: rule.text }));
  mark("review-and-save-to-db", { count: textCount, version: `test-${stamp}` });
  const duplicateBody = { confirm: true, version: `test-${stamp}`, effectiveFrom: imported[0].effectiveFrom, effectiveTo: null, clauses: imported.map(rule => ({ code: rule.code, text: rule.text })) };
  const duplicate = await operator.request.post(root + "/api/rules", { headers: { Origin: root }, data: duplicateBody });
  assert.equal(duplicate.status(), 409);
  assert.equal((await (await operator.request.get(root + "/api/rules")).json()).clauses.length, after.length);
  mark("duplicate-import-blocked", { status: duplicate.status() });
  await operator.setViewportSize({ width: 390, height: 844 });
  await operator.reload();
  assert.equal(await operator.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await operator.screenshot({ path: `${folder}/${stamp}-mobile.png`, fullPage: true });
  mark("mobile-no-overflow");
  const participant = pages.participant;
  await participant.goto(root + "/participant/new");
  await participant.locator('[name="question"]').fill("[TEST GIẢ LẬP] Theo thể lệ kiểm thử, mã nhận quà kiểm thử là gì?");
  await participant.locator('input[type="checkbox"]').check();
  const creation = participant.waitForResponse(response => response.url() === root + "/api/cases" && response.request().method() === "POST", { timeout: 90000 });
  await participant.getByRole("button", { name: "Gửi câu hỏi", exact: true }).click();
  const response = await creation; assert.equal(response.status(), 201);
  report.caseId = (await response.json()).id;
  const detail = await (await participant.request.get(`${root}/api/cases/${report.caseId}`)).json();
  report.analysis = { status: detail.item.status, error: detail.aiError, citations: detail.citations, answer: detail.answer };
  assert.equal(detail.aiError, null);
  assert.ok(detail.citations.some(citation => imported.some(rule => rule.code === citation.code && rule.version === citation.version && rule.text.includes(citation.quote))));
  assert.equal(detail.item.status, "ANSWERED");
  assert.ok(detail.answer.includes("SENVANG42"));
  mark("gemini-cites-imported-rule", { caseId: report.caseId, status: detail.item.status, citations: detail.citations.length });
  assert.deepEqual(report.pageErrors, []);
  report.passed = true;
} catch (error) {
  report.passed = false;
  // Never retain credential values if a browser error happens during login.
  report.failure = rows.filter(row => row[4]).reduce((message, row) => message.replaceAll(row[4], "[REDACTED]"), error.message).slice(0, 1800);
  console.error(report.failure);
  process.exitCode = 1;
} finally {
  await browser.close();
  fs.writeFileSync(`${folder}/${stamp}.json`, JSON.stringify(report, null, 2) + "\n");
}
