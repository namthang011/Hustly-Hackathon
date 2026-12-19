import { requirePortal } from "../../../server/auth/auth";
import { listRules } from "../../../server/services/rules";
import { RuleManager } from "../../../components/rules/rule-manager";
export default async function RulesPage() {
  const actor = await requirePortal("OPERATOR");
  let rules: Awaited<ReturnType<typeof listRules>>;
  try { rules = await listRules(actor); }
  catch { return <main><h1 className="detail-title">Quản lý thể lệ</h1><section><p className="notice">Chưa tải được thể lệ. Kiểm tra kết nối DB rồi tải lại trang.</p></section></main>; }
  return <main><h1 className="detail-title">Quản lý thể lệ</h1><RuleManager rules={rules.map(rule => ({ ...rule, effectiveFrom: rule.effectiveFrom.toISOString(), effectiveTo: rule.effectiveTo?.toISOString() ?? null }))} /></main>;
}
