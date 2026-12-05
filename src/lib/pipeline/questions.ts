// Core intake questions (specs §11.1). Exported for UI/API reuse; per-app follow-ups come from synthesis.
import type { TIntakeQuestion } from "./types";

const o = (value: string, label: string) => ({ value, label });
export const CORE_QUESTIONS: TIntakeQuestion[] = [
  { id: "capabilities", question: "What do you need to do in {App}?", type: "multi", why: "Determines the minimum scopes.",
    options: [o("read", "Read data"), o("write", "Create/update data"), o("delete", "Delete data"), o("admin_or_users", "Admin / manage users"), o("webhooks_realtime", "Webhooks / real-time events")] },
  { id: "data_handling", question: "What happens to {App} data after you read it?", type: "single", why: "Storing data or training on it can trigger stricter review.",
    options: [o("pass_through", "Pass-through only"), o("stored_or_cached", "Stored or cached"), o("used_for_ai_training", "Used for AI training")] },
  { id: "audience", question: "Who will connect their {App} account?", type: "single", why: "Own-org use often avoids review entirely.",
    options: [o("own_org_only", "Only my own organization"), o("few_named_customers", "A few named customers"), o("public_any_customer", "Any customer (public)"), o("not_sure", "Not sure")] },
  { id: "account_type", question: "What kind of accounts do your users have?", type: "single", why: "Admin-managed accounts can require admin approval.",
    options: [o("personal", "Personal"), o("business", "Business"), o("enterprise_admin_managed", "Enterprise / admin-managed"), o("mixed", "Mixed"), o("not_sure", "Not sure")] },
  { id: "acts_as", question: "Whose permissions should your app act with?", type: "single", why: "Some features only work with workspace-level tokens.",
    options: [o("whole_workspace_or_org", "The whole workspace / org"), o("each_individual_user", "Each individual user"), o("not_sure", "Not sure")] },
  { id: "scale", question: "Connected users/workspaces in year one?", type: "single", why: "Install caps on private apps matter at scale.",
    options: [o("tens", "Tens"), o("hundreds", "Hundreds"), o("thousands", "Thousands"), o("ten_k_plus", "10,000+")] },
  { id: "timeline", question: "When do you need to launch?", type: "single", why: "Compared against approval wait times.",
    options: [o("this_week", "This week"), o("this_month", "This month"), o("this_quarter", "This quarter"), o("no_deadline", "No deadline")] },
  { id: "existing", question: "Do you already have an OAuth app with {App}?", type: "single", why: "An approved app skips most of the path.",
    options: [o("no", "No"), o("yes_in_testing", "Yes, in testing"), o("yes_approved", "Yes, approved")] },
];
