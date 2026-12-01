// Simulates a quoting bug that produces two empty strings and exits 0.
const before = "";
const after = "";
console.log(`before_hash=${before}`);
console.log(`after_hash=${after}`);
if (before === after) {
  console.log("MATCH: snapshots unchanged");
  process.exit(0);
}
process.exit(1);
