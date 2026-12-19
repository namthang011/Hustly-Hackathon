import { getContestsCatalog } from "../../../server/services/contests";
import { errorResponse } from "../../../server/http/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const catalog = await getContestsCatalog();
    return Response.json(catalog, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
