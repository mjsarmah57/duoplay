import { expect, type Browser, type Page } from "@playwright/test";

export async function newPlayer(browser: Browser, nickname: string, startUrl = "/dashboard", viewport?: { width: number; height: number }) {
  // A separate browser context = separate cookies = a different person.
  const ctx = await browser.newContext(viewport ? { viewport, isMobile: viewport.width < 500, hasTouch: viewport.width < 500 } : {});
  const page = await ctx.newPage();
  await page.goto(startUrl);
  await expect(page).toHaveURL(/\/signin/);
  await page.getByLabel("Nickname").fill(nickname);
  await page.getByRole("radio", { name: "spark" }).click();
  await page.getByRole("button", { name: "Start playing" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/signin"));   // session cookie is set by now
  return page;
}

export async function createRoom(page: Page, game: string, bestOf: string | null = "1 round", configure?: (dialog: import("@playwright/test").Locator) => Promise<void>) {
  await expect(page.getByRole("heading", { name: /^Hey / })).toBeVisible();
  await page.getByRole("button", { name: /Create private room/ }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: game }).click();
  if (bestOf) await dialog.getByRole("radio", { name: bestOf }).click();
  if (configure) await configure(dialog);
  await dialog.getByRole("button", { name: "Create private room" }).click();
  await expect(page).toHaveURL(/\/room\/[A-Z2-9]{6}$/);
  return page.url().split("/").pop()!;
}

export async function state(page: Page, code: string) {
  const res = await page.request.get(`/api/rooms/${code}/state`);
  return { status: res.status(), json: await res.json(), text: await res.text() };
}

export async function readyBoth(host: Page, guest: Page) {
  await guest.getByRole("button", { name: "I'm ready" }).click();
  await host.getByRole("button", { name: "I'm ready" }).click();
  await expect(host.getByTestId("ready-2")).toHaveText("Ready");
  await host.getByRole("button", { name: "Start game" }).click();
}
