import type { Actor } from "./authority";
export const demoUsers: (Actor & { name: string })[] = [
  {
    id: "10000000-0000-4000-8000-000000000001",
    role: "PARTICIPANT",
    name: "Thí sinh giả lập",
  },
  {
    id: "10000000-0000-4000-8000-000000000002",
    role: "OPERATOR",
    name: "Operator giả lập",
  },
  {
    id: "10000000-0000-4000-8000-000000000003",
    role: "APPROVER",
    name: "Approver giả lập",
  },
];
