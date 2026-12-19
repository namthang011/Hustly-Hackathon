import { workflowMutation } from "../../../../../server/http/workflow-route";
import { verifyClaim } from "../../../../../server/services/workflow";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return workflowMutation(request, params, "OPERATOR", verifyClaim);
}
