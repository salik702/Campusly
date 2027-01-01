import { afterEach, describe, expect, it } from "vitest";
import { adminAuthConfigured, createAdminSession, isAdminSessionValid, verifyAdminPassword } from "@/lib/admin-auth";

const originalPassword = process.env.ADMIN_PASSWORD;
const originalSecret = process.env.ADMIN_SESSION_SECRET;
afterEach(() => {
  if (originalPassword === undefined) delete process.env.ADMIN_PASSWORD; else process.env.ADMIN_PASSWORD = originalPassword;
  if (originalSecret === undefined) delete process.env.ADMIN_SESSION_SECRET; else process.env.ADMIN_SESSION_SECRET = originalSecret;
});

describe("admin session security", () => {
  it("fails closed when secrets are missing or too short", () => {
    delete process.env.ADMIN_PASSWORD;
    process.env.ADMIN_SESSION_SECRET = "too-short";
    expect(adminAuthConfigured()).toBe(false);
    expect(isAdminSessionValid("anything")).toBe(false);
  });
  it("issues an expiring signed session only after a valid password", () => {
    process.env.ADMIN_PASSWORD = "a-strong-test-password-2027";
    process.env.ADMIN_SESSION_SECRET = "test-session-secret-with-at-least-32-characters";
    expect(verifyAdminPassword("wrong-password-long-enough", "auth-test-user")).toBe(false);
    expect(verifyAdminPassword(process.env.ADMIN_PASSWORD, "auth-test-user")).toBe(true);
    const session = createAdminSession();
    expect(isAdminSessionValid(session.value)).toBe(true);
    expect(isAdminSessionValid(`${session.value}tampered`)).toBe(false);
  });
});
