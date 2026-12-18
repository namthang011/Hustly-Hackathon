import fs from "node:fs";
import { randomBytes, scryptSync } from "node:crypto";
const envPath = ".env.local";
const accountPath = "demo-accounts.local.md";
const roles = [
  { role: "PARTICIPANT", username: "participant", path: "/participant" },
  { role: "OPERATOR", username: "operator", path: "/operator" },
  { role: "APPROVER", username: "approver", path: "/approver" },
];
let text = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
const configured = roles.every((r) =>
  new RegExp(`^DEMO_${r.role}_PASSWORD_HASH=.+$`, "m").test(text),
);
if (configured) {
  console.log(
    "Các tài khoản đã được cấu hình; không đổi mật khẩu. Xem demo-accounts.local.md nếu file còn tồn tại.",
  );
  process.exit(0);
}
if (
  roles.some((r) =>
    new RegExp(`^DEMO_${r.role}_PASSWORD_HASH=.+$`, "m").test(text),
  )
)
  throw new Error(
    "Đang có cấu hình tài khoản một phần; dừng để tránh ghi đè mật khẩu.",
  );
if (fs.existsSync(accountPath))
  throw new Error("File tài khoản đã tồn tại; dừng để tránh ghi đè.");
const rows = [];
for (const r of roles) {
  const password = randomBytes(15).toString("base64url");
  const salt = randomBytes(16).toString("hex");
  const hash = `scrypt:${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
  const key = `DEMO_${r.role}_PASSWORD_HASH`;
  if (new RegExp(`^${key}=.*$`, "m").test(text))
    text = text.replace(new RegExp(`^${key}=.*$`, "m"), `${key}=${hash}`);
  else text += `\n${key}=${hash}\n`;
  rows.push({ ...r, password });
}
fs.writeFileSync(
  accountPath,
  "# Tài khoản test LiveOps trên máy này\n\nKhông commit hoặc chia sẻ công khai. Không dùng để đăng nhập hustlyspace.\n\n| Vai trò | URL | Tên đăng nhập | Mật khẩu |\n|---|---|---|---|\n" +
    rows
      .map(
        (r) =>
          `| ${r.role} | http://localhost:3000${r.path}/login | ${r.username} | ${r.password} |`,
      )
      .join("\n") +
    "\n",
  { flag: "wx" },
);
fs.writeFileSync(envPath, text);
console.log(
  "Đã tạo 3 tài khoản riêng. Mật khẩu nằm trong demo-accounts.local.md (gitignored); khởi động lại server để nạp hash.",
);
