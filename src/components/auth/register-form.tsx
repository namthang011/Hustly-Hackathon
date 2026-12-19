"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { Role } from "../../domain/authority";
import { portals, visibleLoginRoles } from "../../domain/portals";

export function RegisterForm({
  initialRole = "PARTICIPANT",
}: {
  initialRole?: Role;
}) {
  const router = useRouter();
  const safeInitialRole: Role = visibleLoginRoles.includes(initialRole)
    ? initialRole
    : initialRole === "APPROVER"
      ? "OPERATOR"
      : "PARTICIPANT";
  const [role, setRole] = useState<Role>(safeInitialRole);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    const confirmPassword = String(form.get("confirmPassword") ?? "");
    if (password !== confirmPassword) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: form.get("username"),
          name: form.get("name"),
          role,
          password,
          confirmTestOnly: form.get("confirmTestOnly") === "on",
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      router.replace(data.redirect);
      router.refresh();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Không thể tạo tài khoản test.",
      );
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="login-form">
      <fieldset disabled={busy}>
        <label htmlFor="reg-role">Vai trò thử nghiệm</label>
        <select
          id="reg-role"
          name="role"
          value={role}
          onChange={(e) => setRole(e.target.value as Role)}
        >
          {visibleLoginRoles.map((r) => (
            <option key={r} value={r}>
              {portals[r].label} — {portals[r].description}
            </option>
          ))}
        </select>

        <label htmlFor="reg-name">Tên hiển thị</label>
        <input
          id="reg-name"
          name="name"
          required
          minLength={2}
          maxLength={80}
          placeholder="Ví dụ: Thí sinh test 01"
        />

        <label htmlFor="reg-username">Tên đăng nhập</label>
        <input
          id="reg-username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          required
          minLength={3}
          maxLength={32}
          pattern="[a-zA-Z0-9][a-zA-Z0-9._\-]{2,31}"
          placeholder="Ví dụ: tester01 (không dùng participant/operator)"
        />

        <label htmlFor="reg-password">Mật khẩu (tối thiểu 8 ký tự)</label>
        <input
          id="reg-password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
        />

        <label htmlFor="reg-confirm">Nhập lại mật khẩu</label>
        <input
          id="reg-confirm"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
        />

        <label className="checkbox">
          <input name="confirmTestOnly" type="checkbox" required />
          Tôi xác nhận đây là tài khoản thử nghiệm trên môi trường test, không dùng mật khẩu thật của hustlyspace.
        </label>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <button disabled={busy}>
          {busy ? "Đang tạo tài khoản…" : "Tạo tài khoản test và đăng nhập"}
        </button>
      </fieldset>
    </form>
  );
}
