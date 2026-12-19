import { cookies } from "next/headers";
import { SESSION_COOKIE } from "../../../../server/auth/session";
import { sameOrigin, errorResponse } from "../../../../server/http/http";
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    (await cookies()).delete(SESSION_COOKIE);
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
