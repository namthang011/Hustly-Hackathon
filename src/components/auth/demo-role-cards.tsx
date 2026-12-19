"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Role } from "../../domain/authority";
import { portals } from "../../domain/portals";
import { Icon } from "../layout/icon";

async function enterDemoRole(role: Role) {
  const response = await fetch("/api/auth/demo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Không thể vào phiên demo.");
  }
  return data.redirect as string;
}

export function DemoRoleCards({
  quickLoginEnabled,
}: {
  quickLoginEnabled: boolean;
}) {
  const router = useRouter();
  const [busyRole, setBusyRole] = useState<Role | null>(null);
  const [error, setError] = useState("");

  async function handleQuickEnter(role: Role) {
    if (busyRole) return;
    setBusyRole(role);
    setError("");
    try {
      const target = await enterDemoRole(role);
      router.replace(target);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể vào phiên demo.");
      setBusyRole(null);
    }
  }

  return (
    <>
      <div className="role-grid">
        {(Object.entries(portals) as [Role, (typeof portals)[Role]][]).map(
          ([role, p]) => {
            const iconName =
              role === "PARTICIPANT"
                ? "message"
                : role === "OPERATOR"
                  ? "file"
                  : "shield";
            if (!quickLoginEnabled) {
              return (
                <Link className="role-card" key={p.path} href={`${p.path}/login`}>
                  <div className="role-card-top">
                    <span className="portal-icon">
                      <Icon name={iconName} size={23} />
                    </span>
                  </div>
                  <strong>{p.label}</strong>
                  <p>{p.description}</p>
                  <span className="card-action">
                    Đăng nhập <Icon name="arrow" size={17} />
                  </span>
                </Link>
              );
            }
            return (
              <button
                type="button"
                className="role-card"
                key={p.path}
                disabled={busyRole !== null}
                onClick={() => void handleQuickEnter(role)}
              >
                <div className="role-card-top">
                  <span className="portal-icon">
                    <Icon name={iconName} size={23} />
                  </span>
                </div>
                <strong>{p.label}</strong>
                <p>{p.description}</p>
                <span className="card-action">
                  {busyRole === role
                    ? "Đang vào phiên demo…"
                    : "Vào thẳng bản demo"}{" "}
                  <Icon name="arrow" size={17} />
                </span>
              </button>
            );
          },
        )}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

export function DemoQuickLoginButton({ role }: { role: Role }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const label = portals[role].label;

  async function enter() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const target = await enterDemoRole(role);
      router.replace(target);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể vào phiên demo.");
      setBusy(false);
    }
  }

  return (
    <div className="demo-quick-box">
      <button type="button" disabled={busy} onClick={() => void enter()}>
        {busy ? "Đang mở phiên demo…" : `Vào thẳng vai ${label} (không cần mật khẩu)`}
      </button>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
