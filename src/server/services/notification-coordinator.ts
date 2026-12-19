import { sendDiscord } from "./discord";
import { isEmailConfigured, sendEmailNotification } from "./email";

export type NotificationChannel = "DISCORD" | "EMAIL";
export type DeliveryOutcome = { status: "SENT" | "FAILED"; error: string | null };

export function plannedNotificationChannels(
  env: NodeJS.ProcessEnv = process.env,
): NotificationChannel[] {
  return isEmailConfigured(env) ? ["DISCORD", "EMAIL"] : ["DISCORD"];
}

export async function dispatchNotificationChannel(
  channel: string,
  payload: {
    caseId: string;
    revisionNo: number;
    content: string;
    outcome?: string;
  },
): Promise<DeliveryOutcome> {
  if (channel === "DISCORD") {
    return sendDiscord({
      caseId: payload.caseId,
      revisionNo: payload.revisionNo,
      content: payload.content,
    });
  }
  if (channel === "EMAIL") {
    return sendEmailNotification(payload);
  }
  return { status: "FAILED", error: "CHANNEL_UNSUPPORTED" };
}
