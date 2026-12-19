import Link from "next/link";
import { isDemoQuickLoginEnabled } from "../../domain/account";
import { DemoQuickLoginButton } from "../../components/auth/demo-role-cards";
import { LoginForm } from "../../components/auth/login-form";

export const dynamic = "force-dynamic";

export default function Login() {
  const quickLoginEnabled = isDemoQuickLoginEnabled();
  return (
    <main className="auth-page auth-compact">
      <section className="auth-card">
        <Link className="back-link" href="/">
          ← Chọn vai trò
        </Link>
        <h1 className="detail-title">Đăng nhập LiveOps</h1>
        {quickLoginEnabled && (
          <div className="demo-quick-box">
            <DemoQuickLoginButton role="PARTICIPANT" />
            <DemoQuickLoginButton role="OPERATOR" />
            <DemoQuickLoginButton role="APPROVER" />
          </div>
        )}
        <LoginForm />
        <p className="muted">
          Chưa có mật khẩu?{" "}
          <Link href="/register">Tạo tài khoản test mới →</Link>
        </p>
      </section>
    </main>
  );
}
