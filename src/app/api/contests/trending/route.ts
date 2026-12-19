import { currentUser } from "../../../../server/auth/auth";
import {
  errorResponse,
  HttpError,
  sameOrigin,
} from "../../../../server/http/http";
import { getTrendingContests } from "../../../../server/services/trending";

export async function GET() {
  const snapshot = await getTrendingContests();
  return Response.json(snapshot, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const actor = await currentUser();
    if (!actor) throw new HttpError(401, "Cần đăng nhập.");
    if (actor.role !== "OPERATOR" && actor.role !== "APPROVER") {
      throw new HttpError(
        403,
        "Chỉ BTC được phép làm mới bảng xếp hạng cuộc thi.",
      );
    }
    const snapshot = await getTrendingContests({ forceRefresh: true });
    return Response.json(snapshot, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
