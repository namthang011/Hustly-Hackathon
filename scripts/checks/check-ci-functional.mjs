// Full E2E functional & RBAC test suite for CI against a running server + PostgreSQL.
// Never prints passwords or session cookies.
import assert from "node:assert/strict";
import fs from "node:fs";

const BASE_URL = (process.env.DEMO_BASE_URL ?? "http://127.0.0.1:3000").replace(/\/+$/, "");
const FAKE_UUID = "00000000-0000-4000-8000-000000000001";

async function waitForHealth() {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.status === 200) {
        const data = await res.json();
        if (data.status === "ok" && data.database === "ok") return data;
      }
    } catch {
      // Server still booting
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("Timed out waiting for /api/health to report database: ok");
}

function readDemoCredentials() {
  const lines = fs
    .readFileSync("demo-accounts.local.md", "utf8")
    .split("\n")
    .map((line) => line.split("|").map((cell) => cell.trim()));
  const creds = {};
  for (const row of lines) {
    if (["participant", "operator", "approver"].includes(row[3]) && row[4]) {
      creds[row[3]] = row[4];
    }
  }
  for (const role of ["participant", "operator", "approver"]) {
    assert.ok(creds[role], `Missing ephemeral credential for ${role}`);
  }
  return creds;
}

async function login(username, password) {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE_URL },
    body: JSON.stringify({ username, password }),
  });
  assert.equal(res.status, 200, `Login failed for ${username} (status ${res.status})`);
  const cookie = res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .find((c) => c.startsWith("liveops_session="));
  assert.ok(cookie, `Missing session cookie for ${username}`);
  return cookie;
}

async function apiJson(method, path, { cookie, body } = {}) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (method !== "GET") {
    headers["Content-Type"] = "application/json";
    headers.Origin = BASE_URL;
  }
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

async function main() {
  // 1. Health & home route
  const health = await waitForHealth();
  assert.equal(health.status, "ok");
  assert.equal(health.database, "ok");
  console.log("PASS [1/12]: GET /api/health -> 200 (database: ok)");

  const homeRes = await fetch(`${BASE_URL}/`);
  assert.equal(homeRes.status, 200);
  console.log("PASS [2/12]: GET / -> 200");

  // 2. Unauthenticated rejection
  const unauthCase = await apiJson("POST", "/api/cases", {
    body: { question: "Câu hỏi chưa đăng nhập để kiểm tra 401", consent: true },
  });
  assert.equal(unauthCase.status, 401);
  const unauthRules = await apiJson("GET", "/api/rules");
  assert.equal(unauthRules.status, 401);
  console.log("PASS [3/12]: Unauthenticated endpoints rejected with 401");

  // 3. Authenticate all 3 roles
  const creds = readDemoCredentials();
  const participantCookie = await login("participant", creds.participant);
  const operatorCookie = await login("operator", creds.operator);
  const approverCookie = await login("approver", creds.approver);
  console.log("PASS [4/12]: Login succeeded for participant, operator, approver");

  // 4. RBAC checks across all 3 roles
  assert.equal((await apiJson("POST", `/api/cases/${FAKE_UUID}/verify`, { cookie: participantCookie, body: {} })).status, 403);
  assert.equal((await apiJson("GET", "/api/rules", { cookie: participantCookie })).status, 403);
  assert.equal((await apiJson("POST", `/api/proposals/${FAKE_UUID}/publish`, { cookie: operatorCookie, body: {} })).status, 403);
  assert.equal((await apiJson("POST", `/api/proposals/${FAKE_UUID}/decision`, { cookie: operatorCookie, body: {} })).status, 403);
  assert.equal((await apiJson("POST", "/api/cases", { cookie: approverCookie, body: { question: "Approver không được gửi câu hỏi thí sinh", consent: true } })).status, 403);

  const rulesRes = await apiJson("GET", "/api/rules", { cookie: operatorCookie });
  assert.equal(rulesRes.status, 200);
  assert.ok(Array.isArray(rulesRes.data?.clauses) && rulesRes.data.clauses.length >= 7);
  const exceptionClause = rulesRes.data.clauses.find((c) => c.code === "EXCEPTION");
  assert.ok(exceptionClause, "Seeded EXCEPTION clause missing");
  console.log(`PASS [5/12]: RBAC enforced & Operator loaded ${rulesRes.data.clauses.length} seeded clauses`);

  // 5. Participant creates case (without Gemini key in CI -> fail-safe PENDING_VERIFICATION / UNVERIFIED)
  const created = await apiJson("POST", "/api/cases", {
    cookie: participantCookie,
    body: {
      question: "[CI TEST — GIẢ LẬP] Em nộp muộn 2 phút do lỗi hệ thống, xin BTC kiểm tra log mẫu.",
      consent: true,
    },
  });
  assert.equal(created.status, 201);
  const caseId = created.data?.id;
  assert.ok(caseId, "Missing created case id");

  const detail = await apiJson("GET", `/api/cases/${caseId}`, { cookie: operatorCookie });
  assert.equal(detail.status, 200);
  assert.equal(detail.data.item.status, "PENDING_VERIFICATION");
  assert.equal(detail.data.item.evidenceStatus, "UNVERIFIED");
  assert.ok(detail.data.claims.length >= 1, "Expected at least one UNVERIFIED claim");
  console.log("PASS [6/12]: Participant created case; AI fail-safe queued UNVERIFIED claim");

  // 6. Operator blocked from GRANT before verifying claim
  const blockedGrant = await apiJson("POST", `/api/cases/${caseId}/proposals`, {
    cookie: operatorCookie,
    body: {
      outcome: "GRANT",
      content: "[CI TEST] Thử GRANT khi chưa xác minh",
      rationale: "Phải bị chặn bởi harness",
      clauseIds: [exceptionClause.id],
    },
  });
  assert.equal(blockedGrant.status, 409, "GRANT must be blocked while claim is UNVERIFIED");

  // Verify every claim as VERIFIED
  const internalSourceSecret = "CI_INTERNAL_LOG_SOURCE_DO_NOT_LEAK";
  for (const claim of detail.data.claims) {
    const verifyRes = await apiJson("POST", `/api/cases/${caseId}/verify`, {
      cookie: operatorCookie,
      body: {
        claimId: claim.id,
        source: internalSourceSecret,
        finding: "Đối chiếu log giả lập thành công trong CI.",
        conclusion: "VERIFIED",
      },
    });
    assert.equal(verifyRes.status, 201);
  }
  console.log("PASS [7/12]: Harness blocked unverified GRANT (409) and recorded Operator verification");

  // 7. Operator creates Proposal #1 -> Approver must provide reason -> Approver rejects -> returns to PENDING_VERIFICATION
  const proposal1 = await apiJson("POST", `/api/cases/${caseId}/proposals`, {
    cookie: operatorCookie,
    body: {
      outcome: "GRANT",
      content: "[CI TEST — GIẢ LẬP] Đề xuất lần 1 chưa đủ rõ ràng.",
      rationale: "Căn cứ log giả lập CI.",
      clauseIds: [exceptionClause.id],
    },
  });
  assert.equal(proposal1.status, 201);

  const missingReason = await apiJson("POST", `/api/proposals/${proposal1.data.id}/decision`, {
    cookie: approverCookie,
    body: { decision: "REJECT", reason: "" },
  });
  assert.equal(missingReason.status, 400, "Decision without reason must fail with 400");

  const rejectRes = await apiJson("POST", `/api/proposals/${proposal1.data.id}/decision`, {
    cookie: approverCookie,
    body: { decision: "REJECT", reason: "CI_INTERNAL_REJECT_REASON: Cần ghi rõ phạm vi ca." },
  });
  assert.equal(rejectRes.status, 201);

  const afterReject = await apiJson("GET", `/api/cases/${caseId}`, { cookie: operatorCookie });
  assert.equal(afterReject.data.item.status, "PENDING_VERIFICATION");
  console.log("PASS [8/12]: Approver rejection requires reason and returns case to PENDING_VERIFICATION");

  // 8. Operator creates Proposal #2 -> Approver approves -> Approver publishes Revision 1
  const rev1Content = "[CI TEST — GIẢ LẬP] Chấp thuận nộp muộn 2 phút cho ca CI (Revision 1).";
  const proposal2 = await apiJson("POST", `/api/cases/${caseId}/proposals`, {
    cookie: operatorCookie,
    body: {
      outcome: "GRANT",
      content: rev1Content,
      rationale: "Đã xác minh log giả lập và nêu rõ phạm vi.",
      clauseIds: [exceptionClause.id],
    },
  });
  assert.equal(proposal2.status, 201);

  const approveRes = await apiJson("POST", `/api/proposals/${proposal2.data.id}/decision`, {
    cookie: approverCookie,
    body: { decision: "APPROVE", reason: "CI_INTERNAL_APPROVE_REASON: Phù hợp điều khoản mẫu." },
  });
  assert.equal(approveRes.status, 201);

  const publish1 = await apiJson("POST", `/api/proposals/${proposal2.data.id}/publish`, {
    cookie: approverCookie,
    body: { confirmPublic: true },
  });
  assert.equal(publish1.status, 201);
  assert.equal(publish1.data.revisionNo, 1);

  // Duplicate publish must be rejected with 409
  const duplicatePublish = await apiJson("POST", `/api/proposals/${proposal2.data.id}/publish`, {
    cookie: approverCookie,
    body: { confirmPublic: true },
  });
  assert.equal(duplicatePublish.status, 409);
  console.log("PASS [9/12]: Approver published Revision 1 and duplicate publish blocked (409)");

  // 9. Public decision page (anonymous) renders approved content and hides internal audit notes
  const publicRes1 = await fetch(`${BASE_URL}/official/${caseId}`);
  assert.equal(publicRes1.status, 200);
  const publicHtml1 = await publicRes1.text();
  assert.ok(publicHtml1.includes(rev1Content), "Public page missing Revision 1 content");
  assert.ok(!publicHtml1.includes(internalSourceSecret), "Public page leaked internal verification source");
  assert.ok(!publicHtml1.includes("CI_INTERNAL_APPROVE_REASON"), "Public page leaked internal approval reason");
  console.log("PASS [10/12]: Public /official/:caseId renders Revision 1 without internal data leaks");

  // 10. Correction flow -> Revision 2 while Revision 1 stays immutable and readable
  const correctionRes = await apiJson("POST", `/api/cases/${caseId}/correction`, {
    cookie: operatorCookie,
    body: {},
  });
  assert.equal(correctionRes.status, 201);

  const rev2Content = "[CI TEST — GIẢ LẬP] Đính chính thời gian gia hạn ca CI (Revision 2).";
  const proposal3 = await apiJson("POST", `/api/cases/${caseId}/proposals`, {
    cookie: operatorCookie,
    body: {
      outcome: "GRANT",
      content: rev2Content,
      rationale: "Đính chính mốc thời gian theo kiểm tra bổ sung.",
      clauseIds: [exceptionClause.id],
    },
  });
  assert.equal(proposal3.status, 201);

  assert.equal(
    (await apiJson("POST", `/api/proposals/${proposal3.data.id}/decision`, {
      cookie: approverCookie,
      body: { decision: "APPROVE", reason: "Duyệt bản đính chính CI." },
    })).status,
    201,
  );

  const publish2 = await apiJson("POST", `/api/proposals/${proposal3.data.id}/publish`, {
    cookie: approverCookie,
    body: { confirmPublic: true },
  });
  assert.equal(publish2.status, 201);
  assert.equal(publish2.data.revisionNo, 2);

  const publicRev1 = await (await fetch(`${BASE_URL}/official/${caseId}?revision=1`)).text();
  const publicRev2 = await (await fetch(`${BASE_URL}/official/${caseId}?revision=2`)).text();
  assert.ok(publicRev1.includes(rev1Content), "Revision 1 history missing");
  assert.ok(publicRev2.includes(rev2Content), "Revision 2 content missing");
  console.log("PASS [11/12]: Correction created immutable Revision 2 while preserving Revision 1");

  // 11. Self-service test account registration + login + RBAC
  const customUsername = `ci_op_${Date.now()}`;
  const customPassword = "CiTestPassword123!";
  const registerRes = await fetch(`${BASE_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE_URL },
    body: JSON.stringify({
      username: customUsername,
      name: "CI Operator Tự Tạo",
      role: "OPERATOR",
      password: customPassword,
      confirmTestOnly: true,
    }),
  });
  assert.equal(registerRes.status, 201, `Expected 201 on register, got ${registerRes.status}`);
  const registerData = await registerRes.json();
  assert.equal(registerData.redirect, "/operator");

  // Duplicate username must fail with 409
  const duplicateReg = await apiJson("POST", "/api/auth/register", {
    body: {
      username: customUsername,
      name: "Duplicate",
      role: "OPERATOR",
      password: customPassword,
      confirmTestOnly: true,
    },
  });
  assert.equal(duplicateReg.status, 409, "Expected 409 on duplicate test account username");

  // Re-login with newly created DB test account & verify OPERATOR RBAC
  const customCookie = await login(customUsername, customPassword);
  assert.equal((await apiJson("GET", "/api/rules", { cookie: customCookie })).status, 200);
  assert.equal((await apiJson("POST", `/api/proposals/${FAKE_UUID}/publish`, { cookie: customCookie, body: {} })).status, 403);

  // 1-click demo quick-login returns signed session cookie with enforced RBAC
  const quickRes = await fetch(`${BASE_URL}/api/auth/demo`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE_URL },
    body: JSON.stringify({ role: "APPROVER" }),
  });
  assert.equal(quickRes.status, 200, `Expected 200 on 1-click demo login, got ${quickRes.status}`);
  const quickCookie = quickRes.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .find((c) => c.startsWith("liveops_session="));
  assert.ok(quickCookie, "Missing session cookie on 1-click demo login");
  assert.equal((await apiJson("POST", "/api/cases", { cookie: quickCookie, body: { question: "Approver không thể tạo ca thí sinh", consent: true } })).status, 403);
  console.log("PASS [12/12]: Self-service registration, 1-click demo login, and RBAC verified");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
