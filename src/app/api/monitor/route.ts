import { currentUser } from "../../../server/auth/auth";
import { errorResponse, HttpError } from "../../../server/http/http";
import { getMonitorMetrics } from "../../../server/services/monitor";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const actor = await currentUser();
    if (!actor) throw new HttpError(401, "Vui lòng đăng nhập.");
    const metrics = await getMonitorMetrics(actor);
    return Response.json(metrics, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
