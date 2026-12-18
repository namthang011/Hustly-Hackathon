export type Role = "PARTICIPANT" | "OPERATOR" | "APPROVER";
export interface Actor {
  id: string;
  role: Role;
}
export function canReadCase(actor: Actor, owner: string) {
  return (
    actor.role === "OPERATOR" ||
    actor.role === "APPROVER" ||
    (actor.role === "PARTICIPANT" && actor.id === owner)
  );
}
export function canAct(
  actor: Actor,
  action: "verify" | "propose" | "approve" | "publish",
  proposerId?: string,
) {
  if (action === "verify" || action === "propose")
    return actor.role === "OPERATOR";
  return (
    actor.role === "APPROVER" &&
    (action !== "approve" || (!!proposerId && actor.id !== proposerId))
  );
}
