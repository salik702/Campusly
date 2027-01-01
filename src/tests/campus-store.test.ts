import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { campusBackupCount, campusStorageMode, closeCampusDatabase, loadCampusSafeAsync, saveCampusDurable } from "@/lib/campus-store";

const dbUrl = "file::memory:";
const previousUrl = process.env.DATABASE_URL;

beforeAll(() => { process.env.DATABASE_URL = dbUrl; });
afterAll(async () => {
  await closeCampusDatabase();
  if (previousUrl === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = previousUrl;
});

describe("durable campus storage", () => {
  it("seeds from campus.json, persists admin updates, and keeps a database backup", async () => {
    expect(campusStorageMode()).toBe("libsql");
    const seeded = await loadCampusSafeAsync();
    expect(seeded.data?.nodes.length).toBeGreaterThan(0);
    if (!seeded.data) return;
    const changed = structuredClone(seeded.data);
    changed.meta.tagline = "Durable storage integration test";
    const saved = await saveCampusDurable(changed);
    expect(saved.ok).toBe(true);
    const reread = await loadCampusSafeAsync();
    expect(reread.data?.meta.tagline).toBe("Durable storage integration test");

    expect(await campusBackupCount()).toBe(1);
  });
});
