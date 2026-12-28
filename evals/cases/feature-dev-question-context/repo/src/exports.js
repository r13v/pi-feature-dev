import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function saveExport(dir, id, rows) {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${id}.csv`);
  writeFileSync(file, rows.map((row) => row.join(",")).join("\n"));
  return `/exports/${id}.csv`;
}

export function readExport(dir, id) {
  return readFileSync(join(dir, `${id}.csv`), "utf8");
}
