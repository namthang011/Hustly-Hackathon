import { workflowMutation } from "../../../../../server/workflow-route";
import { verifyClaim } from "../../../../../server/workflow";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return workflowMutation(request, params, "OPERATOR", verifyClaim);
}
