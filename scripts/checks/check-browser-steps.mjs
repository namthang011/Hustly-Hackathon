// Real Edge UI test. Requires an external playwright-core installation, not a project dependency.
// Creates one simulated case and sends one real Discord demo notification.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
if (!process.argv.includes("--confirm-discord")) throw new Error("Requires --confirm-discord");
const require = createRequire(path.join(process.env.TEMP, "hustly-browser-check", "runner.cjs"));
const { chromium } = require("playwright-core");
const root = new URL(process.env.DEMO_BASE_URL || "http://localhost:3000").origin;
if (!root.startsWith("https://") && root !== "http://localhost:3000") throw new Error("Remote test requires HTTPS");
const folder = process.env.DEMO_BASE_URL ? "docs/testing/public-browser-steps" : "docs/testing/browser-steps";
fs.mkdirSync(folder, { recursive: true });
const report = { at: new Date().toISOString(), root, browser: "Microsoft Edge headless", simulated: true, checks: [], errors: [] };
const rows = fs.readFileSync("demo-accounts.local.md", "utf8").split("\n").map(line => line.split("|").map(cell => cell.trim()));
const passwords = rows.filter(cells => ["participant", "operator", "approver"].includes(cells[3])).map(cells => cells[4]);
const safe = value => passwords.reduce((text, secret) => text.replaceAll(secret, "[REDACTED]"), String(value));
const mark = (name, details = {}) => { report.checks.push({ name, ...details }); console.log(JSON.stringify({ name, ...details })); };
let browser;
try {
  browser = await chromium.launch({ executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", headless: true });
  const pages = {};
  for (const username of ["participant", "operator", "approver"]) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    page.on("pageerror", error => report.errors.push(safe(error.message)));
    await page.goto(`${root}/${username}/login`);
    await page.locator('[name="username"]').fill(username);
    await page.locator('[name="password"]').fill(rows.find(cells => cells[3] === username)[4]);
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    await page.waitForURL(`${root}/${username}`);
    if (root.startsWith("https://")) {
      const session = (await context.cookies()).find(cookie => cookie.name === "liveops_session");
      assert.ok(session?.secure && session.httpOnly && session.sameSite === "Lax");
    }
    pages[username] = page;
    mark("password-login-ui", { role: username });
  }
  async function screen(page, step, screenshot) {
    await page.waitForURL(url => url.pathname.endsWith("/" + step));
    await page.locator('nav[aria-label="Tiến trình xử lý ca"] [aria-current="step"]').waitFor();
    const current = page.locator('nav[aria-label="Tiến trình xử lý ca"] [aria-current="step"]');
    assert.equal(await current.count(), 1);
    assert.ok((await current.getAttribute("href")).endsWith("/" + step));
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    assert.equal(overflow, false, "Page overflows viewport");
    if (screenshot) await page.screenshot({ path: `${folder}/${screenshot}.png`, fullPage: true });
    mark("screen-and-progress", { path: new URL(page.url()).pathname, step, overflow });
  }
  async function next(page, step) {
    await page.getByRole("link", { name: "Bước tiếp theo →", exact: true }).first().click();
    await screen(page, step);
  }
  async function previous(page, step) {
    await page.getByRole("link", { name: "← Bước trước", exact: true }).click();
    await screen(page, step);
  }
  const participant = pages.participant, operator = pages.operator, approver = pages.approver;
  await participant.getByRole("link", { name: "Gửi câu hỏi mới →", exact: true }).click();
  await participant.waitForURL(root + "/participant/new");
  const question = `[TEST UI ${report.at}] GIẢ LẬP: Tôi nộp bài muộn 2 phút vì hệ thống lỗi từ 23:58 ngày 19/12/2026 đến 00:02 ngày 20/12/2026. Xin xem xét ngoại lệ theo log mẫu. Đây không phải sự cố thật.`;
  await participant.locator('[name="question"]').fill(question);
  await participant.locator('input[type="checkbox"]').check();
  const createdResponse = participant.waitForResponse(response => response.url() === root + "/api/cases" && response.request().method() === "POST", { timeout: 90000 });
  await participant.getByRole("button", { name: "Gửi câu hỏi", exact: true }).click();
  const created = await createdResponse;
  assert.equal(created.status(), 201);
  report.caseId = (await created.json()).id;
  const detailResponse = await participant.request.get(`${root}/api/cases/${report.caseId}`);
  assert.equal(detailResponse.status(), 200);
  const detail = await detailResponse.json();
  mark("real-ai-analysis", { category: detail.item.category, evidence: detail.item.evidenceStatus, aiError: detail.aiError, citations: detail.citations.length, claims: detail.claims.length });
  assert.equal(detail.aiError, null);
  assert.ok(detail.citations.length > 0);
  await screen(participant, "tracking", "participant-tracking");
  await next(participant, "result");
  await previous(participant, "tracking");
  const base = role => `${root}/${role}/cases/${report.caseId}`;
  await operator.goto(base("operator"));
  await screen(operator, "evidence", "operator-evidence-before");
  await next(operator, "proposal");
  assert.equal(await operator.getByRole("button", { name: "Gửi đề xuất cho Approver" }).isEnabled(), false);
  mark("proposal-disabled-before-verification");
  await previous(operator, "evidence");
  const count = await operator.locator('form:has([name="source"])').count();
  assert.ok(count > 0);
  for (let index = 0; index < count; index++) {
    const form = operator.locator('form:has([name="source"])').nth(index);
    await form.locator('[name="source"]').fill("data/system-log.sample.json — GIẢ LẬP kiểm thử trình duyệt");
    await form.locator('[name="finding"]').fill("GIẢ LẬP: đối chiếu kịch bản log mẫu, không xác nhận sự cố ngoài đời.");
    await form.locator('[name="conclusion"]').selectOption("VERIFIED");
    const saved = operator.waitForResponse(response => response.url().endsWith("/verify") && response.request().method() === "POST");
    await form.getByRole("button", { name: "Lưu xác minh" }).click();
    assert.equal((await saved).status(), 201);
    await operator.getByRole("status").filter({ hasText: "Đã lưu thao tác" }).waitFor();
    await operator.reload();
  }
  mark("verification-ui", { count });
  await next(operator, "proposal");
  await operator.locator('[name="outcome"]').selectOption("GRANT");
  const content = "[TEST UI — GIẢ LẬP] Chấp thuận nộp muộn 2 phút trong ca demo; không áp dụng cho sự cố thật.";
  await operator.locator('[name="content"]').fill(content);
  await operator.locator('[name="rationale"]').fill("GIẢ LẬP: đã ghi nhận xác minh log mẫu; chỉ áp dụng ca demo này.");
  await operator.locator('[name="clauseIds"][value="20000000-0000-4000-8000-000000000003"]').check();
  await operator.screenshot({ path: `${folder}/operator-proposal.png`, fullPage: true });
  await operator.getByRole("button", { name: "Gửi đề xuất cho Approver" }).click();
  await screen(operator, "review", "operator-awaiting-review");
  mark("proposal-submit-auto-next");
  await approver.goto(base("approver") + "/evidence");
  await screen(approver, "evidence");
  assert.equal(await approver.locator('[name="source"]').count(), 0);
  await next(approver, "review");
  await previous(approver, "evidence");
  await next(approver, "review");
  await approver.locator('[name="decision"]').selectOption("APPROVE");
  await approver.locator('[name="reason"]').fill("GIẢ LẬP: đồng ý đề xuất dựa trên xác minh và điều khoản mẫu, chỉ cho ca demo.");
  await approver.screenshot({ path: `${folder}/approver-review.png`, fullPage: true });
  await approver.getByRole("button", { name: "Lưu quyết định" }).click();
  await screen(approver, "publication", "approver-publication");
  mark("approve-auto-next");
  await approver.locator('[name="confirmPublic"]').check();
  const publicationResponse = approver.waitForResponse(response => response.url().endsWith("/publish") && response.request().method() === "POST", { timeout: 30000 });
  await approver.getByRole("button", { name: "Phát hành quyết định và gửi Discord" }).click();
  const publication = await publicationResponse;
  assert.equal(publication.status(), 201);
  report.publication = await publication.json();
  await screen(approver, "delivery", "approver-discord");
  assert.equal(report.publication.notification.status, "SENT");
  await approver.getByText("SENT", { exact: true }).waitFor();
  mark("publish-auto-next-and-discord", { status: report.publication.notification.status });
  await previous(approver, "publication");
  await next(approver, "delivery");
  await operator.goto(base("operator"));
  await screen(operator, "publication", "operator-published");
  await participant.goto(base("participant"));
  await screen(participant, "result", "participant-result");
  await previous(participant, "tracking");
  await next(participant, "result");
  await participant.getByRole("link", { name: "Mở quyết định đã công bố →" }).click();
  await participant.waitForURL(`${root}/official/${report.caseId}`);
  assert.ok((await participant.locator("main").innerText()).includes(content));
  mark("participant-opens-public-decision");
  for (const [role, page] of Object.entries(pages)) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base(role));
    const step = role === "participant" ? "result" : role === "operator" ? "publication" : "delivery";
    await screen(page, step, `${role}-mobile`);
    const progress = page.locator(".case-progress ol");
    assert.ok(await progress.evaluate(element => element.scrollWidth >= element.clientWidth));
    mark("mobile-progress", { role, width: 390 });
  }
  assert.deepEqual(report.errors, []);
  report.passed = true;
} catch (error) {
  report.passed = false;
  report.failure = safe(error.message).slice(0, 1800);
  console.error(report.failure);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  fs.writeFileSync(`${folder}/report-${report.at.replaceAll(/[:.]/g, "-")}.json`, JSON.stringify(report, null, 2) + "\n");
}
