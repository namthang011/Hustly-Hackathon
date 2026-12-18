// Read-only HTTP checks. No Gemini calls, workflow mutations, or Discord sends.
import fs from "node:fs";
import assert from "node:assert/strict";
const root = "http://localhost:3000";
const checks = [];
const rows = fs.readFileSync("demo-accounts.local.md", "utf8").split("\n").map(line => line.split("|").map(cell => cell.trim()));
for (const username of ["participant", "operator", "approver"]) {
  const row = rows.find(cells => cells[3] === username);
  const login = await fetch(root + "/api/auth/login", { method: "POST", headers: { Origin: root, "Content-Type": "application/json" }, body: JSON.stringify({ username, password: row[4] }) });
  assert.equal(login.status, 200);
  const headers = { Cookie: login.headers.get("set-cookie").split(";")[0] };
  const list = await (await fetch(root + "/api/cases", { headers })).json();
  for (const item of list.cases) {
    const base = `/${username}/cases/${item.id}`;
    const steps = username === "participant" ? ["tracking", "result"] : username === "operator" ? ["evidence", "proposal", "review", "publication"] : ["evidence", "review", "publication", "delivery"];
    for (const step of steps) {
      const response = await fetch(root + base + "/" + step, { headers });
      assert.equal(response.status, 200);
      const html = await response.text();
      assert.ok(html.includes('aria-current="step"'));
      if (step !== "evidence") assert.ok(!html.includes('name="source"'));
      if (step !== "proposal") assert.ok(!html.includes('name="rationale"'));
      if (step !== "review") assert.ok(!html.includes('name="reason"'));
      if (step !== "publication") assert.ok(!html.includes('name="confirmPublic"'));
      checks.push({ username, caseId: item.id, step, status: 200 });
    }
    assert.equal((await fetch(root + base + "/invalid-step", { headers })).status, 404);
  }
  if (username === "participant") {
    const response = await fetch(root + "/participant/new", { headers });
    assert.equal(response.status, 200);
    assert.ok((await response.text()).includes('name="question"'));
  }
}
fs.writeFileSync("docs/testing/step-screens.json", JSON.stringify({ at: new Date().toISOString(), passed: true, scope: "Read-only HTTP; existing cases and three password accounts; no visual browser check", checks }, null, 2) + "\n");
console.log(JSON.stringify({ passed: true, screenChecks: checks.length }));
