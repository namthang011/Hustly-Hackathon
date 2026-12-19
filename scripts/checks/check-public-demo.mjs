// Audit an already-published public demo case. No messages or new business records.
import fs from "node:fs";
import assert from "node:assert/strict";
import { parseEnv } from "node:util";
import postgres from "postgres";
const env = parseEnv(fs.readFileSync(".env.production.local", "utf8").replace(/^\uFEFF/, ""));
const root = new URL(env.APP_URL).origin;
assert.equal(new URL(root).protocol, "https:");
const folder = "docs/testing/public-browser-steps";
const latest = fs.readdirSync(folder).filter(file => file.startsWith("report-")).sort().at(-1);
const live = JSON.parse(fs.readFileSync(`${folder}/${latest}`, "utf8"));
assert.equal(live.passed, true);
assert.equal(live.root, root);
const caseId = live.caseId;
const report = { at: new Date().toISOString(), root, caseId, checks: [] };
const rows = fs.readFileSync("demo-accounts.local.md", "utf8").split("\n").map(line => line.split("|").map(cell => cell.trim()));
const cookies = {};
const post = (url, cookie, body) => fetch(root + url, { method: "POST", headers: { Origin: root, "Content-Type": "application/json", Cookie: cookie || "" }, body: JSON.stringify(body) });
const mark = (name, details = {}) => { report.checks.push({ name, ...details }); console.log(JSON.stringify({ name, ...details })); };
const sql = postgres(env.DATABASE_URL, { max: 1, connect_timeout: 15 });
try {
  for (const username of ["participant", "operator", "approver"]) {
    const response = await post("/api/auth/login", "", { username, password: rows.find(row => row[3] === username)[4] });
    assert.equal(response.status, 200);
    cookies[username] = response.headers.get("set-cookie").split(";")[0];
  }
  const records = await sql`select c.created_by as participant_id, p.created_by as operator_id,
    a.approver_id, a.reason, r.revision_no, r.content, d.status, d.attempts, d.sent_at,
    p.id as proposal_id from cases c join proposals p on p.case_id=c.id
    join approvals a on a.proposal_id=p.id join published_revisions r on r.approval_id=a.id
    join deliveries d on d.revision_id=r.id where c.id=${caseId}`;
  assert.equal(records.length, 1);
  const audit = records[0];
  assert.equal(new Set([audit.participant_id, audit.operator_id, audit.approver_id]).size, 3);
  assert.equal(audit.status, "SENT");
  assert.equal(audit.attempts, 1);
  assert.ok(audit.sent_at && audit.reason);
  report.databaseAudit = audit;
  mark("cloud-db-three-actors-and-sent", { status: audit.status, attempts: audit.attempts });
  const mutations = [
    ["participant-cannot-verify", `/api/cases/${caseId}/verify`, cookies.participant, {}, 403],
    ["operator-cannot-approve", `/api/proposals/${audit.proposal_id}/decision`, cookies.operator, { decision: "APPROVE", reason: "TEST" }, 403],
    ["operator-cannot-publish", `/api/proposals/${audit.proposal_id}/publish`, cookies.operator, { confirmPublic: true }, 403],
    ["approval-requires-reason", `/api/proposals/${audit.proposal_id}/decision`, cookies.approver, { decision: "APPROVE", reason: " " }, 400],
    ["publication-not-duplicated", `/api/proposals/${audit.proposal_id}/publish`, cookies.approver, { confirmPublic: true }, 409],
    ["sent-notification-not-repeated", `/api/deliveries/${live.publication.deliveryId}/retry`, cookies.approver, {}, 409],
    ["anonymous-cannot-submit", "/api/cases", "", { question: "[TEST] unauthorized", consent: true }, 401],
  ];
  for (const [name, url, cookie, body, expected] of mutations) {
    const response = await post(url, cookie, body);
    assert.equal(response.status, expected, name);
    mark(name, { status: response.status });
  }
  const officialLink = `${root}/official/${caseId}?revision=1`;
  const publicPage = await fetch(officialLink);
  assert.equal(publicPage.status, 200);
  const html = await publicPage.text();
  assert.ok(html.includes("[TEST UI"));
  assert.ok(!html.includes("data/system-log.sample.json"));
  assert.ok(!html.includes(audit.reason));
  const preservedLink = new URL(`/official/${caseId}?revision=1`, env.APP_URL).toString();
  assert.equal(preservedLink, officialLink);
  report.discordOfficialUrl = preservedLink;
  report.discordVerification = "Production APP_URL + revision link construction and Discord SENT; message body not read back";
  mark("anonymous-public-decision-and-cloud-discord-url", { url: preservedLink, status: publicPage.status });
  const source = parseEnv(fs.readFileSync(".env.local", "utf8").replace(/^\uFEFF/, ""));
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(new URL(source.DATABASE_URL).hostname));
  assert.equal(source.APP_URL, "http://localhost:3000");
  mark("local-environment-preserved");
  report.passed = true;
} catch (error) {
  report.passed = false;
  report.failure = error.message.split("\n")[0];
  console.error(report.failure);
  process.exitCode = 1;
} finally {
  await sql.end();
  fs.writeFileSync(`${folder}/audit.json`, JSON.stringify(report, null, 2) + "\n");
}
