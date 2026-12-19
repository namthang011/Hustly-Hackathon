import { redirect } from "next/navigation";
import { requireUser } from "../../server/auth/auth";
import { portalHome } from "../../domain/portals";
export default async function Queue() {
  const actor = await requireUser();
  redirect(portalHome(actor.role));
}
