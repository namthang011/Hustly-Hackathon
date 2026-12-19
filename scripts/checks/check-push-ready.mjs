// Read-only Git candidate scan. Never stages, commits, pushes, or prints secrets.
import fs from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";
import { execFileSync } from "node:child_process";
import { PDFParse } from "pdf-parse";

const report = { at: new Date().toISOString(), candidatesScanned: 0, ignoredPrivatePaths: [], findings: [], deletedTrackedFiles: [] };
const secrets = [];
const secretKeys = /^(DATABASE_URL(?:_UNPOOLED)?|POSTGRES_URL(?:_NON_POOLING)?|GEMINI_API_KEY|DISCORD_WEBHOOK_URL|DISCORD_BOT_TOKEN|RESEND_API_KEY|SESSION_SECRET|DEMO_\w+_PASSWORD_HASH)$/;
for (const file of [".env.local", ".env.production.local"]) {
  if (!fs.existsSync(file)) continue;
  const env = parseEnv(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  for (const [key, value] of Object.entries(env)) if (secretKeys.test(key) && value.length >= 8) secrets.push({ label: key, value });
}
if (fs.existsSync("demo-accounts.local.md")) {
  const rows = fs.readFileSync("demo-accounts.local.md", "utf8").split("\n").map(line => line.split("|").map(cell => cell.trim()));
  for (const row of rows) if (["participant", "operator", "approver"].includes(row[3])) secrets.push({ label: "DEMO_PASSWORD", value: row[4] });
}
const candidates = [...new Set(execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "--deduplicate", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean))];
const forbidden = /(?:^|\/)(?:\.env(?:\..*)?|demo-accounts\.local\.md|\.vercel|\.local-archive|\.local-reference)(?:\/|$)/;
const patterns = [
  ["GOOGLE_API_KEY", /AIza[0-9A-Za-z_-]{30,}/],
  ["RESEND_API_KEY", /\bre_[0-9A-Za-z_]{20,}\b/],
  ["DISCORD_WEBHOOK", /https:\/\/(?:discord|discordapp)\.com\/api\/(?:v\d+\/)?webhooks\/\d{15,}\/[A-Za-z0-9_-]{30,}/],
  ["PRIVATE_KEY", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ["BOOKLET_SHARED_ACCOUNT", /hustlytest(?:\d+|\[s[^\]]+\])@?/iu],
];
function scan(file, text) {
  for (const secret of secrets) if (text.includes(secret.value)) report.findings.push({ file, type: secret.label });
  for (const [label, pattern] of patterns) if (pattern.test(text)) report.findings.push({ file, type: label });
}
for (const file of candidates) {
  if (!fs.existsSync(file)) { report.deletedTrackedFiles.push(file); continue; }
  if (file !== ".env.example" && forbidden.test(file)) report.findings.push({ file, type: "PRIVATE_FILE_IN_GIT_CANDIDATES" });
  report.candidatesScanned++;
  const bytes = fs.readFileSync(file);
  scan(file, bytes.toString("utf8"));
  if (path.extname(file).toLowerCase() === ".pdf") {
    const parser = new PDFParse({ data: new Uint8Array(bytes), isEvalSupported: false });
    try { scan(file, (await parser.getText()).text); }
    catch { report.findings.push({ file, type: "PDF_CONTENT_NOT_VERIFIED" }); }
    finally { await parser.destroy(); }
  }
}
for (const target of [".env.local", ".env.production.local", "demo-accounts.local.md", ".vercel/project.json", ".local-reference/HACK@HUSTLY-Booklet.pdf", ".local-archive/cleanup-moves.json"]) {
  if (!fs.existsSync(target)) continue;
  try { execFileSync("git", ["check-ignore", "--quiet", "--", target]); report.ignoredPrivatePaths.push(target); }
  catch { report.findings.push({ file: target, type: "PRIVATE_PATH_NOT_IGNORED" }); }
}
report.findings = [...new Map(report.findings.map(finding => [`${finding.file}:${finding.type}`, finding])).values()];
report.passed = report.findings.length === 0;
report.scope = "Current working-tree Git candidates and known local secret values; not a certification of old Git history or unknown secrets.";
fs.mkdirSync("docs/testing", { recursive: true });
fs.writeFileSync("docs/testing/push-readiness.json", JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ passed: report.passed, candidatesScanned: report.candidatesScanned, ignoredPrivatePaths: report.ignoredPrivatePaths.length, findings: report.findings }));
if (!report.passed) process.exitCode = 1;
