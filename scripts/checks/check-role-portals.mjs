import fs from "node:fs";
import assert from "node:assert/strict";
const root = "http://localhost:3000";
const rows = fs
  .readFileSync("demo-accounts.local.md", "utf8")
  .split("\n")
  .map((line) => line.split("|").map((cell) => cell.trim()));
const accounts = [
  { role: "PARTICIPANT", username: "participant", path: "/participant" },
  { role: "OPERATOR", username: "operator", path: "/operator" },
  { role: "APPROVER", username: "approver", path: "/approver" },
];
const checks = [];
let publishedCaseId = null;
const record = (name, data) => {
  checks.push({ name, ...data });
  console.log(JSON.stringify({ name, ...data }));
};
const post = async (url, body, cookie = "") =>
  fetch(root + url, {
    method: "POST",
    headers: {
      Origin: root,
      "Content-Type": "application/json",
      Cookie: cookie,
    },
    body: JSON.stringify(body),
  });
try {
  const bypass = await post("/api/auth/login", {
    userId: "10000000-0000-4000-8000-000000000003",
  });
  assert.equal(bypass.status, 400);
  record("old-userId-login-blocked", { status: bypass.status });
  const bad = await post("/api/auth/login", {
    username: "approver",
    password: "invalid-test-password",
  });
  assert.equal(bad.status, 401);
  record("wrong-password-blocked", { status: bad.status });
  for (const account of accounts) {
    const row = rows.find((r) => r[3] === account.username);
    assert.ok(row, "Account file missing row");
    const password = row[4];
    const anon = await fetch(root + account.path);
    assert.equal(new URL(anon.url).pathname, account.path + "/login");
    const login = await post("/api/auth/login", {
      username: account.username,
      password,
      portalRole: account.role,
    });
    assert.equal(login.status, 200);
    assert.equal((await login.json()).redirect, account.path);
    const cookie = login.headers.get("set-cookie").split(";")[0];
    const own = await fetch(root + account.path, {
      headers: { Cookie: cookie },
    });
    assert.equal(own.status, 200);
    assert.equal(new URL(own.url).pathname, account.path);
    const html = await own.text();
    assert.ok(!html.includes("Chưa tải được"), "Database unavailable");
    for (const other of accounts.filter((a) => a.role !== account.role)) {
      const response = await fetch(root + other.path, {
        headers: { Cookie: cookie },
      });
      assert.equal(new URL(response.url).pathname, account.path);
    }
    const wrongPortal = await post("/api/auth/login", {
      username: account.username,
      password,
      portalRole: accounts.find((a) => a.role !== account.role).role,
    });
    assert.equal(wrongPortal.status, 403);
    const queue = await fetch(root + "/queue", { headers: { Cookie: cookie } });
    assert.equal(new URL(queue.url).pathname, account.path);
    const list = await fetch(root + "/api/cases", {
      headers: { Cookie: cookie },
    });
    assert.equal(list.status, 200);
    const data = await list.json();
    publishedCaseId ||= data.cases.find(item => item.status === "PUBLISHED")?.id ?? null;
    if (data.cases.length) {
      const id = data.cases[0].id;
      const detail = await fetch(root + `${account.path}/cases/${id}`, {
        headers: { Cookie: cookie },
      });
      assert.equal(detail.status, 200);
      assert.ok(new URL(detail.url).pathname.startsWith(`${account.path}/cases/${id}/`));
      const legacy = await fetch(root + `/cases/${id}`, {
        headers: { Cookie: cookie },
      });
      assert.ok(new URL(legacy.url).pathname.startsWith(`${account.path}/cases/${id}/`));
    }
    if (account.role !== "APPROVER") {
      const forbidden = await post(
        "/api/proposals/30000000-0000-4000-8000-000000000001/decision",
        { decision: "APPROVE", reason: "Portal permission test" },
        cookie,
      );
      assert.equal(forbidden.status, 403);
    }
    record("role-portal", {
      role: account.role,
      login: 200,
      ownPortal: 200,
      otherPortalsRedirected: true,
      wrongPortalLogin: 403,
      legacyRedirect: true,
      caseCount: data.cases.length,
    });
  }
  if (publishedCaseId) {
    const publicPage = await fetch(root + `/official/${publishedCaseId}`);
    assert.equal(publicPage.status, 200);
    record("public-decision-still-anonymous", { status: 200, caseId: publishedCaseId });
  } else record("public-decision-check", { skipped: "Chưa có ca đã phát hành trong DB; không tạo dữ liệu để vượt kiểm tra." });
  fs.mkdirSync("docs/testing", { recursive: true });
  fs.writeFileSync(
    "docs/testing/role-portals.json",
    JSON.stringify(
      {
        at: new Date().toISOString(),
        scope:
          "Real local login and pages; no AI calls, notifications, or business data mutations",
        passed: true,
        checks,
      },
      null,
      2,
    ) + "\n",
  );
} catch (e) {
  console.error("Portal check failed:", e.message);
  process.exitCode = 1;
}
