import fs from "node:fs";
import path from "node:path";
import { CampusDataSchema, type CampusData } from "@/lib/types";

let cached: CampusData | null = null;

/** Loads the real campus dataset once for integration-style unit tests. */
export function loadTestCampus(): CampusData {
  if (cached) return structuredClone(cached);
  const file = path.join(process.cwd(), "data", "campus.json");
  const parsed = CampusDataSchema.parse(JSON.parse(fs.readFileSync(file, "utf8")));
  cached = parsed;
  return structuredClone(parsed);
}
