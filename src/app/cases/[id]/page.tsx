import { redirect } from "next/navigation";
import { requireUser } from "../../../server/auth/auth";
import { portalCase } from "../../../domain/portals";
export default async function Detail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await requireUser();
  const { id } = await params;
  redirect(portalCase(actor.role, id));
}
