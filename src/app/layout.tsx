import { currentUser } from "../server/auth/auth";
import { AppShell } from "../components/layout/app-shell";
import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Hustly LiveOps",
  description: "Điều phối quyết định cuộc thi",
};
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const actor = await currentUser();
  return (
    <html lang="vi" data-theme="dark" data-scroll-behavior="smooth">
      <body>
        <AppShell actor={actor}>{children}</AppShell>
      </body>
    </html>
  );
}
