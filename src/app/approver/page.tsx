import { StaffDashboard } from "../../components/cases/staff-dashboard";

export default async function Approver({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const sp = await searchParams;
  return <StaffDashboard role="APPROVER" initialTab={sp?.tab} />;
}
