import { workflowMutation } from "../../../../../server/workflow-route";
import { createProposal } from "../../../../../server/workflow";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return workflowMutation(request, params, "OPERATOR", createProposal);
}
