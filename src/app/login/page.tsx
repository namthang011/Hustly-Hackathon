import Link from "next/link";
import { LoginForm } from "../../components/auth/login-form";
export default function Login() {
  return (
    <main className="auth-page auth-compact">
      <section className="auth-card">
        <h1 className="detail-title">Đăng nhập LiveOps</h1>
        <LoginForm />
        <p className="muted">
          Chưa có mật khẩu?{" "}
          <Link href="/register">Tạo tài khoản test mới →</Link>
        </p>
      </section>
    </main>
  );
}
