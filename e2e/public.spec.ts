import { test, expect } from "@playwright/test";

test("home page renders in Thai", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("banner")).toContainText("KT Develop");
  await expect(page.locator("body")).toContainText(/พอร์ตโฟลิโอ|ติดต่อ|KT Develop/);
});

test("contact page is localized", async ({ page }) => {
  await page.goto("/contact");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByLabel("ชื่อ")).toBeVisible();
});

test("english contact page is localized", async ({ page }) => {
  await page.goto("/en/contact");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByLabel("Name")).toBeVisible();
});

test("portfolio page renders in Thai", async ({ page }) => {
  await page.goto("/portfolio");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("body")).toContainText(/กรณีศึกษา|พอร์ตโฟลิโอ|ผลงาน/);
});

test("setup page is locked or asks for SETUP_SECRET", async ({ page }) => {
  await page.goto("/setup");
  await expect(page.locator("body")).toContainText(/ติดตั้งแล้ว|ยังไม่พร้อมติดตั้ง|ติดตั้งระบบ/);
});

test("admin dashboard redirects to login when signed out", async ({ page }) => {
  await page.goto("/admin/contacts");
  await expect(page).toHaveURL(/\/admin\/login/);
  await expect(page.getByRole("heading", { name: "เข้าสู่ระบบ Admin" })).toBeVisible();
});

test("login page rejects an empty password without leaving the form", async ({ page }) => {
  await page.goto("/admin/login");
  await page.getByLabel("ชื่อผู้ใช้ / อีเมล").fill("admin");
  await page.getByRole("button", { name: "เข้าสู่ระบบ" }).click();
  await expect(page).toHaveURL(/\/admin\/login/);
});

test("health endpoint reports status", async ({ request }) => {
  const response = await request.get("/api/health");
  expect([200, 503]).toContain(response.status());
  const body = (await response.json()) as { ok?: boolean };
  expect(typeof body.ok).toBe("boolean");
});

test("robots disallows admin and setup", async ({ request }) => {
  const response = await request.get("/robots.txt");
  expect(response.ok()).toBeTruthy();
  const text = await response.text();
  expect(text).toMatch(/Disallow:\s*\/admin/);
  expect(text).toMatch(/Disallow:\s*\/setup/);
});
