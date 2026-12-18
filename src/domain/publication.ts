import { z } from "zod";
export const MAX_DELIVERY_ATTEMPTS = 3;
export const publishSchema = z.object({
  confirmPublic: z.literal(true, {
    error: "Cần xác nhận nội dung sẽ được công khai.",
  }),
});
export const publicSnapshotSchema = z.object({
  outcome: z.enum(["GRANT", "DENY"]),
  clauses: z
    .array(
      z.object({ code: z.string(), text: z.string(), version: z.string() }),
    )
    .min(1),
});
export function canRetryDelivery(status: string, attempts: number) {
  return (
    (status === "FAILED" || status === "PENDING") &&
    attempts < MAX_DELIVERY_ATTEMPTS
  );
}
export function officialPath(caseId: string, revisionNo?: number) {
  const base = `/official/${encodeURIComponent(caseId)}`;
  return revisionNo === undefined ? base : `${base}?revision=${revisionNo}`;
}
