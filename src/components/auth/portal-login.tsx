import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "../../server/auth/auth";
import { portals, portalHome } from "../../domain/portals";
import type { Role } from "../../domain/authority";
import { isDemoQuickLoginEnabled } from "../../domain/account";
import { DemoQuickLoginButton } from "./demo-role-cards";
import { LoginForm } from "./login-form";
export async function PortalLogin({ role }: { role: Role }) {
  const actor = await currentUser();
  if (actor?.role === role) redirect(portalHome(role));
  const portal = portals[role];
  const quickLoginEnabled = isDemoQuickLoginEnabled();
  return (
    <main className="auth-page auth-compact">
      <section className="auth-card">
        <Link className="back-link" href="/">
          ← Chọn vai trò
        </Link>
        <h1 className="detail-title">Đăng nhập {portal.label}</h1>
        {actor && (
          <p className="notice">
            Dùng tài khoản {portal.label} để chuyển phiên.
          </p>
        )}
        {quickLoginEnabled && <DemoQuickLoginButton role={role} />}
        <LoginForm role={role} />
        <p className="muted">
          Chưa có mật khẩu?{" "}
          <Link href={`/register?role=${role}`}>Tạo tài khoản test mới →</Link>
        </p>
      </section>
    </main>
  );
}
