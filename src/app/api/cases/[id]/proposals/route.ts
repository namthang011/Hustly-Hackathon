import { workflowMutation } from "../../../../../server/http/workflow-route";
import { createProposal } from "../../../../../server/services/workflow";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return workflowMutation(request, params, "OPERATOR", createProposal);
}
