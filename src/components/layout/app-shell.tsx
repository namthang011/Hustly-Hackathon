"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { Actor } from "../../domain/authority";
import { portals, portalHome } from "../../domain/portals";
import { LogoutButton } from "../auth/logout-button";
import { Icon, type IconName } from "./icon";
export function AppShell({
  actor,
  children,
}: {
  actor: (Actor & { name: string }) | null;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [light, setLight] = useState(false);
  const withSidebar =
    !!actor &&
    !path.endsWith("/login") &&
    path !== "/register" &&
    !path.startsWith("/official/");
  const home = actor ? portalHome(actor.role) : "/";
  const links: { href: string; label: string; icon: IconName }[] = actor
    ? [
        { href: home, label: "Tổng quan", icon: "grid" },
        {
          href:
            home + (actor.role === "PARTICIPANT" ? "/new" : "#cases"),
          label: actor.role === "PARTICIPANT" ? "Gửi câu hỏi" : "Ca cần xử lý",
          icon: "message",
        },
        {
          href: home + (actor.role === "PARTICIPANT" ? "#cases" : "#published"),
          label: actor.role === "PARTICIPANT" ? "Ca của tôi" : "Ca đã công bố",
          icon: "history",
        },
        ...(actor.role === "OPERATOR" ? [{ href: "/operator/rules", label: "Quản lý thể lệ", icon: "shield" as const }] : []),
      ]
    : [];
  return (
    <>
      <a className="skip-link" href="#content">
        Đi đến nội dung
      </a>
      <header className="topbar">
        <div className="topbar-brand">
          {withSidebar && (
            <button
              className="icon-button mobile-menu"
              aria-label="Mở menu điều hướng"
              aria-expanded={menuOpen}
              aria-controls="workspace-menu"
              onClick={() => setMenuOpen(!menuOpen)}
            >
              <Icon name="menu" />
            </button>
          )}
          <Link
            className="wordmark"
            href={home}
            aria-label="Hustly LiveOps - Trang chủ"
          >
            hustly<span className="brand-dot">.</span>space
          </Link>
          <span className="product-tag">liveops</span>
        </div>
        <nav className="topbar-actions" aria-label="Điều hướng chính">
          <span className="demo-status">
            <i />
            Môi trường test
          </span>
          <button
            className="icon-button"
            aria-label={
              light ? "Chuyển sang giao diện tối" : "Chuyển sang giao diện sáng"
            }
            onClick={() => {
              document.documentElement.dataset.theme = light ? "dark" : "light";
              setLight(!light);
            }}
          >
            <Icon name={light ? "moon" : "sun"} />
          </button>
          {actor ? (
            <>
              <span className="account-chip">
                <span className="avatar">{actor.name.slice(0, 1)}</span>
                <span>{portals[actor.role].label}</span>
              </span>
              <LogoutButton />
            </>
          ) : (
            <Link className="button secondary small-button" href="/login">
              Đăng nhập <Icon name="arrow" size={16} />
            </Link>
          )}
        </nav>
      </header>
      <div className={withSidebar ? "app-frame with-sidebar" : "app-frame"}>
        {withSidebar && (
          <aside
            id="workspace-menu"
            className={`sidebar ${menuOpen ? "is-open" : ""}`}
            aria-label="Khu vực làm việc"
          >
            <div className="workspace-card">
              <span className="workspace-icon">
                <Icon
                  name={actor.role === "PARTICIPANT" ? "message" : "shield"}
                />
              </span>
              <div>
                <strong>{portals[actor.role].label}</strong>
                <small>Hustly LiveOps</small>
              </div>
              <span className="status-dot" />
            </div>
            <p className="sidebar-caption">KHÔNG GIAN LÀM VIỆC</p>
            <nav aria-label="Menu vai trò">
              {links.map((link) => (
                <Link
                  className={
                    path === link.href
                      ? "sidebar-link active"
                      : "sidebar-link"
                  }
                  key={link.href}
                  href={link.href}
                  aria-current={
                    path === link.href ? "page" : undefined
                  }
                  onClick={() => setMenuOpen(false)}
                >
                  <Icon name={link.icon} size={18} />
                  {link.label}
                </Link>
              ))}
            </nav>
            <a
              className="sidebar-external"
              href="https://www.hustlyspace.com"
              target="_blank"
              rel="noreferrer"
            >
              Mở hustly.space <Icon name="external" size={15} />
            </a>
          </aside>
        )}
        <div className="content-column" id="content" tabIndex={-1}>
          {children}
          <footer className="site-footer">
            <span>
              <b>hustly.space</b> <span className="footer-divider">/</span>{" "}
              LiveOps
            </span>
            <span>Bản thử nghiệm · Chưa tích hợp hustlyspace</span>
          </footer>
        </div>
      </div>
    </>
  );
}
