/**
 * Wrapper around the U.S. Department of Education College Scorecard API.
 * Docs: https://collegescorecard.ed.gov/data/documentation/
 */

export const SCORECARD_BASE_URL =
  "https://api.data.gov/ed/collegescorecard/v1/schools.json";

const DEFAULT_FIELDS = [
  "id",
  "school.name",
  "school.city",
  "school.state",
  "school.school_url",
  "latest.admissions.admission_rate.overall",
  "latest.admissions.sat_scores.average.overall",
  "latest.cost.avg_net_price.overall",
  "latest.cost.tuition.in_state",
  "latest.cost.tuition.out_of_state",
  "latest.student.size",
  "latest.completion.completion_rate_4yr_150nt",
].join(",");

export function buildScorecardUrl(options = {}) {
  const apiKey =
    options.apiKey ||
    process.env.COLLEGE_SCORECARD_API_KEY ||
    "DEMO_KEY";

  const params = new URLSearchParams();
  params.set("api_key", apiKey);
  params.set("fields", DEFAULT_FIELDS);
  params.set("per_page", String(Math.min(Math.max(Number(options.limit) || 15, 1), 50)));
  // Focus on 4-year degree-granting institutions by default
  params.set("school.degrees_awarded.predominant", "3");

  if (options.query) {
    params.set("school.name", options.query.trim());
  }
  if (options.state) {
    params.set("school.state", options.state.trim().toUpperCase());
  }
  if (options.maxNetPrice) {
    params.set("latest.cost.avg_net_price.overall__lte", String(Number(options.maxNetPrice)));
  }
  if (options.maxOutOfStateTuition) {
    params.set("latest.cost.tuition.out_of_state__lte", String(Number(options.maxOutOfStateTuition)));
  }
  if (options.minAdmitRate !== undefined && options.minAdmitRate !== null && options.minAdmitRate !== "") {
    params.set("latest.admissions.admission_rate.overall__gte", String(Number(options.minAdmitRate)));
  }
  if (options.maxAdmitRate !== undefined && options.maxAdmitRate !== null && options.maxAdmitRate !== "") {
    params.set("latest.admissions.admission_rate.overall__lte", String(Number(options.maxAdmitRate)));
  }
  if (options.minSize) {
    params.set("latest.student.size__gte", String(Number(options.minSize)));
  }
  if (options.maxSize) {
    params.set("latest.student.size__lte", String(Number(options.maxSize)));
  }

  return `${SCORECARD_BASE_URL}?${params.toString()}`;
}

export function normalizeScorecardSchool(raw) {
  const name = raw["school.name"] || "Unknown School";
  const state = raw["school.state"] || "";
  const city = raw["school.city"] || "";
  let url = raw["school.school_url"] || "";
  if (url && !/^https?:\/\//i.test(url)) {
    url = `https://${url}`;
  }

  const idSlug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  return {
    id: idSlug || String(raw.id || Math.random().toString(36).slice(2, 8)),
    scorecardId: raw.id ?? null,
    name,
    city,
    state,
    country: "US",
    scorecard: {
      admitRate: raw["latest.admissions.admission_rate.overall"] ?? null,
      avgNetPrice: raw["latest.cost.avg_net_price.overall"] ?? null,
      stickerPrice:
        raw["latest.cost.tuition.out_of_state"] ??
        raw["latest.cost.tuition.in_state"] ??
        null,
      satMid: raw["latest.admissions.sat_scores.average.overall"] ?? null,
      undergradSize: raw["latest.student.size"] ?? null,
      gradRate: raw["latest.completion.completion_rate_4yr_150nt"] ?? null,
      url,
    },
  };
}

export async function searchScorecard(options = {}, fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== "function") {
    throw new Error("Global fetch is unavailable. Node 18+ is required.");
  }

  const url = buildScorecardUrl(options);
  const res = await fetchImpl(url);

  if (res.status === 429) {
    throw new Error(
      "College Scorecard DEMO_KEY rate limit reached. Get a free key at https://api.data.gov/signup/ and set COLLEGE_SCORECARD_API_KEY in .env."
    );
  }
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`College Scorecard API error (${res.status}): ${body.slice(0, 200)}`);
  }

  const data = await res.json();
  const results = Array.isArray(data?.results) ? data.results : [];
  return {
    total: data?.metadata?.total ?? results.length,
    schools: results.map(normalizeScorecardSchool),
  };
}
