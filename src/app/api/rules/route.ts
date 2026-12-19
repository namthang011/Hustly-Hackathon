import { z } from "zod";
import { currentUser } from "../../../server/auth/auth";
import { sameOrigin, HttpError, errorResponse } from "../../../server/http/http";
import { importRules, listRules, requireRuleOperator } from "../../../server/services/rules";
export async function GET() {
  try {
    const actor = await currentUser();
    if (!actor) throw new HttpError(401, "Vui lòng đăng nhập.");
    return Response.json({ clauses: await listRules(actor) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return errorResponse(error); }
}
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const actor = await currentUser();
    if (!actor) throw new HttpError(401, "Vui lòng đăng nhập.");
    requireRuleOperator(actor);
    const text = await request.text();
    if (text.length > 650000) throw new HttpError(413, "Nội dung quá dài.");
    let raw: unknown;
    try { raw = JSON.parse(text); } catch { throw new HttpError(400, "Dữ liệu gửi không hợp lệ."); }
    return Response.json(await importRules(actor, raw), { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return Response.json({ error: error.issues[0].message }, { status: 400 });
    return errorResponse(error);
  }
}
