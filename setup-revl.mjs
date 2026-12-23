import smoothies from "./hi-juice.json" with { type: "json" };
import postgres from "postgres";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
if (!process.env.DATABASE_URL) throw Error("DATABASE_URL required");
const db = postgres(process.env.DATABASE_URL);
const group = randomUUID(),
  secret = randomBytes(32).toString("hex"),
  owner = createHash("sha256").update(secret).digest("hex").slice(0, 32);
const shops = [
  {
    name: "Hi! Juice",
    revl: true,
    zalo: "",
    fee: 0,
    menu: smoothies,
  },
  {
    name: "Dừa & Nước Mía",
    cane: true,
    fee: 0,
    zalo: "",
    menu: [
      { name: "Nước dừa", price: 10000 },
      { name: "Nước mía", price: 15000 },
    ],
  },
];
try {
  await db.begin(async (q) => {
    if ((await q`select id from jr_groups where name='REVL Gym'`).length)
      throw Error("already exists");
    await q`insert into jr_users(id) values(${owner})`;
    await q`insert into jr_groups values(${group},${owner},'REVL Gym')`;
    await q`insert into jr_members values(${owner},${group})`;
    for (const shop of shops)
      await q`insert into jr_shops values(${randomUUID()},${group},${q.json(shop)})`;
    writeFileSync(".owner-secret", secret, { flag: "wx", mode: 0o600 });
  });
  console.log(group);
} finally {
  await db.end();
}
