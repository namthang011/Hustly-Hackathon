import { redirect } from "next/navigation";

export default function ApproverLoginRedirect() {
  redirect("/operator/login");
}
