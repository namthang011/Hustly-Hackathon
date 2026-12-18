import { LoginForm } from "../../components/login-form";
export default function Login() {
  return (
    <main className="auth-page auth-compact">
      <section className="auth-card">
        <h1 className="detail-title">Đăng nhập LiveOps</h1>
        <LoginForm />
      </section>
    </main>
  );
}
