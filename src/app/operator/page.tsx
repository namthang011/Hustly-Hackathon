import { StaffDashboard } from "../../components/cases/staff-dashboard";

export default async function Operator({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const sp = await searchParams;
  return <StaffDashboard role="OPERATOR" initialTab={sp?.tab} />;
}
