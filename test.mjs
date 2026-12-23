import test from "node:test";
import assert from "node:assert/strict";
import { price, finalize, change, split } from "./app/domain.ts";
test("integer VND conservation across all delivery modes", () => {
  for (const mode of ["host", "value", "manual", "equal"]) {
    const rows = [35000, 45000, 35000].map((subtotal) => ({ subtotal }));
    const { covered, total } = finalize(rows, {
      mode,
      fee: 10001,
      manual: [5000, 5000, 1],
      service: 123,
      discount: 444,
      adjust: [-500, 0, 300],
    });
    assert.equal(total, 115000 + 10001 + 123 - 444 - 200);
    assert.equal(
      rows.reduce((n, r) => n + r.due, covered),
      total,
    );
  }
  assert.deepEqual(split(101, [1, 3]), [25, 76]);
  assert.throws(() =>
    finalize([{ subtotal: 5 }], {
      mode: "manual",
      manual: [4],
      fee: 6,
      service: 0,
      discount: 0,
      adjust: [0],
    }),
  );
});
test("price ignores client amount and rejects fractions", () => {
  const menu = [{ price: 45000 }];
  assert.equal(price(menu, [{ qty: 2, index: 0, note: "", price: 1 }]), 90000);
  assert.throws(() => price(menu, [{ qty: 1.5, index: 0, note: "" }]));
});
test("claim, verification, replay and refund", () => {
  assert.throws(() => change("unpaid", "paid", false));
  assert.ok(change("unpaid", "pending", false));
  assert.throws(() => change("pending", "paid", false));
  assert.ok(change("pending", "paid", true));
  assert.equal(change("paid", "paid", true), false);
  assert.ok(change("paid", "refunded", true));
  assert.throws(() => change("refunded", "paid", true));
});

import { menuText, usualLines } from "./app/domain.ts";
test("Vietnamese OCR prices and ambiguous lines", () => {
  assert.equal(
    menuText("CAM ÉP 45.000đ\nNước dừa 35K\nMơ 40 000 VND\nTrà 25\nMENU"),
    "CAM ÉP 45000\nNước dừa 35000\nMơ 40000",
  );
});
test("usual follows reordered menu but never silently substitutes", () => {
  const a = { name: "Cam", price: 10000 },
    b = { name: "Cafe", price: 20000 },
    lines = [{ index: 0, qty: 2, note: "ít đá" }];
  assert.deepEqual(usualLines([a, b], [b, a], lines), [
    { ...lines[0], index: 1 },
  ]);
  for (const menu of [[a, a], [b]])
    assert.deepEqual(usualLines([a, b], menu, lines), []);
});
import { savings } from "./app/domain.ts";
test("REVL bundles use Vietnam cutoff day and exclude trial and unverified cups", () => {
  const rows = [1, 3, 2, 2].map((qty, i) => ({
    ref: String(i),
    member: i !== 2,
    subtotal: qty * 80000,
    lines: [{ qty }],
  }));
  const refs = ["0", "1", "2"];
  assert.deepEqual(
    savings(rows, refs, "2026-12-20T17:00:00Z", "monday"),
    [8000, 24000, 0, 0],
  );
  assert.deepEqual(
    savings(rows, refs, "2026-12-20T16:59:59Z", "weekend"),
    [20000, 60000, 0, 0],
  );
  assert.deepEqual(
    savings(rows, refs, "2026-12-22", "daily"),
    [12000, 36000, 0, 0],
  );
  assert.deepEqual(savings(rows, ["0"], "2026-12-20", "weekend"), [0, 0, 0, 0]);
  assert.throws(() => savings(rows, refs, "2026-12-22", "weekend"));
});
import { zaloLink } from "./app/domain.ts";
test("Zalo accepts Vietnamese numbers and private profile URLs only", () => {
  assert.equal(zaloLink("+84 912 345 678"), "https://zalo.me/0912345678");
  assert.equal(
    zaloLink("https://zalo.me/juice-test/"),
    "https://zalo.me/juice-test",
  );
  for (const value of [
    "https://zalo.me.fake/hi",
    "https://zalo.me/g/team",
    "javascript:alert(1)",
    "..",
    "123",
  ])
    assert.throws(() => zaloLink(value));
});
test("tips and other expenses split equally and conserve every dong", () => {
  const rows = [10000, 15000, 10000].map((subtotal) => ({ subtotal }));
  const bill = {
    mode: "host",
    fee: 0,
    service: 0,
    discount: 0,
    adjust: [0, 0, 0],
    tip: 1000,
    other: 1,
  };
  assert.equal(finalize(rows, bill).total, 36001);
  assert.deepEqual(
    rows.map((r) => r.shared),
    [333, 334, 334],
  );
  assert.throws(() => finalize(rows, { ...bill, tip: -1 }));
});
import { message } from "./app/domain.ts";
test("Hi! Juice extra protein always costs full price", () => {
  const menu = [{ name: "Berry", price: 99000 }];
  const line = { index: 0, qty: 1, note: "", scoops: 1 };
  assert.throws(() => price(menu, [line]));
  for (const scoops of [-1, 0.5, 2, null])
    assert.throws(() => price(menu, [{ ...line, scoops }], true));
  for (const [qty, offer, date, total] of [
    [1, "daily", "2026-12-22", 99150],
    [2, "monday", "2026-12-21", 193200],
    [4, "weekend", "2026-12-20", 312000],
  ]) {
    const lines = [{ ...line, qty }];
    const subtotal = price(menu, lines, true);
    const row = { lines, subtotal, member: true, ref: "a" };
    assert.equal(subtotal - savings([row], ["a"], date, offer)[0], total);
    if (qty === 2)
      assert.match(
        message({ menu, revl: true }, [row], "REVL"),
        /1 × Berry\n• 1 × Berry \+ 1 muỗng protein/,
      );
  }
});
