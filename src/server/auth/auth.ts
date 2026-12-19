import type { Role } from "../../domain/authority";
import { portalHome } from "../../domain/portals";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { readSession, sessionSecret, SESSION_COOKIE } from "./session";
export async function currentUser() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    return readSession(token, sessionSecret());
  } catch {
    return null;
  }
}
export async function requireUser() {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requirePortal(role: Role) {
  const actor = await currentUser();
  if (!actor) redirect(`${portalHome(role)}/login`);
  if (actor.role !== role) redirect(portalHome(actor.role));
  return actor;
}
