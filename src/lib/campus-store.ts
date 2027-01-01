import fs from "node:fs";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { CampusDataSchema, type CampusData } from "./types";
import { validateCampusData } from "./validation";

const DATA_DIR = path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "campus.json");
const BACKUP_DIR = path.join(DATA_DIR, "backups");
let database: Client | null = null;
let databaseSetup: Promise<void> | null = null;

function getDatabase(): Client | null {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return null;
  if (!database) database = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN?.trim() || undefined });
  return database;
}

async function ensureDatabase(db: Client): Promise<void> {
  if (!databaseSetup) databaseSetup = (async () => {
    await db.execute("CREATE TABLE IF NOT EXISTS campusly_dataset (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at TEXT NOT NULL)");
    await db.execute("CREATE TABLE IF NOT EXISTS campusly_dataset_backups (id INTEGER PRIMARY KEY AUTOINCREMENT, data TEXT NOT NULL, created_at TEXT NOT NULL)");
  })();
  await databaseSetup;
}

export function campusStorageMode(): "libsql" | "json-file" { return process.env.DATABASE_URL?.trim() ? "libsql" : "json-file"; }

export async function campusBackupCount(): Promise<number> {
  const db = getDatabase();
  if (!db) return 0;
  await ensureDatabase(db);
  const result = await db.execute("SELECT COUNT(*) AS count FROM campusly_dataset_backups");
  return Number(result.rows[0]?.count ?? 0);
}

export async function closeCampusDatabase(): Promise<void> {
  if (database) await database.close();
  database = null;
  databaseSetup = null;
}

/**
 * Reads the campus dataset from disk. This is deliberately dynamic so that
 * Admin edits are visible on the next request without a rebuild.
 */
export function loadCampus(): CampusData {
  const raw = fs.readFileSync(DATA_FILE, "utf8");
  const parsed = CampusDataSchema.safeParse(JSON.parse(raw));
  if (!parsed.success) {
    throw new Error(`data/campus.json failed validation: ${parsed.error.issues[0]?.message ?? "unknown error"}`);
  }
  return parsed.data;
}

export function loadCampusSafe(): { data: CampusData | null; error: string | null } {
  try {
    return { data: loadCampus(), error: null };
  } catch (error) {
    return {
      data: null,
      error: error instanceof Error ? error.message : "Could not read campus data.",
    };
  }
}

/** Reads durable libSQL when configured, seeding it once from campus.json. */
export async function loadCampusSafeAsync(): Promise<{ data: CampusData | null; error: string | null }> {
  const db = getDatabase();
  if (!db) return loadCampusSafe();
  try {
    await ensureDatabase(db);
    const result = await db.execute("SELECT data FROM campusly_dataset WHERE id = 'campus'");
    const stored = result.rows[0]?.data;
    if (typeof stored === "string") {
      const parsed = CampusDataSchema.safeParse(JSON.parse(stored));
      if (!parsed.success) throw new Error(`Durable campus data failed validation: ${parsed.error.issues[0]?.message ?? "unknown error"}`);
      return { data: parsed.data, error: null };
    }
    const local = loadCampusSafe();
    if (!local.data) return local;
    await db.execute({ sql: "INSERT INTO campusly_dataset (id, data, updated_at) VALUES ('campus', ?, ?) ON CONFLICT(id) DO NOTHING", args: [JSON.stringify(local.data), new Date().toISOString()] });
    return local;
  } catch (error) {
    return { data: null, error: error instanceof Error ? `Durable campus storage unavailable: ${error.message}` : "Durable campus storage unavailable." };
  }
}

export interface SaveResult {
  ok: boolean;
  status: number;
  message: string;
  errors?: string[];
  data?: CampusData;
}

/**
 * Validates and persists a new campus dataset. A timestamped backup of the
 * previous file is kept in data/backups so a bad import can always be undone.
 */
export function saveCampus(input: unknown): SaveResult {
  const validation = validateCampusData(input);
  const errors = validation.issues.filter((i) => i.severity === "error");
  if (!validation.data || errors.length > 0) {
    return {
      ok: false,
      status: 400,
      message: "The dataset has validation errors and was not saved.",
      errors: errors.map((e) => e.message),
    };
  }

  const data = validation.data;
  data.meta.lastUpdated = new Date().toISOString().slice(0, 10);

  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(DATA_FILE)) {
      fs.mkdirSync(BACKUP_DIR, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      fs.copyFileSync(DATA_FILE, path.join(BACKUP_DIR, `campus-${stamp}.json`));
    }
    // Write atomically so a crash mid-write cannot corrupt the dataset.
    const tempFile = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tempFile, `${JSON.stringify(data, null, 2)}\n`, "utf8");
    fs.renameSync(tempFile, DATA_FILE);
  } catch (error) {
    return {
      ok: false,
      status: 500,
      message: `Could not write data/campus.json: ${error instanceof Error ? error.message : "unknown error"}`,
    };
  }

  return {
    ok: true,
    status: 200,
    message: `Saved ${data.buildings.length} buildings, ${data.destinations.length} destinations, ${data.nodes.length} nodes and ${data.edges.length} edges.`,
    data,
  };
}

/** Durable admin save. Local JSON remains the development fallback. */
export async function saveCampusDurable(input: unknown): Promise<SaveResult> {
  const db = getDatabase();
  if (!db) {
    if (process.env.NODE_ENV === "production") return { ok: false, status: 503, message: "Durable storage is required in production. Configure DATABASE_URL before saving campus changes." };
    return saveCampus(input);
  }
  const validation = validateCampusData(input);
  const errors = validation.issues.filter((issue) => issue.severity === "error");
  if (!validation.data || errors.length) return { ok: false, status: 400, message: "The dataset has validation errors and was not saved.", errors: errors.map((issue) => issue.message) };
  const data = validation.data;
  data.meta.lastUpdated = new Date().toISOString().slice(0, 10);
  const json = JSON.stringify(data);
  try {
    await ensureDatabase(db);
    await db.batch([
      { sql: "INSERT INTO campusly_dataset_backups (data, created_at) SELECT data, ? FROM campusly_dataset WHERE id = 'campus'", args: [new Date().toISOString()] },
      { sql: "INSERT INTO campusly_dataset (id, data, updated_at) VALUES ('campus', ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at", args: [json, new Date().toISOString()] },
    ], "write");
  } catch (error) {
    return { ok: false, status: 500, message: `Could not save durable campus data: ${error instanceof Error ? error.message : "database error"}` };
  }
  return { ok: true, status: 200, message: `Saved ${data.buildings.length} buildings, ${data.destinations.length} destinations, ${data.nodes.length} nodes and ${data.edges.length} edges. A durable database backup was recorded.`, data };
}

export function campusDataFile(): string {
  return DATA_FILE;
}
