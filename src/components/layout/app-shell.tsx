"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import type { Actor } from "../../domain/authority";
import { portals, portalHome } from "../../domain/portals";
import { LogoutButton } from "../auth/logout-button";
import { Icon, type IconName } from "./icon";

type SidebarLinkItem = {
  href: string;
  label: string;
  icon: IconName;
  matchPath?: string;
  matchTab?: string;
  isDefaultTab?: boolean;
};

function isLinkActive(
  link: SidebarLinkItem,
  path: string,
  currentTab: string | null,
): boolean {
  if (link.matchTab && link.matchPath) {
    if (path !== link.matchPath) return false;
    if (currentTab) return currentTab === link.matchTab;
    return Boolean(link.isDefaultTab);
  }
  return path === link.href;
}

function SidebarNavInner({
  links,
  path,
  onNavigate,
}: {
  links: SidebarLinkItem[];
  path: string;
  onNavigate: () => void;
}) {
  const searchParams = useSearchParams();
  const currentTab = searchParams?.get("tab") ?? null;

  return (
    <nav aria-label="Menu vai trò">
      {links.map((link) => {
        const active = isLinkActive(link, path, currentTab);
        return (
          <Link
            className={active ? "sidebar-link active" : "sidebar-link"}
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            onClick={onNavigate}
          >
            <Icon name={link.icon} size={18} />
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

function SidebarNavFallback({
  links,
  path,
  onNavigate,
}: {
  links: SidebarLinkItem[];
  path: string;
  onNavigate: () => void;
}) {
  return (
    <nav aria-label="Menu vai trò">
      {links.map((link) => {
        const active = isLinkActive(link, path, null);
        return (
          <Link
            className={active ? "sidebar-link active" : "sidebar-link"}
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            onClick={onNavigate}
          >
            <Icon name={link.icon} size={18} />
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function AppShell({
  actor,
  children,
}: {
  actor: (Actor & { name: string }) | null;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [light, setLight] = useState(true);
  const withSidebar =
    !!actor &&
    !path.endsWith("/login") &&
    path !== "/register" &&
    !path.startsWith("/official/");
  const home = actor ? portalHome(actor.role) : "/";
  const links: SidebarLinkItem[] = actor
    ? actor.role === "PARTICIPANT"
      ? [
          {
            href: "/participant?tab=contests",
            label: "Khám phá cuộc thi",
            icon: "grid",
            matchPath: "/participant",
            matchTab: "contests",
            isDefaultTab: true,
          },
          {
            href: "/participant?tab=trending",
            label: "Cuộc thi đang nổi",
            icon: "check",
            matchPath: "/participant",
            matchTab: "trending",
          },
          { href: "/participant/new", label: "AI support", icon: "robot" },
          {
            href: "/participant?tab=discord",
            label: "Kênh Discord",
            icon: "message",
            matchPath: "/participant",
            matchTab: "discord",
          },
          {
            href: "/participant?tab=history",
            label: "Lịch sử câu hỏi",
            icon: "history",
            matchPath: "/participant",
            matchTab: "history",
          },
        ]
      : [
          {
            href: `${home}?tab=cases`,
            label: "Cần BTC phản hồi",
            icon: "message",
            matchPath: home,
            matchTab: "cases",
            isDefaultTab: true,
          },
          {
            href: `${home}?tab=ai-cache`,
            label: "Bộ nhớ AI Cache",
            icon: "robot",
            matchPath: home,
            matchTab: "ai-cache",
          },
          {
            href: `${home}?tab=trending`,
            label: "Cuộc thi đang nổi",
            icon: "file",
            matchPath: home,
            matchTab: "trending",
          },
          {
            href: `${home}?tab=contests`,
            label: "Cuộc thi",
            icon: "grid",
            matchPath: home,
            matchTab: "contests",
          },
          {
            href: "/operator/create-contest",
            label: "Tạo cuộc thi (Agent)",
            icon: "robot",
          },
          {
            href: "/operator/discord",
            label: "Quản lý Discord",
            icon: "external",
          },
          {
            href: "/monitor",
            label: "Monitor Harness",
            icon: "check" as const,
          },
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
            <Suspense
              fallback={
                <SidebarNavFallback
                  links={links}
                  path={path}
                  onNavigate={() => setMenuOpen(false)}
                />
              }
            >
              <SidebarNavInner
                links={links}
                path={path}
                onNavigate={() => setMenuOpen(false)}
              />
            </Suspense>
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
