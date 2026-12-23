import assert from "node:assert/strict";
const origin = "http://127.0.0.1:3218";
function session() {
  let cookie = "";
  return async (action, args = {}, status = 200) => {
    const r = await fetch(origin + "/api", {
      method: "POST",
      headers: { origin, cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...args }),
    });
    assert.equal(r.status, status, action + " " + r.status);
    cookie = r.headers.get("set-cookie")?.split(";")[0] || cookie;
    return r.json();
  };
}
const host = session(),
  guest = session(),
  other = session();
await host("createGroup", { name: "Gym QA" }, 409);
const { shops, group, runs } = await host("read");
assert.equal(group, null);
assert.equal(runs.length, 0);
assert.ok(shops.some((s) => s.revl) && shops.some((s) => s.cane));
await host("shop", { shop: shops[0] }, 409);
const args = {
  key: crypto.randomUUID(),
  group,
  shop: shops[0].id,
  minutes: 30,
  address: "Gym",
  bank: { bank: "VCB", account: "00000000", holder: "TEST ONLY" },
};
const { run } = await host("start", args);
assert.equal((await host("start", args)).run, run);
assert.equal((await guest("read", { run })).bank, undefined);
await guest("advance", { run, stage: 0 }, 409);
const order = {
  run,
  name: "Minh",
  lines: [{ index: 0, qty: 1, note: "ít đá" }],
  version: 0,
};
const { mine } = await guest("save", order);
await guest("save", order, 409);
assert.equal((await other("read", { run })).rows.length, 0);
await host("advance", { run, stage: 0, review: [[mine.ref, 0]] }, 409);
await host("advance", { run, stage: 0 });
await guest("remove", { run, original: mine.ref, version: 1 }, 409);
await host("advance", { run, stage: 1 });
await host("finalize", {
  shopPaid: true,
  bank: args.bank,
  run,
  refs: [mine.ref],
  bill: { mode: "equal", fee: 10001, service: 0, discount: 0, adjust: [0] },
});
assert.equal(
  (await guest("read", { run })).mine.due,
  shops[0].menu[0].price + 10001,
);
assert.equal((await other("read", { run })).bank, undefined);
if (process.env.TEST_BOT === "fixture") {
  const event = async (
    text,
    chat,
    kind = "PRIVATE",
    secret = "01234567890123456789012345678901",
  ) =>
    fetch(origin + "/api/zalo", {
      method: "POST",
      headers: {
        "X-Bot-Api-Secret-Token": secret,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        event_name: "message.text.received",
        message: {
          chat: { id: chat, chat_type: kind },
          from: { is_bot: false, display_name: "Tester" },
          text,
        },
      }),
    });
  const target = mine.ref;
  const { links } = await guest("pair", { run, target });
  const { code } = links[target];
  assert.ok(code);
  assert.equal((await event(code, "fixture", "PRIVATE", "bad")).status, 403);
  await event(code, "fixture", "GROUP");
  assert.equal((await guest("read", { run })).links[target].code, code);
  await event(code, "fixture");
  await event(code, "fixtureReject");
  await guest("confirmBot", { run, target, label: "Tester" });
  const request = { run, ref: target, attempt: 1 };
  assert.ok((await host("read", { run })).delivery[target].connected);
  await guest("notify", request, 409);
  await host("notify", { ...request, link: mine.link }, 409);
  assert.equal((await host("notify", request)).state, "accepted");
  await host("notify", request, 409);
  await host("notify", { ...request, attempt: 2 }, 409);
  await event("STOP", "fixture");
  assert.equal((await host("read", { run })).delivery[target].connected, false);
  console.log(
    "Private opt-in, webhook authentication, duplicate protection and STOP passed",
  );
}
const pay = { run, ref: mine.ref, from: "unpaid", to: "pending" };
await other("payment", pay, 409);
assert.equal(
  (await other("read", { run, link: mine.link })).mine.ref,
  mine.ref,
);
await guest("payment", pay);
await guest("payment", { ...pay, from: "pending", to: "paid" }, 409);
await host("payment", { ...pay, from: "pending", to: "paid" });
for (const stage of [2, 3, 4]) await host("advance", { run, stage });
assert.equal((await guest("read", { run })).complete, true);
const recovered = session();
await recovered("restore", await host("backup"));
assert.ok((await recovered("read", { run })).host);
console.log("Organizer, two guests and recovery passed");
const parallel = await host("start", { ...args, key: crypto.randomUUID() });
const concurrent = await Promise.all([
  guest("save", { ...order, run: parallel.run }),
  other("save", { ...order, run: parallel.run }),
]);
assert.equal(Math.max(...concurrent.map((r) => r.count)), 2);
const before = concurrent[0].mine;
await guest("remove", { run: parallel.run, version: 1, original: before.ref });
await guest("save", { ...order, run: parallel.run });
await guest(
  "remove",
  { run: parallel.run, version: 1, original: before.ref },
  409,
);
assert.equal((await host("read", { run: parallel.run })).rows.length, 2);
console.log("Concurrent writes and stale cancellation passed");
const repeat = { run, key: crypto.randomUUID() };
await guest("repeat", repeat, 409);
const again = await host("repeat", repeat);
assert.equal(again.run, repeat.key);
assert.equal((await host("repeat", repeat)).run, again.run);
const fresh = await guest("read", again);
assert.equal(fresh.count, 0);
assert.deepEqual(fresh.usual, order.lines);
assert.equal(fresh.bank, undefined);
assert.equal(
  (await guest("save", { ...order, ...again, lines: fresh.usual })).mine
    .subtotal,
  mine.subtotal,
);
const batch = await host("start", { ...args, key: crypto.randomUUID() });
const assist = {
  ...order,
  ...batch,
  assisted: crypto.randomUUID(),
  name: "Linh",
};
await guest("save", assist, 409);
await host("save", { ...assist, zalo: "https://zalo.me/jrtestlinh" });
await host("save", assist, 409);
const assisted2 = await host("save", {
  ...assist,
  name: "Minh",
  assisted: crypto.randomUUID(),
});
assert.equal(assisted2.mine, undefined);
assert.equal(assisted2.rows.length, 2);
assert.notEqual(assisted2.rows[0].link, assisted2.rows[1].link);
const payer = await host("save", { ...order, ...batch, name: "Shane" });
await guest("read", { ...batch, link: assisted2.rows[0].link }, 409);
await host("advance", { ...batch, stage: 0 });
await host("advance", { ...batch, stage: 1 });
const confirmBill = {
  ...batch,
  refs: payer.rows.map((r) => r.ref),
  bank: args.bank,
  bill: { mode: "equal", fee: 0, service: 0, discount: 0, adjust: [0, 0, 0] },
};
await host("finalize", confirmBill, 409);
const locked = await host("finalize", { ...confirmBill, shopPaid: true });
assert.equal(locked.mine.status, "payer");
assert.equal(locked.rows.filter((r) => r.status === "unpaid").length, 2);
for (const e of assisted2.rows) {
  const privateBill = await guest("read", { ...batch, link: e.link });
  assert.equal(privateBill.mine.name, e.name);
  assert.equal(privateBill.contacts, undefined);
  assert.equal(privateBill.mine.contactId, undefined);
  assert.ok(!JSON.stringify(privateBill).includes("jrtestlinh"));
  assert.equal(privateBill.rows.length, 0);
  assert.equal(privateBill.host, false);
  assert.equal(privateBill.bank.account, args.bank.account);
}
console.log("Assisted ordering, single payer, private links passed");

const [contact] = (await host("read")).prefs.contacts;
assert.equal(contact.name, "Linh");
if (process.env.TEST_BOT === "fixture") {
  const target = contact.id;
  const { links } = await host("pair", { target });
  await fetch(origin + "/api/zalo", {
    method: "POST",
    headers: {
      "X-Bot-Api-Secret-Token": "01234567890123456789012345678901",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      event_name: "message.text.received",
      message: {
        chat: { id: "fixtureReject", chat_type: "PRIVATE" },
        from: { is_bot: false, display_name: "Linh" },
        text: links[target].code,
      },
    }),
  });
  await host("confirmBot", { target, label: "Linh" });
  const ref = locked.rows.find((e) => e.contactId === target).ref;
  assert.equal(
    (await host("notify", { ...batch, ref, attempt: 1 })).state,
    "rejected",
  );
  await host("notify", { ...batch, ref: locked.mine.ref, attempt: 1 }, 409);
  console.log("Contact pairing, payer exclusion and provider rejection passed");
}
assert.equal((await guest("read")).prefs.contacts, undefined);
await guest("removeContact", { contact }, 409);
assert.equal(
  (await host("contact", { contact: { ...contact, name: "Linh QA" } })).prefs
    .contacts[0].name,
  "Linh QA",
);
assert.deepEqual((await host("removeContact", { contact })).prefs.contacts, []);
console.log("Private contact isolation, edit and removal passed");
const owed = (await host("read")).balances.filter((b) => b.id === batch.run);
assert.equal(owed.length, 2);
assert.deepEqual((await guest("read")).balances, []);
const e = assisted2.rows[0];
await guest("payment", {
  ...batch,
  link: e.link,
  ref: e.ref,
  from: "unpaid",
  to: "pending",
});
assert.equal(
  (await host("read")).balances.find((b) => b.link === e.link).status,
  "pending",
);
await host("payment", { ...batch, ref: e.ref, from: "pending", to: "paid" });
assert.ok(!(await host("read")).balances.some((b) => b.link === e.link));
const cloned = await host("repeat", {
  ...batch,
  key: crypto.randomUUID(),
  restoreGroup: true,
});
const copied = await host("read", cloned);
assert.equal(copied.rows.length, 3);
assert.ok(
  copied.rows.every(
    (r) =>
      !r.status &&
      !r.member &&
      !locked.rows.some((o) => o.ref === r.ref || o.link === r.link),
  ),
);
for (const name of ["An", "Bao"])
  await host("contact", {
    contact: { name, zalo: "https://zalo.me/test" + name },
  });
const ids = (await host("read")).prefs.contacts.map((c) => c.id);
const groupArgs = { ...cloned, ids, lines: order.lines };
await guest("batch", groupArgs, 409);
await host("batch", { ...groupArgs, ids: [ids[0], ids[0]] }, 409);
assert.equal((await host("batch", groupArgs)).count, 5);
await host("batch", groupArgs, 409);
const next = await host("start", { ...args, key: crypto.randomUUID() });
const filled = await host("batch", { ...next, ids, usual: true });
assert.equal(filled.count, 2);
for (const row of filled.rows) assert.deepEqual(row.lines, order.lines);
console.log(
  "Balances, repeat, batch authorization, rollback and usuals passed",
);
