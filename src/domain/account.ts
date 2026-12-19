import { z } from "zod";
import { portals } from "./portals";

export const RESERVED_USERNAMES = Object.values(portals).map((p) => p.username);

export const registerAccountSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9][a-z0-9._-]{2,31}$/,
      "Tên đăng nhập gồm 3–32 ký tự chữ thường, số, dấu chấm, gạch ngang hoặc gạch dưới.",
    )
    .refine(
      (value) => !RESERVED_USERNAMES.includes(value),
      "Tên đăng nhập này dành cho tài khoản demo mặc định. Hãy chọn tên khác.",
    ),
  name: z
    .string()
    .trim()
    .min(2, "Nhập tên hiển thị từ 2 đến 80 ký tự.")
    .max(80, "Tên hiển thị tối đa 80 ký tự."),
  role: z.enum(["PARTICIPANT", "OPERATOR", "APPROVER"]),
  password: z
    .string()
    .min(8, "Mật khẩu cần ít nhất 8 ký tự.")
    .max(128, "Mật khẩu tối đa 128 ký tự."),
  confirmTestOnly: z.literal(true, {
    error: "Cần xác nhận tài khoản chỉ dùng cho môi trường test.",
  }),
});

export const demoQuickLoginSchema = z.object({
  role: z.enum(["PARTICIPANT", "OPERATOR", "APPROVER"]),
});

export function isRegistrationEnabled(env: NodeJS.ProcessEnv = process.env) {
  return env.ALLOW_TEST_ACCOUNT_REGISTRATION !== "false";
}

export function isDemoQuickLoginEnabled(env: NodeJS.ProcessEnv = process.env) {
  return env.ALLOW_DEMO_QUICK_LOGIN !== "false";
}
