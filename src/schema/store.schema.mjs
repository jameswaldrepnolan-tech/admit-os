import { z } from "zod";

export const CURRENT_SCHEMA_VERSION = 1;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validates that a string is a real YYYY-MM-DD calendar date.
 */
export function isValidIsoDate(value) {
  if (typeof value !== "string" || !ISO_DATE_RE.test(value)) {
    return false;
  }
  const [yStr, mStr, dStr] = value.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (m < 1 || m > 12 || d < 1 || d > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export const IsoDate = z
  .string()
  .regex(ISO_DATE_RE, "Expected YYYY-MM-DD date string")
  .refine(isValidIsoDate, "Invalid calendar date");

export const GoalSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  description: z.string().default(""),
  weight: z.number().min(1).max(10).default(5),
});

export const ModulesSchema = z.object({
  athletics: z.boolean().default(false),
  meritScholarships: z.boolean().default(true),
  needBasedAid: z.boolean().default(false),
  artsPortfolio: z.boolean().default(false),
  international: z.boolean().default(false),
  externalScholarships: z.boolean().default(true),
});

export const StudentSchema = z.object({
  name: z.string().default(""),
  gradYear: z.number().int().min(2024).max(2035).default(2027),
  highSchool: z.string().default(""),
  location: z.string().default(""),
  gpaUnweighted: z.number().min(0).max(5).nullable().default(null),
  gpaWeighted: z.number().min(0).max(7).nullable().default(null),
  testScores: z
    .object({
      sat: z.number().int().min(400).max(1600).nullable().default(null),
      act: z.number().int().min(1).max(36).nullable().default(null),
      testOptional: z.boolean().default(false),
    })
    .default({ sat: null, act: null, testOptional: false }),
  intendedMajors: z.array(z.string()).default([]),
  budgetTarget: z.number().min(0).nullable().default(null),
  financialAidType: z
    .enum(["merit_only", "need_based", "mixed", "self_pay"])
    .default("mixed"),
  voiceStyleNotes: z.string().default(""),
  rambleTranscript: z.string().default(""),
  rambleAudioFiles: z.array(z.string()).default([]),
});

export const ScorecardMetricsSchema = z.object({
  admitRate: z.number().min(0).max(1).nullable().default(null),
  avgNetPrice: z.number().min(0).nullable().default(null),
  stickerPrice: z.number().min(0).nullable().default(null),
  satMid: z.number().int().min(400).max(1600).nullable().default(null),
  undergradSize: z.number().int().min(0).nullable().default(null),
  gradRate: z.number().min(0).max(1).nullable().default(null),
  url: z.string().default(""),
});

export const FeeWaiverSchema = z.object({
  appFee: z.number().min(0).nullable().default(null),
  status: z
    .enum(["unknown", "free_for_all", "waiver_found", "requested", "no_waiver", "paid"])
    .default("unknown"),
  code: z.string().default(""),
  method: z.string().default(""),
  sourceUrl: z.string().default(""),
  lastChecked: IsoDate.nullable().default(null),
  notes: z.string().default(""),
});

export const SchoolSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  country: z.string().default("US"),
  state: z.string().default(""),
  tier: z.enum(["Reach", "Target", "Safety", "Wildcard", "Archived"]).default("Target"),
  decisionPlan: z.string().default("Regular Decision"),
  isBinding: z.boolean().default(false),
  status: z
    .enum([
      "researching",
      "in_progress",
      "ready_for_review",
      "submitted",
      "admitted",
      "waitlisted",
      "denied",
    ])
    .default("researching"),
  deadlines: z
    .object({
      app: IsoDate.nullable().default(null),
      merit: IsoDate.nullable().default(null),
      financialAid: IsoDate.nullable().default(null),
    })
    .default({ app: null, merit: null, financialAid: null }),
  scorecard: ScorecardMetricsSchema.default({}),
  goalScores: z.record(z.string(), z.number().min(1).max(10)).default({}),
  fitScore: z.number().min(0).max(100).default(0),
  fitSummary: z.string().default(""),
  athleticFit: z
    .object({
      division: z.string().default(""),
      sport: z.string().default(""),
      rosterRole: z.string().default(""),
      standards: z.string().default(""),
    })
    .nullable()
    .default(null),
  portfolioReq: z.string().nullable().default(null),
  feeWaiver: FeeWaiverSchema.default({}),
  aiPolicyTier: z
    .enum([
      "unknown",
      "L1_brainstorm_only",
      "L2_grammar_only",
      "L3_disclosure_required",
      "L4_strict_zero_ai",
    ])
    .default("unknown"),
  aiPolicyUrl: z.string().default(""),
  aiProvenanceNote: z.string().default(""),
  notes: z.string().default(""),
});

export const EssaySchema = z.object({
  id: z.string().min(1),
  schoolId: z.string().min(1),
  prompt: z.string().min(1),
  wordLimit: z.number().int().positive().nullable().default(null),
  charLimit: z.number().int().positive().nullable().default(null),
  status: z
    .enum(["not_started", "outlining", "drafting", "ready_for_review", "final"])
    .default("not_started"),
  strictZeroAi: z.boolean().default(false),
  storiesUsed: z.array(z.string()).default([]),
  filePath: z.string().default(""),
});

export const ScholarshipSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  amount: z.string().default(""),
  deadline: IsoDate.nullable().default(null),
  needBased: z.boolean().default(false),
  strictZeroAi: z.boolean().default(false),
  status: z
    .enum(["not_started", "in_progress", "ready_for_review", "submitted", "awarded"])
    .default("not_started"),
  url: z.string().default(""),
});

export const ContactSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  role: z.enum(["coach", "admissions", "recommender", "counselor", "other"]).default("other"),
  schoolId: z.string().default(""),
  email: z.string().default(""),
  status: z.string().default("not_contacted"),
  lastContact: IsoDate.nullable().default(null),
  nextFollowUp: IsoDate.nullable().default(null),
  notes: z.string().default(""),
});

export const StoreSchema = z.object({
  schemaVersion: z.number().int().default(CURRENT_SCHEMA_VERSION),
  updatedAt: z.string().default(() => new Date().toISOString()),
  student: StudentSchema.default({}),
  goals: z.array(GoalSchema).default([]),
  modules: ModulesSchema.default({}),
  schools: z.array(SchoolSchema).default([]),
  essays: z.array(EssaySchema).default([]),
  scholarships: z.array(ScholarshipSchema).default([]),
  contacts: z.array(ContactSchema).default([]),
});

export function createEmptyStore() {
  return StoreSchema.parse({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
  });
}
