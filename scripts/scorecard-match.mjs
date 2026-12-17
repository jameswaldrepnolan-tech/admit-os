import { searchScorecard } from "../src/core/scorecard.mjs";

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith("--")) continue;
    const key = token.slice(2);
    const val = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "true";
    args[key] = val;
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
const result = await searchScorecard({
  query: args.query,
  state: args.state,
  maxNetPrice: args["max-net-price"],
  maxOutOfStateTuition: args["max-tuition"],
  minAdmitRate: args["min-admit"],
  maxAdmitRate: args["max-admit"],
  minSize: args["min-size"],
  maxSize: args["max-size"],
  limit: args.limit || 10,
});

if (args.json === "true") {
  console.log(JSON.stringify(result, null, 2));
} else {
  console.log(`Found ${result.total} matching schools (showing ${result.schools.length}):\n`);
  for (const s of result.schools) {
    const admit = s.scorecard.admitRate !== null ? `${Math.round(s.scorecard.admitRate * 100)}%` : "N/A";
    const net = s.scorecard.avgNetPrice !== null ? `$${s.scorecard.avgNetPrice.toLocaleString("en-US")}` : "N/A";
    const sat = s.scorecard.satMid ?? "N/A";
    console.log(`- ${s.name} (${s.city}, ${s.state}) | Admit: ${admit} | Avg Net: ${net} | SAT Mid: ${sat}`);
  }
}
