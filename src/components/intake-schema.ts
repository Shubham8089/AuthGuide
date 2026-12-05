import { z } from "zod";

// Intake types (specs §11). Kept here because src/lib/schema.ts is owned by another agent.
export const IntakeQuestion = z.object({
  id: z.string(),
  question: z.string(),
  type: z.enum(["single", "multi"]),
  options: z.array(z.object({ value: z.string(), label: z.string(), description: z.string().optional() })),
  why: z.string(),
});
export const IntakeAnswers = z.record(z.string(), z.union([z.string(), z.array(z.string())]));
export type TIntakeQuestion = z.infer<typeof IntakeQuestion>;
export type TIntakeAnswers = z.infer<typeof IntakeAnswers>;

export const CORE_QUESTIONS: TIntakeQuestion[] = [
  { id: "capabilities", question: "What do you need to do in {App}?", type: "multi", why: "Determines the minimum scopes.",
    options: [
      { value: "read", label: "Read data" }, { value: "write", label: "Write data" }, { value: "delete", label: "Delete data" },
      { value: "admin_or_users", label: "Admin or user management" }, { value: "webhooks_realtime", label: "Webhooks / realtime" },
    ] },
  { id: "data_handling", question: "What happens to {App} data after you read it?", type: "single", why: "Storage and AI training can trigger security reviews.",
    options: [
      { value: "pass_through", label: "Passed through, not kept" }, { value: "stored_or_cached", label: "Stored or cached" },
      { value: "used_for_ai_training", label: "Used for AI training" },
    ] },
  { id: "audience", question: "Who will connect their {App} account?", type: "single", why: "Public distribution usually triggers review.",
    options: [
      { value: "own_org_only", label: "Only my own organization" }, { value: "few_named_customers", label: "A few named customers" },
      { value: "public_any_customer", label: "Any customer" }, { value: "not_sure", label: "Not sure" },
    ] },
  { id: "account_type", question: "What kind of accounts do your users have?", type: "single", why: "Admin-managed accounts may need admin approval.",
    options: [
      { value: "personal", label: "Personal" }, { value: "business", label: "Business" },
      { value: "enterprise_admin_managed", label: "Enterprise, admin managed" }, { value: "mixed", label: "Mixed" }, { value: "not_sure", label: "Not sure" },
    ] },
  { id: "acts_as", question: "Whose permissions should your app act with?", type: "single", why: "Some features need org-level tokens.",
    options: [
      { value: "whole_workspace_or_org", label: "The whole workspace or org" }, { value: "each_individual_user", label: "Each individual user" },
      { value: "not_sure", label: "Not sure" },
    ] },
  { id: "scale", question: "Connected users or workspaces in year one?", type: "single", why: "Install caps for unpublished apps matter here.",
    options: [
      { value: "tens", label: "Tens" }, { value: "hundreds", label: "Hundreds" }, { value: "thousands", label: "Thousands" }, { value: "ten_k_plus", label: "10,000+" },
    ] },
  { id: "timeline", question: "When do you need to launch?", type: "single", why: "Compared against approval wait times.",
    options: [
      { value: "this_week", label: "This week" }, { value: "this_month", label: "This month" },
      { value: "this_quarter", label: "This quarter" }, { value: "no_deadline", label: "No deadline" },
    ] },
  { id: "existing", question: "Do you already have an OAuth app with {App}?", type: "single", why: "Changes whether registration is needed.",
    options: [
      { value: "no", label: "No" }, { value: "yes_in_testing", label: "Yes, in testing" }, { value: "yes_approved", label: "Yes, approved" },
    ] },
];
