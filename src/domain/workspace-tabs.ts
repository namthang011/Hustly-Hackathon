export type ParticipantTab = "contests" | "trending" | "discord" | "history";

export function parseParticipantTab(
  raw: string | string[] | undefined,
): ParticipantTab {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (
    value === "contests" ||
    value === "trending" ||
    value === "discord" ||
    value === "history"
  ) {
    return value;
  }
  return "contests";
}

export type StaffTab = "cases" | "ai-cache" | "trending" | "contests";

export function parseStaffTab(raw: string | string[] | undefined): StaffTab {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (
    value === "cases" ||
    value === "ai-cache" ||
    value === "trending" ||
    value === "contests"
  ) {
    return value;
  }
  return "cases";
}
