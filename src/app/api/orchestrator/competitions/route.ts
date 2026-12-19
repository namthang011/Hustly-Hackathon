import { currentUser } from "../../../../server/auth/auth";
import { errorResponse, HttpError } from "../../../../server/http/http";
import {
  assertBtcOrchestratorRole,
  listOrchestratedOverview,
} from "../../../../server/services/contest-orchestrator";

export async function GET() {
  try {
    const actor = await currentUser();
    if (!actor) throw new HttpError(401, "Cần đăng nhập.");
    assertBtcOrchestratorRole(actor);
    const data = await listOrchestratedOverview();
    return Response.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
