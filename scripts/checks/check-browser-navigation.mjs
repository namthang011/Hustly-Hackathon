// Read-only browser checks against an existing case. No notifications or workflow mutations.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(path.join(process.env.TEMP, "hustly-browser-check", "runner.cjs"));
const { chromium } = require("playwright-core");
const root = new URL(process.env.DEMO_BASE_URL || "http://localhost:3000").origin;
if (!root.startsWith("https://") && root !== "http://localhost:3000") throw new Error("Remote test requires HTTPS");
const caseId = process.argv[2];
assert.match(caseId ?? "", /^[a-f0-9-]{36}$/);
const folder = process.env.DEMO_BASE_URL ? "docs/testing/public-browser-steps" : "docs/testing/browser-steps";
fs.mkdirSync(folder, { recursive: true });
const report = { at: new Date().toISOString(), caseId, readOnly: true, checks: [] };
const rows = fs.readFileSync("demo-accounts.local.md", "utf8").split("\n").map(line => line.split("|").map(cell => cell.trim()));
const browser = await chromium.launch({ executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", headless: true });
try {
  for (const role of ["participant", "operator", "approver"]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.goto(`${root}/${role}/login`);
    await page.locator('[name="username"]').fill(role);
    await page.locator('[name="password"]').fill(rows.find(cells => cells[3] === role)[4]);
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    await page.waitForURL(`${root}/${role}`);
    const steps = role === "participant" ? ["tracking", "result"] : role === "operator" ? ["evidence", "proposal", "review", "publication"] : ["evidence", "review", "publication", "delivery"];
    for (const width of [390, 320, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(`${root}/${role}/cases/${caseId}/${steps[0]}`);
      for (let index = 0; index < steps.length; index++) {
        await page.waitForURL(url => url.pathname.endsWith("/" + steps[index]));
        const current = page.locator('.case-progress [aria-current="step"]');
        await current.waitFor();
        const bounds = await current.boundingBox();
        assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= width + 1, `${role}/${steps[index]} at ${width}px: active step clipped`);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
        report.checks.push({ role, step: steps[index], width, activeVisible: true });
        if (index < steps.length - 1) await page.getByRole("link", { name: "Bước tiếp theo →", exact: true }).last().click();
      }
      // Follow the actual previous-step links back through the entire sequence.
      for (let index = steps.length - 2; index >= 0; index--) {
        await page.getByRole("link", { name: "← Bước trước", exact: true }).click();
        await page.waitForURL(url => url.pathname.endsWith("/" + steps[index]));
      }
      // Click each progress item directly, including the final step.
      const last = steps.at(-1);
      await page.locator(`.case-progress a[href$="/${last}"]`).click();
      await page.waitForURL(url => url.pathname.endsWith("/" + last));
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      if (width !== 320) await page.screenshot({ path: `${folder}/navigation-${role}-${width}.png`, fullPage: true });
    }
    await context.close();
  }
  report.passed = true;
  console.log(JSON.stringify({ passed: true, checks: report.checks.length }));
} catch (error) {
  report.passed = false;
  report.failure = error.message.split("\n")[0];
  console.error(report.failure);
  process.exitCode = 1;
} finally {
  await browser.close();
  fs.writeFileSync(`${folder}/navigation-${report.at.replaceAll(/[:.]/g, "-")}.json`, JSON.stringify(report, null, 2) + "\n");
}
