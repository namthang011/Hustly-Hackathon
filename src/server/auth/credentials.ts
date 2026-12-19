import { eq } from "drizzle-orm";
import { demoUsers } from "../../domain/demo-users";
import { portals } from "../../domain/portals";
import {
  isRegistrationEnabled,
  registerAccountSchema,
} from "../../domain/account";
import { getDb } from "../db/client";
import { testAccounts, users } from "../db/schema";
import { HttpError } from "../http/http";
import { hashPassword, verifyPassword } from "./password";

export async function authenticate(username: string, password: string) {
  const normalized = username.trim().toLowerCase();
  const builtIn = demoUsers.find(
    (u) => portals[u.role].username === normalized,
  );
  if (builtIn) {
    const encoded = process.env[`DEMO_${builtIn.role}_PASSWORD_HASH`];
    if (!encoded || !(await verifyPassword(password, encoded))) return null;
    return builtIn;
  }
  if (!process.env.DATABASE_URL) return null;
  const [account] = await getDb()
    .select({
      id: users.id,
      role: users.role,
      name: users.name,
      passwordHash: testAccounts.passwordHash,
    })
    .from(testAccounts)
    .innerJoin(users, eq(testAccounts.userId, users.id))
    .where(eq(testAccounts.username, normalized))
    .limit(1);
  if (!account || !(await verifyPassword(password, account.passwordHash))) {
    return null;
  }
  return { id: account.id, role: account.role, name: account.name };
}

function isUniqueViolation(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const code =
    "code" in error
      ? (error as { code?: unknown }).code
      : "cause" in error && error.cause && typeof error.cause === "object"
        ? (error.cause as { code?: unknown }).code
        : undefined;
  return code === "23505";
}

export async function registerTestAccount(raw: unknown) {
  if (!isRegistrationEnabled()) {
    throw new HttpError(
      403,
      "Chức năng tự tạo tài khoản test đang tạm tắt trên môi trường này.",
    );
  }
  const parsed = registerAccountSchema.safeParse(raw);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0].message);
  }
  if (!process.env.DATABASE_URL) {
    throw new HttpError(
      503,
      "Chưa kết nối cơ sở dữ liệu để tạo tài khoản test.",
    );
  }
  const { username, name, role, password } = parsed.data;
  const passwordHash = hashPassword(password);
  try {
    return await getDb().transaction(async (tx) => {
      const existing = await tx
        .select({ userId: testAccounts.userId })
        .from(testAccounts)
        .where(eq(testAccounts.username, username))
        .limit(1);
      if (existing.length) {
        throw new HttpError(
          409,
          "Tên đăng nhập đã được sử dụng. Hãy chọn tên khác.",
        );
      }
      const [createdUser] = await tx
        .insert(users)
        .values({ name, role })
        .returning({ id: users.id, name: users.name, role: users.role });
      await tx.insert(testAccounts).values({
        userId: createdUser.id,
        username,
        passwordHash,
      });
      return { ...createdUser, username };
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (isUniqueViolation(error)) {
      throw new HttpError(
        409,
        "Tên đăng nhập đã được sử dụng. Hãy chọn tên khác.",
      );
    }
    throw error;
  }
}
