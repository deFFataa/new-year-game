import { chromium, webkit } from "playwright";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const browser = await (process.env.BROWSER === "webkit" ? webkit : chromium).launch({ executablePath: process.env.BROWSER_EXECUTABLE });
const server = spawn(process.execPath, ["--import", "tsx", "server.ts", "--production"], {
  env: { ...process.env, PORT: "4181" },
  stdio: ["ignore", "pipe", "inherit"],
});
try {
  await once(server.stdout, "data");
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://localhost:4181/photobooth");
  await page.getByLabel("Choose photos").setInputFiles("public/memory.png");
  const save = () => page.getByRole("button", { name: "Save strip", exact: true }).click();
  // Exercise the download fallback even on browsers that implement native sharing.
  await page.evaluate(() => Object.defineProperty(navigator, "canShare", {
    configurable: true, value: () => false,
  }));
  const [download] = await Promise.all([page.waitForEvent("download"), save()]);
  const png = await readFile(await download.path());
  assert.equal(png.readUInt32BE(16), 900);
  assert.equal(png.readUInt32BE(20), 2700);
  assert.match(download.suggestedFilename(), /^Four-cuts-.*\.png$/);
  await page.getByRole("region", { name: "Save your photo" }).waitFor();
  assert.ok(await page.getByRole("link", { name: "Open image", exact: true }).getAttribute("href"));
  // Mock the OS share sheet while testing actual File contents and fresh activation.
  await page.evaluate(() => {
    Object.defineProperty(navigator, "canShare", { configurable: true, value: ({ files }) => files[0].type === "image/png" });
    Object.defineProperty(navigator, "share", { configurable: true, value: async ({ files }) => {
      window.shared = { active: navigator.userActivation.isActive, name: files[0].name,
        type: files[0].type, bytes: Array.from(new Uint8Array(await files[0].arrayBuffer()).slice(0, 24)) };
    } });
  });
  await save();
  await page.getByRole("button", { name: "Share / Save image", exact: true }).click();
  await page.waitForFunction(() => window.shared);
  const shared = await page.evaluate(() => window.shared);
  assert.equal(shared.active, true);
  assert.equal(shared.type, "image/png");
  assert.equal(Buffer.from(shared.bytes).readUInt32BE(16), 900);
  assert.equal(Buffer.from(shared.bytes).readUInt32BE(20), 2700);
  await page.evaluate(() => Object.defineProperty(navigator, "share", { configurable: true, value: async () => {
    throw new DOMException("Cancelled", "AbortError");
  } }));
  await page.getByRole("button", { name: "Share / Save image", exact: true }).click();
  assert.equal(await page.getByRole("alert").count(), 0);
  await page.evaluate(() => Object.defineProperty(navigator, "share", { configurable: true, value: async () => {
    throw new DOMException("Blocked", "NotAllowedError");
  } }));
  await page.getByRole("button", { name: "Share / Save image", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "Sharing is unavailable" }).waitFor();
  const [fallback] = await Promise.all([
    page.waitForEvent("download"), page.getByRole("link", { name: "Download PNG", exact: true }).click(),
  ]);
  assert.deepEqual(await readFile(await fallback.path()), png);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: `/tmp/photo-save-${process.env.BROWSER || "chromium"}.png`, fullPage: true });
  await page.evaluate(() => { HTMLCanvasElement.prototype.toBlob = (callback) => callback(null); });
  await save();
  await page.getByRole("alert").filter({ hasText: "Could not save this image" }).waitFor();
  assert.equal(await page.getByRole("region", { name: "Save your photo" }).count(), 0);
  assert.deepEqual(errors, []);
  console.log("Photo saving passed: download, share activation, PNG size, cancellation, fallback, export failure, mobile layout.");
} finally {
  server.kill();
  await browser.close();
}
