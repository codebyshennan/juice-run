import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
try {
  const page = async () => {
    const p = await browser.newPage({ viewport: { width: 375, height: 812 } });
    p.setDefaultTimeout(5000);
    p.on("pageerror", (e) => console.error(e.message));
    return p;
  };
  const host = await page(),
    guest = await page();
  const click = (p, text) => p.getByText(text, { exact: true }).first().click();
  const fill = (p, key, value) =>
    p
      .locator('[name="' + key + '"]:visible')
      .first()
      .fill(value);
  await host.goto(process.env.TEST_ORIGIN || "http://127.0.0.1:3218");
  await click(host, "English");
  await host.getByRole("heading", { name: "REVL Gym" }).waitFor();
  assert.equal(
    await host
      .locator(
        "[name=seed],select[aria-label=Community],input[placeholder='Saigon Run Club']",
      )
      .count(),
    0,
  );
  if (process.env.QA_GROUP) {
    await host.goto("http://127.0.0.1:3218/?group=" + process.env.QA_GROUP);
    await host.locator(".tabs").getByText("Settings").click();
    await host.getByText(/Add shop/).click();
    const photo = await host.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 900;
      canvas.height = 280;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, 900, 280);
      ctx.font = "54px Arial";
      ctx.fillStyle = "black";
      ctx.fillText("Cam ép 45000", 60, 100);
      ctx.fillText("Cà phê 35000", 60, 195);
      return canvas.toDataURL().split(",")[1];
    });
    await host.locator("input[type=file]:visible").setInputFiles({
      name: "menu.png",
      mimeType: "image/png",
      buffer: Buffer.from(photo, "base64"),
    });
    await host.getByText("Append to menu").waitFor({ timeout: 25000 });
    await click(host, "Append to menu");
    const scanned = await host
      .locator("textarea[name=menu]:visible")
      .inputValue();
    console.log("OCR", scanned);
    assert.match(scanned, /45000/);
    assert.match(scanned, /35000/);
    await host.goto("http://127.0.0.1:3218/");
  }
  await host.locator(".store").filter({ hasText: "Dừa & Nước Mía" }).click();
  await host.locator(".timing summary").click();
  await fill(host, "address", "Gym");
  await fill(host, "organizer", "Shane");
  await click(host, "Add everyone’s orders");
  await host.waitForURL("**/?run=*");
  await guest.goto(host.url());
  await fill(guest, "name", "Linh");
  await guest.locator('button[aria-label^="+"]').first().click();
  await click(guest, "Gửi đơn");
  await guest.getByText("Hủy phần của tôi").waitFor();
  await guest.reload();
  await click(guest, "Sửa");
  await guest.locator('button[aria-label^="+"]').first().click();
  await click(guest, "Lưu thay đổi");
  await guest.getByText(/2 ×/).waitFor();
  const second = await page();
  await second.goto(host.url());
  await fill(second, "name", "Minh");
  await second.locator('button[aria-label^="+"]').first().click();
  await click(second, "Gửi đơn");
  await second.getByText("Hủy phần của tôi").waitFor();
  await host.getByText(/Manage order · 2/).waitFor({ timeout: 15000 });
  host.on("dialog", (d) => d.accept());
  await host.getByText(/Review shop order/).click();
  await host.getByText(/Close orders/).click();
  await host.getByText(/Sent to shop · Split bill/).click();
  await fill(host, "bank", "VCB");
  await fill(host, "account", "00000000");
  await fill(host, "holder", "QA TEST");
  await host.getByText(/I paid the shop/).click();
  if (!process.env.CHECK_QR)
    await host.route("https://img.vietqr.io/**", (route) => route.abort());
  for (const name of ["Linh", "Minh"]) {
    const row = host.locator("article").filter({ hasText: name });
    await row.getByText("Prepare QR for " + name).click();
    const qr = row.locator("img");
    const params = new URL(await qr.getAttribute("src")).searchParams;
    assert.ok((await row.innerText()).includes(params.get("addInfo")));
    assert.ok(
      (await row.innerText()).includes(
        Number(params.get("amount")).toLocaleString("vi-VN"),
      ),
    );
    if (process.env.CHECK_QR) {
      const save = row.getByText(/Save QR image/);
      await save.waitFor({ timeout: 15000 });
      const [file] = await Promise.all([
        host.waitForEvent("download"),
        save.click(),
      ]);
      assert.equal(file.suggestedFilename(), params.get("addInfo") + ".png");
      await file.saveAs("/tmp/juice-run-" + name + ".png");
      console.log(name, params.get("amount"), params.get("addInfo"));
    }
  }
  await host.getByText(/Send links via Zalo/).click();
  const queue = host.locator(".panel:visible");
  const first = await queue.locator("h3").innerText();
  await host.getByText(/Next person/).click();
  assert.notEqual(await queue.locator("h3").innerText(), first);
  await click(host, "Close queue");
  await guest.getByText("Tôi đã chuyển khoản").waitFor({ timeout: 15000 });
  await click(guest, "Tôi đã chuyển khoản");
  await guest.getByText(/Chờ xác nhận/).waitFor();
  await host.reload();
  await host
    .locator("article")
    .filter({ hasText: "Linh" })
    .getByText("Paid", { exact: true })
    .click();
  await host.getByText(/JR[A-F0-9]+ · Paid/).waitFor();
  for (const p of [host, guest])
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  const old = host.url();
  await host.locator("a.logo").click();
  await host.locator(".tabs").getByText("Activity").click();
  await host
    .getByRole("button", { name: /Repeat order/ })
    .first()
    .click();
  await host.getByText("Reuse drinks", { exact: true }).click();
  await host.waitForURL("**/?run=*");
  assert.notEqual(old, host.url());
  await guest.goto(host.url());
  await guest.getByText(/Đặt món quen/).click();
  await guest.getByText(/2 ×/).waitFor();
  console.log("Mobile ordering and manual verification passed");
} finally {
  await browser.close();
}
