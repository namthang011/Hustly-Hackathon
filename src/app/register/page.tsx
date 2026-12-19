import Link from "next/link";
import type { Role } from "../../domain/authority";
import { visibleLoginRoles } from "../../domain/portals";
import { isRegistrationEnabled } from "../../domain/account";
import { RegisterForm } from "../../components/auth/register-form";

const ALLOWED_ROLES = new Set<Role>(visibleLoginRoles);

export const dynamic = "force-dynamic";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  const { role } = await searchParams;
  const initialRole: Role =
    role === "APPROVER"
      ? "OPERATOR"
      : role && ALLOWED_ROLES.has(role as Role)
        ? (role as Role)
        : "PARTICIPANT";
  const enabled = isRegistrationEnabled();

  return (
    <main className="auth-page auth-compact">
      <section className="auth-card">
        <Link className="back-link" href="/">
          ← Chọn vai trò
        </Link>
        <h1 className="detail-title">Tạo tài khoản test mới</h1>
        <p className="muted">
          Dành cho người thử nghiệm chưa có mật khẩu tài khoản mặc định. Quyền
          vẫn được kiểm chặt ở server theo vai trò bạn chọn.
        </p>
        {enabled ? (
          <RegisterForm initialRole={initialRole} />
        ) : (
          <p className="notice">
            Chức năng tự tạo tài khoản test đang tắt trên môi trường này. Hãy
            đăng nhập bằng tài khoản được cấp sẵn.
          </p>
        )}
        <p className="muted">
          Đã có tài khoản? <Link href="/login">Đăng nhập ngay →</Link>
        </p>
      </section>
    </main>
  );
}
