"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { Role } from "../../domain/authority";
export function LoginForm({ role }: { role?: Role }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: form.get("username"),
          password: form.get("password"),
          portalRole: role,
        }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      router.replace(data.redirect);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể đăng nhập.");
      setBusy(false);
    }
  }
  return (
    <form onSubmit={login} className="login-form">
      <fieldset disabled={busy}>
        <label htmlFor="username">Tên đăng nhập</label>
        <input
          id="username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          required
          maxLength={80}
        />
        <label htmlFor="password">Mật khẩu</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          maxLength={200}
        />
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button disabled={busy}>
          {busy ? "Đang đăng nhập…" : "Đăng nhập"}
        </button>
      </fieldset>
    </form>
  );
}
