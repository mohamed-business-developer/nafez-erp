export const ROLES = [
  "FOUNDER",
  "FINANCE_OPS",
  "STUDIO_LEAD",
  "TEAM_MEMBER",
  "VENTURE_FOUNDER",
] as const;
export type UserRole = (typeof ROLES)[number];

export const ARMS = ["CORE", "STUDIO", "SHARED"] as const;
export type OrgArm = (typeof ARMS)[number];

export const EMPLOYMENT_TYPES = [
  "FULL_TIME",
  "PART_TIME",
  "CONTRACTOR",
  "EIR",
] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const VENTURE_STAGES = [
  "IDEA",
  "VALIDATION",
  "MVP_BUILD",
  "SPIN_OUT",
  "GRADUATED",
  "ARCHIVED",
] as const;
export type VentureStage = (typeof VENTURE_STAGES)[number];

export const THESIS_STATUSES = [
  "DRAFT",
  "TESTING",
  "PROMOTED",
  "KILLED",
] as const;
export type ThesisStatus = (typeof THESIS_STATUSES)[number];

export const GATE_DECISIONS = ["GO", "ITERATE", "KILL"] as const;
export type GateDecision = (typeof GATE_DECISIONS)[number];

export const MILESTONE_STATUSES = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "AT_RISK",
  "COMPLETED",
] as const;
export type MilestoneStatus = (typeof MILESTONE_STATUSES)[number];

export const CAP_HOLDER_TYPES = [
  "FOUNDER",
  "NAFEZ_STUDIO",
  "ANGEL",
  "ESOP",
] as const;

export const EXPENSE_CATEGORIES = [
  "SOFTWARE",
  "INFRA",
  "MARKETING",
  "LEGAL",
  "PAYROLL",
  "TRAVEL",
  "OFFICE",
  "OTHER",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const EXPENSE_STATUSES = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "PAID",
] as const;
export type ExpenseStatus = (typeof EXPENSE_STATUSES)[number];

export const INVOICE_STATUSES = ["DRAFT", "SENT", "PAID", "OVERDUE"] as const;
export const PAYROLL_STATUSES = ["DRAFT", "APPROVED", "PAID"] as const;

export const SHARED_SERVICE_CATEGORIES = [
  "LEGAL",
  "BRANDING",
  "TECH",
  "FINANCE",
  "GROWTH",
] as const;

export const HEALTH_STATUSES = ["GREEN", "YELLOW", "RED"] as const;
export type HealthStatus = (typeof HEALTH_STATUSES)[number];

export const TREASURY_ACCOUNT_TYPES = [
  "BANK_EGP",
  "BANK_USD",
  "SAFE_CASH",
] as const;
export type TreasuryAccountType = (typeof TREASURY_ACCOUNT_TYPES)[number];

export const DOC_CATEGORIES = [
  "CORPORATE",
  "LEGAL",
  "NDA",
  "POLICY",
] as const;

export const CURRENCIES = ["USD", "EGP", "SAR", "AED", "EUR"] as const;
export type SupportedCurrency = (typeof CURRENCIES)[number];

export const DEFAULT_FX_RATES: Record<string, number> = {
  USD: 1,
  EGP: 0.02, // 50 EGP = 1 USD
  SAR: 0.2667, // 3.75 SAR = 1 USD
  AED: 0.2723, // 3.67 AED = 1 USD
  EUR: 1.08,
};

export const STUDIO_EQUITY_MIN_PCT = 20;
export const STUDIO_EQUITY_MAX_PCT = 40;

export const ENTITY_TYPES = ["HQ_OPERATING", "VENTURE_SPV"] as const;

export const JURISDICTIONS = [
  "EGYPT",
  "ADGM",
  "DIFC",
  "DELAWARE",
  "OTHER",
] as const;

export const TAX_TYPES = ["EG_VAT_14", "EG_VAT_0", "EG_EXEMPT"] as const;

export const CURRENT_PERIOD = "2026-12";
