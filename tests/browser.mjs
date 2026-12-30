import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
  ],
});
const server = process.env.TEST_URL
  ? undefined
  : spawn(process.execPath, ["--import", "tsx", "server.ts", "--production"], {
      env: { ...process.env, PORT: "4179" },
      stdio: ["ignore", "pipe", "inherit"],
    });
const url = process.env.TEST_URL || "http://localhost:4179/";
async function page(path = "", width = 1366, height = 920) {
  const p = await browser.newPage({ viewport: { width, height } });
  p.on("pageerror", (e) => console.error(e.message));
  p.setDefaultTimeout(6000);
  await p.goto(url + path);
  return p;
}
try {
  if (server) await once(server.stdout, "data");
  const h = await page();
  await h.locator(".code").waitFor();
  await h.evaluate(() => document.fonts.ready);
  await h.screenshot({ path: "/tmp/desktop.png" });
  const code = await h.locator(".code").innerText();
  const phone = await page("?join=" + code, 390, 844),
    tv = await page("?tv=" + code);
  const click = (p, name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await click(h, "Photo booth");
  await h.locator(".sample").first().waitFor();
  await h.evaluate(() => document.fonts.ready);
  await h.screenshot({ path: "/tmp/cuts.png" });
  await click(h, "Blush");
  await click(h, "B&W");
  await click(h, "Open camera");
  await click(h, "Start 4 shots");
  await h.getByText("PHOTO 2 / 4").waitFor();
  await h
    .getByRole("button", { name: "Save strip" })
    .waitFor({ timeout: 15000 });
  await h.getByLabel("Caption").fill("Family night");
  await h.screenshot({ path: "/tmp/review.png" });
  await h.locator(".photo-settings summary").click();
  const preview = () =>
    h.locator(".paper canvas").evaluate((c) => c.toDataURL());
  const before = await preview();
  await h.getByRole("combobox",{name:"Font",exact:true}).selectOption({ label: "Nunito" });
  await h.getByRole("slider", { name: /Font size/ }).fill("130");
  await h.getByLabel("Show date").uncheck();
  await h
    .getByLabel("Upload font")
    .setInputFiles(
      "node_modules/@fontsource-variable/nunito/files/nunito-latin-wght-italic.woff2",
    );
  await h.waitForFunction(() =>
    document
      .querySelector(".type-settings select")
      ?.value.startsWith("BoothFont"),
  );
  assert.notEqual(await preview(), before);
  await h.getByLabel("Width (px)").fill("1440");
  await h.getByLabel("Height (px)").fill("960");
  await h.getByLabel("Print PPI").fill("240");
  await click(h, "Apply size");
  await h.screenshot({ path: "/tmp/photo-settings.png", fullPage: true });
  const [sized] = await Promise.all([
    h.waitForEvent("download"),
    click(h, "Save strip"),
  ]);
  const data = await readFile(await sized.path());
  assert.equal(data.readUInt32BE(16), 1440);
  assert.equal(data.readUInt32BE(20), 960);
  await h.emulateMedia({ media: "print" });
  const printed = await h.locator(".paper").boundingBox();
  assert.equal(printed.width, 576);
  assert.equal(printed.height, 384);
  await h.emulateMedia({ media: "screen" });
  await click(h, "Reset size");
  await h.locator(".photo-settings summary").click();
  await click(h, "Select photo 2");
  await click(h, "Retake");
  await click(h, "Start timer");
  await h.locator(".paper").waitFor();
  const [strip] = await Promise.all([
    h.waitForEvent("download"),
    click(h, "Save strip"),
  ]);
  const png = await readFile(await strip.path());
  assert.equal(png.readUInt32BE(16), 900);
  assert.equal(png.readUInt32BE(20), 2700);
  await h.emulateMedia({ media: "print" });
  assert.equal((await h.locator(".paper").boundingBox()).width, 192);
  await h.emulateMedia({ media: "screen" });
  await click(h, "Layouts");
  const download = async (name) => {
    const [file] = await Promise.all([
      h.waitForEvent("download"),
      click(h, name),
    ]);
    return readFile(await file.path());
  };
  assert.equal(await h.locator(".layout-catalog button").count(), 32);
  await click(h, "5–6");
  await click(h, "Cross");
  await h.getByText("4 of 5 filled").waitFor();
  await click(h, "All");
  await click(h, "Feature");
  await h.getByText("4 of 6 filled").waitFor();
  await click(h, "Create layout");
  await click(h, "Cell 7");
  await click(h, "Cell 8");
  await h.getByText("4 of 5 filled").waitFor();
  await h.getByLabel("Layout name").fill("Family mix");
  await click(h, "Save layout");
  const file = await download("Export");
  assert.equal(JSON.parse(file.toString()).grid.merges.length, 2);
  await click(h, "Undo");
  await h.getByText("4 of 6 filled").waitFor();
  await click(h, "Family mix");
  await h.getByText("4 of 5 filled").waitFor();
  await click(h, "Close builder");
  await click(h, "2 × 2");
  await h.getByText("4 of 4 filled").waitFor();
  assert.equal(await h.getByLabel("Caption").inputValue(), "Family night");
  assert.equal(
    await h.getByRole("button", { name: "B&W" }).getAttribute("aria-pressed"),
    "true",
  );
  await h.screenshot({ path: "/tmp/grid-studio.png", fullPage: true });
  const variants = new Set();
  for (const name of ["Bloom", "Film", "Hearts", "Birthday", "Salubong"]) {
    await click(h, name + " frame");
    await h
      .locator(".templates span")
      .getByText(name, { exact: true })
      .waitFor();
    const overlay = await download("PNG template");
    assert.equal(overlay.readUInt32BE(16), 1200);
    assert.equal(overlay.readUInt32BE(20), 1500);
    variants.add(overlay.length);
    const [svg] = await Promise.all([
      h.waitForEvent("download"),
      h.getByText("Editable SVG").click(),
    ]);
    assert.deepEqual(
      await readFile(await svg.path()),
      await readFile("public/" + svg.suggestedFilename()),
    );
  }
  assert.equal(variants.size, 5);
  const frame = await download("PNG template");
  await h
    .getByLabel("Upload frame")
    .setInputFiles({ name: "test.png", mimeType: "image/png", buffer: frame });
  await h.getByRole("button", { name: "Custom", exact: true }).waitFor();
  const output = await download("Save strip");
  assert.equal(output.readUInt32BE(16), 900);
  assert.equal(output.readUInt32BE(20), 2700);
  assert.ok(!frame.equals(output));
  await click(h, "Plain");
  await click(h, "4 × 4");
  await h.getByText("4 of 16 filled").waitFor();
  await h.getByLabel("Columns", { exact: true }).fill("6");
  await h.getByLabel("Columns", { exact: true }).press("Enter");
  await h.getByText("4 of 24 filled").waitFor();
  await h.getByLabel("Rows", { exact: true }).fill("5");
  await h.getByLabel("Rows", { exact: true }).press("Enter");
  await h.getByText("4 of 30 filled").waitFor();
  await click(h, "1 × 1");
  await h.getByText("1 of 1 filled").waitFor();
  await click(h, "2 × 2");
  await h.getByText("4 of 4 filled").waitFor();
  await h.getByLabel("Rows", { exact: true }).fill("3");
  await h.getByLabel("Rows", { exact: true }).press("Enter");
  await h.getByText("4 of 6 filled").waitFor();
  await click(h, "Open camera");
  await click(h, "Start 2 shots");
  await h.getByText("PHOTO 6 / 6").waitFor();
  await h.getByText("6 of 6 filled").waitFor();
  await click(h, "Select photo 6");
  await h.getByLabel("Zoom").fill("2");
  await click(h, "Clear photo");
  await h
    .getByLabel("Choose photos")
    .setInputFiles(["public/memory.png", "public/case.png"]);
  await h.getByText("7 of 8 filled").waitFor();
  await click(h, "Strip");
  await h.getByText("4 of 4 filled").waitFor();
  await download("Save strip");
  await click(h, "Back to game");
  await h.getByText(code, { exact: true }).first().waitFor();
  await click(phone, "Photo booth");
  await phone.screenshot({ path: "/tmp/mobile-cuts.png" });
  await phone.locator(".photo-settings summary").click();
  await phone.getByLabel("Width (px)").fill("1080");
  await phone.getByLabel("Height (px)").fill("1080");
  await click(phone, "Apply size");
  await phone.screenshot({ path: "/tmp/phone-size.png", fullPage: true });
  assert.ok(
    await phone.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await click(phone, "Reset size");
  await phone.locator(".photo-settings summary").click();
  await phone
    .getByLabel("Choose photos")
    .setInputFiles([
      "public/case.png",
      "public/memory.png",
      "public/case.png",
      "public/memory.png",
    ]);
  await phone.getByRole("button", { name: "Save strip" }).waitFor();
  await click(phone, "Select photo 3");
  await phone.getByLabel("Replace").setInputFiles("public/memory.png");
  await phone.getByText("Tap a photo", { exact: false }).waitFor();
  assert.ok(
    await phone.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await click(phone, "Layouts");
  await click(phone, "2 × 2");
  await phone.getByText("4 of 4 filled").waitFor();
  for (const device of [phone, h]) {
    if (device === h) {
      await click(h, "Photo booth");
      await click(h, "Layouts");
    }
    const sizes = await device
      .locator(".layout-catalog button")
      .evaluateAll((nodes) =>
        nodes.map((el) => [el.clientHeight, el.scrollHeight]),
      );
    assert.equal(sizes.length, 32);
    assert.ok(sizes.every(([height, content]) => height >= content));
    if (device === h) await click(h, "Back to game");
  }
  await phone.screenshot({ path: "/tmp/phone-booth.png", fullPage: true });
  assert.ok(
    await phone.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await phone.getByLabel("Import layout").setInputFiles({
    name: "layout.json",
    mimeType: "application/json",
    buffer: file,
  });
  await phone.getByText("4 of 5 filled").waitFor();
  await phone.screenshot({ path: "/tmp/mobile-builder.png", fullPage: true });
  assert.ok(
    await phone.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await phone.goBack();
  const direct = await page("photobooth");
  await direct.getByRole("heading", { name: "Photo booth" }).waitFor();
  await direct.close();
  await phone.getByLabel("Nickname").fill("Mika");
  await click(phone, "Join room");
  await h.locator(".roster").getByText(/Mika/).waitFor();
  await click(h, "Start game");
  await h.getByLabel("Rounds", { exact: true }).fill("1");
  await h.getByLabel("Questions / round").fill("1");
  await h.locator("dialog .primary").click();
  for (let i = 0; i < 3; i++) await click(h, "Next");
  await phone.locator(".choices button").first().click();
  await phone.getByText("Answer locked in!").waitFor();
  await phone.reload();
  await phone.getByText("Answer locked in!").waitFor();
  for (let i = 0; i < 4; i++) await click(h, "Next");
  await tv.getByText(/wins!/).waitFor();
  await click(h, "Back to lobby");
  const audience = await page("?join=" + code, 390, 844);
  await audience.getByLabel("Nickname").fill("Tina");
  await click(audience, "Join room");
  await h.locator(".roster").getByText(/Tina/).waitFor();
  await h.locator("article.case .launch").click();
  await h.getByLabel("Contestant").selectOption({ index: 1 });
  await h.locator("dialog .primary").click();
  for (let i = 0; i < 5; i++) {
    await phone.locator(".cases button:enabled").first().click();
    if (i) await click(h, "Next");
  }
  await click(h, "Next");
  await click(audience, "Vote Deal");
  await tv.getByText(/100% Deal/).waitFor();
  await click(phone, "DEAL");
  await click(phone, "Confirm deal");
  await tv.getByText(/wins!/).waitFor();
  await click(h, "Back to lobby");
  await h.setViewportSize({ width: 390, height: 844 });
  await h.screenshot({ path: "/tmp/mobile.png", fullPage: true });
  const l = await page("?local");
  await click(l, "Start game");
  await l.locator("dialog .primary").click();
  await click(l, "Next");
  await click(l, "Next");
  await click(l, "Next");
  await l.locator(".choices button").first().click();
  await l.getByText("Answer locked in!").waitFor();
  console.log("passed");
} finally {
  server?.kill();
  await browser.close();
}
