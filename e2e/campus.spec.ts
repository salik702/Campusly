import { expect, test } from "@playwright/test";

test("landing page links to real campus experiences", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Explore the 3D campus/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /walking navigation/i }).first()).toBeVisible();
});

test("manual route planning reaches the active navigation screen", async ({ page }) => {
  await page.goto("/navigate?to=dest-cafeteria");
  await expect(page.getByRole("heading", { name: "Plan your walk" })).toBeVisible();
  await page.getByRole("radio", { name: /Pick a starting point manually/i }).check();
  await page.getByLabel("Manual starting point").selectOption("gate");
  await page.getByRole("button", { name: "Start navigation" }).click();
  await expect(page.getByRole("heading", { name: "Cafeteria", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /3D/ })).toBeVisible();
});

test("directory loads and filters campus destinations", async ({ page }) => {
  await page.goto("/directory");
  const search = page.getByPlaceholder(/Search places/i).first();
  await search.fill("cafeteria");
  await expect(page.getByText("Cafeteria", { exact: true }).first()).toBeVisible();
});

test("QR manual entry resolves a registered campus checkpoint", async ({ page }) => {
  await page.goto("/qr");
  await page.getByRole("button", { name: "Open scanner" }).click();
  await page.getByPlaceholder("e.g. HBS-LAB-01").fill("HBS-LAB-01");
  await page.getByRole("button", { name: "Scan", exact: true }).click();
  await expect(page.getByText(/HBS Computer Lab 1/).first()).toBeVisible();
});

test("QR scanner reports denied camera permission and keeps manual entry available", async ({ page, context }) => {
  await context.grantPermissions([]);
  await page.goto("/qr");
  await page.getByRole("button", { name: "Open scanner" }).click();
  await expect(page.getByText(/Camera permission was denied|Camera access is unavailable|does not provide QR decoding|QR scanning is unsupported/i)).toBeVisible({ timeout: 10_000 });
  await expect(page.getByPlaceholder("e.g. HBS-LAB-01")).toBeVisible();
});

test("campus write API rejects requests without an admin session", async ({ request }) => {
  const response = await request.post("/api/campus", { data: { data: {} } });
  expect(response.status()).toBe(401);
});

test("admin sign-in creates a session and logout locks the editor", async ({ page }) => {
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Admin sign in" })).toBeVisible();
  await page.getByLabel("Password").fill("Playwright-local-admin-password-2027");
  await page.getByRole("button", { name: "Unlock admin console" }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  const response = await page.request.post("/api/campus", { data: { data: {} } });
  expect(response.status()).toBe(400);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Admin sign in" })).toBeVisible();
});

test("mobile layout keeps navigation setup usable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/navigate?to=dest-cafeteria");
  await expect(page.getByRole("heading", { name: "Plan your walk" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Start navigation" })).toBeVisible();
  expect(await page.locator("body").evaluate((element) => element.scrollWidth <= window.innerWidth)).toBe(true);
});
