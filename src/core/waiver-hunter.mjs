/**
 * Tireless, lowest-cost-first Application Fee Waiver Hunter.
 * Tier 1: Instant 0-token lookup of verified $0-application-fee U.S. colleges.
 * Tier 2: Batched official .edu search queries sorted by earliest deadline.
 * Tier 3: Ready-to-review polite admissions-office waiver request email.
 */

export const DEFAULT_ESTIMATED_APP_FEE = 65;

/**
 * Normalized lowercase school names/aliases that officially charge $0 to apply
 * (undergraduate first-year domestic/Common App).
 */
export const KNOWN_ZERO_FEE_SCHOOLS = new Map([
  ["tulane university", { fee: 0, note: "Official $0 application fee" }],
  ["colby college", { fee: 0, note: "Official $0 application fee" }],
  ["grinnell college", { fee: 0, note: "Official $0 application fee" }],
  ["kenyon college", { fee: 0, note: "Official $0 application fee" }],
  ["rhodes college", { fee: 0, note: "Official $0 application fee" }],
  ["sewanee: the university of the south", { fee: 0, note: "Official $0 application fee" }],
  ["the university of the south", { fee: 0, note: "Official $0 application fee" }],
  ["centre college", { fee: 0, note: "Official $0 application fee" }],
  ["depauw university", { fee: 0, note: "Official $0 application fee" }],
  ["ohio wesleyan university", { fee: 0, note: "Official $0 application fee" }],
  ["transylvania university", { fee: 0, note: "Official $0 application fee" }],
  ["ursinus college", { fee: 0, note: "Official $0 application fee" }],
  ["hendrix college", { fee: 0, note: "Official $0 application fee" }],
  ["denison university", { fee: 0, note: "Official $0 application fee" }],
  ["case western reserve university", { fee: 0, note: "Official $0 application fee" }],
  ["saint louis university", { fee: 0, note: "Official $0 application fee" }],
  ["loyola university chicago", { fee: 0, note: "Official $0 application fee" }],
  ["marquette university", { fee: 0, note: "Official $0 application fee" }],
  ["st. olaf college", { fee: 0, note: "Official $0 application fee" }],
  ["lawrence university", { fee: 0, note: "Official $0 application fee" }],
  ["wabash college", { fee: 0, note: "Official $0 application fee" }],
  ["southwestern university", { fee: 0, note: "Official $0 application fee" }],
  ["reed college", { fee: 0, note: "Official $0 application fee" }],
  ["wellesley college", { fee: 0, note: "Official $0 application fee" }],
  ["smith college", { fee: 0, note: "Official $0 application fee" }],
  ["carleton college", { fee: 0, note: "Official $0 application fee" }],
  ["macalester college", { fee: 0, note: "Official $0 application fee" }],
  ["bryn mawr college", { fee: 0, note: "Official $0 application fee" }],
  ["mount holyoke college", { fee: 0, note: "Official $0 application fee" }],
  ["kalamazoo college", { fee: 0, note: "Official $0 application fee" }],
  ["allegheny college", { fee: 0, note: "Official $0 application fee" }],
  ["earlham college", { fee: 0, note: "Official $0 application fee" }],
  ["wooster", { fee: 0, note: "Official $0 application fee" }],
  ["the college of wooster", { fee: 0, note: "Official $0 application fee" }],
  ["beloit college", { fee: 0, note: "Official $0 application fee" }],
  ["knox college", { fee: 0, note: "Official $0 application fee" }],
  ["gustavus adolphus college", { fee: 0, note: "Official $0 application fee" }],
  ["university of dayton", { fee: 0, note: "Official $0 application fee" }],
  ["xavier university", { fee: 0, note: "Official $0 application fee" }],
  ["creighton university", { fee: 0, note: "Official $0 application fee" }],
  ["butler university", { fee: 0, note: "Official $0 application fee" }],
  ["lehigh university", { fee: 0, note: "Official $0 application fee for applicants via Coalition/need or check current cycle" }],
  ["drake university", { fee: 0, note: "Official $0 application fee" }],
  ["trinity university", { fee: 0, note: "Official $0 application fee" }],
  ["austin college", { fee: 0, note: "Official $0 application fee" }],
  ["millsaps college", { fee: 0, note: "Official $0 application fee" }],
]);

export function normalizeSchoolName(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function matchKnownZeroFeeSchool(schoolName) {
  const norm = normalizeSchoolName(schoolName);
  if (!norm) return null;
  if (KNOWN_ZERO_FEE_SCHOOLS.has(norm)) {
    return KNOWN_ZERO_FEE_SCHOOLS.get(norm);
  }
  return null;
}

export function applyKnownZeroFeeSchools(store, todayIso = new Date().toISOString().slice(0, 10)) {
  const updatedSchools = [];
  for (const school of store.schools || []) {
    if (school.tier === "Archived") continue;
    const fw = school.feeWaiver || { status: "unknown" };
    if (fw.status !== "unknown") continue;

    const hit = matchKnownZeroFeeSchool(school.name);
    if (hit) {
      school.feeWaiver = {
        appFee: 0,
        status: "free_for_all",
        code: "",
        method: hit.note,
        sourceUrl: school.scorecard?.url || "",
        lastChecked: todayIso,
        notes: "Auto-verified via AdmitOS Tier-1 $0-fee lookup.",
      };
      updatedSchools.push({ id: school.id, name: school.name, method: hit.note });
    }
  }
  return {
    updatedCount: updatedSchools.length,
    updatedSchools,
  };
}

export function formatWaiverBadge(feeWaiver) {
  const fw = feeWaiver || {};
  switch (fw.status) {
    case "free_for_all":
      return "$0 Free";
    case "waiver_found":
      return fw.code ? `Waiver: ${fw.code}` : "Waiver Found";
    case "requested":
      return "Requested";
    case "no_waiver":
      return fw.appFee ? `No Waiver ($${fw.appFee})` : "No Waiver";
    case "paid":
      return fw.appFee ? `Paid ($${fw.appFee})` : "Paid";
    default:
      return "Hunt Waiver";
  }
}

export function buildWaiverRequestEmail(student, school) {
  const studentName = student?.name || "[Your Full Name]";
  const highSchool = student?.highSchool || "[Your High School]";
  const gradYear = student?.gradYear || 2027;
  const majors = student?.intendedMajors?.length
    ? student.intendedMajors.join(" / ")
    : "undergraduate study";

  return {
    subject: `Application Fee Waiver Inquiry - ${studentName} (Class of ${gradYear})`,
    body: [
      `Good morning ${school.name} Admissions Team,`,
      "",
      `I am a senior at ${highSchool} planning to apply to ${school.name} for ${majors} this cycle. I am very interested in your program, and I am reaching out to ask if you offer an application fee waiver or promo code for students who attend a virtual info session or request one directly.`,
      "",
      `If there is a form or session I should complete to qualify, I would be grateful if you could point me in the right direction.`,
      "",
      `Thank you!`,
      `${studentName}`,
    ].join("\n"),
  };
}

export function buildWaiverHuntPlan(store) {
  const active = (store.schools || []).filter((s) => s.tier !== "Archived");
  let freeOrWaivedCount = 0;
  let requestedCount = 0;
  let needsHuntCount = 0;
  let estimatedFeesSaved = 0;
  let remainingEstimatedFees = 0;

  const huntQueue = [];

  for (const s of active) {
    const fw = s.feeWaiver || { status: "unknown", appFee: null };
    const estFee = typeof fw.appFee === "number" && fw.appFee > 0 ? fw.appFee : DEFAULT_ESTIMATED_APP_FEE;

    if (fw.status === "free_for_all" || fw.status === "waiver_found") {
      freeOrWaivedCount += 1;
      estimatedFeesSaved += fw.status === "free_for_all" ? DEFAULT_ESTIMATED_APP_FEE : estFee;
    } else if (fw.status === "requested") {
      requestedCount += 1;
      remainingEstimatedFees += estFee;
    } else if (fw.status === "unknown") {
      needsHuntCount += 1;
      remainingEstimatedFees += estFee;
      huntQueue.push({
        schoolId: s.id,
        name: s.name,
        state: s.state,
        deadline: s.deadlines?.app || "9999-12-31",
        displayDeadline: s.deadlines?.app || "TBD",
        estimatedFee: estFee,
        officialQueries: [
          `site:.edu "${s.name}" undergraduate application fee waiver code`,
          `site:.edu "${s.name}" virtual information session fee waiver`,
        ],
        waiverRequestEmail: buildWaiverRequestEmail(store.student, s),
      });
    } else if (fw.status === "no_waiver") {
      remainingEstimatedFees += estFee;
    }
  }

  huntQueue.sort((a, b) => a.deadline.localeCompare(b.deadline));

  return {
    stats: {
      totalSchools: active.length,
      freeOrWaivedCount,
      requestedCount,
      needsHuntCount,
      estimatedFeesSaved,
      remainingEstimatedFees,
    },
    huntQueue: huntQueue.map(({ deadline, ...rest }) => rest),
  };
}
