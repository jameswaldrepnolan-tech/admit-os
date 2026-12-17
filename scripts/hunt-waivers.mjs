import { loadStore, saveStore, DEFAULT_STORE_PATH, MEMORY_OUTPUT_PATH } from "../src/io/atomic-store.mjs";
import { applyKnownZeroFeeSchools, buildWaiverHuntPlan } from "../src/core/waiver-hunter.mjs";

const applyKnown = process.argv.includes("--apply-known");
const jsonOut = process.argv.includes("--json");

const store = await loadStore(DEFAULT_STORE_PATH, MEMORY_OUTPUT_PATH);
let applied = { updatedCount: 0, updatedSchools: [] };

if (applyKnown) {
  applied = applyKnownZeroFeeSchools(store);
  if (applied.updatedCount > 0) {
    await saveStore(store, DEFAULT_STORE_PATH, MEMORY_OUTPUT_PATH);
  }
}

const plan = buildWaiverHuntPlan(store);

if (jsonOut) {
  console.log(JSON.stringify({ applied, plan }, null, 2));
} else {
  if (applyKnown) {
    console.log(`Auto-verified $0-fee schools: ${applied.updatedCount}`);
    for (const s of applied.updatedSchools) {
      console.log(`  + ${s.name}: ${s.method}`);
    }
  }
  const { stats, huntQueue } = plan;
  console.log(
    `Waiver Summary: ${stats.freeOrWaivedCount}/${stats.totalSchools} free or waived (~$${stats.estimatedFeesSaved} saved) | ${stats.needsHuntCount} school(s) need waiver hunting`
  );
  for (const item of huntQueue) {
    console.log(`- ${item.name} (Due: ${item.displayDeadline}) | Queries: ${item.officialQueries.join("  OR  ")}`);
  }
}
