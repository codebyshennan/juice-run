import type postgres from "postgres";
import { createHash, randomBytes } from "node:crypto";
import { check } from "../domain";
type Q = postgres.TransactionSql;
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
const expires = (date: Date) =>
  date.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  });
export async function botPresence(q: Q, chat: string, action: string) {
  const key = digest(chat);
  if (action === "STOP") {
    await q`delete from jr_presence where recipient=${key}`;
    return;
  }
  if (action === "WEB") {
    const code = randomBytes(8).toString("hex").toUpperCase();
    await q`insert into jr_presence(recipient,code_hash,code_until) values(${key},${digest(code)},now()+interval '10 minutes') on conflict(recipient) do update set code_hash=excluded.code_hash, code_until=excluded.code_until`;
    return (
      "Mã riêng / Private code (10 min)\n" +
      code +
      "\nNhập tại " +
      process.env.APP_ORIGIN +
      " để điểm danh. Không chia sẻ.\nEnter on Juice Run to check in. Do not share."
    );
  }
  if (action === "IN" || action === "OUT") {
    const [p] =
      await q`insert into jr_presence(recipient,until_at) values(${key},case when ${action}::text='IN' then now()+interval '90 minutes' else now() end) on conflict(recipient) do update set until_at=excluded.until_at,code_hash=null,code_until=null returning until_at`;
    if (action === "OUT")
      return "Đã rời REVL. Gửi IN để quay lại.\nChecked out. Send IN to check in again.";
    const time = expires(p.until_at);
    return (
      "✅ REVL · " +
      time +
      " VN\nBạn đã điểm danh trong 90 phút. Gửi OUT để rời sớm.\nChecked in for 90 minutes. Only paired organizers can see you. Send OUT to leave early."
    );
  }
  if (action === "STATUS") {
    const [p] =
      await q`select until_at from jr_presence where recipient=${key} and until_at>now()`;
    return p
      ? "REVL · Đến / Until " + expires(p.until_at) + " VN · OUT"
      : "REVL · Chưa điểm danh / Not checked in · IN";
  }
}
export async function webPresence(
  q: Q,
  person: string,
  action: string,
  code?: string,
  guestName?: string,
) {
  const guestKey = "web:" + person;
  if (action === "checkIn" && guestName) {
    await q`update jr_users set preferences=preferences || ${q.json({ checkInName: guestName })}::jsonb where id=${person}`;
    check(
      (
        await q`insert into jr_presence(recipient,person,until_at) values(${guestKey},${person},now()+interval '90 minutes') on conflict(person) do update set until_at=excluded.until_at where jr_presence.recipient=excluded.recipient`
      ).count,
    );
  } else if (action === "checkIn" && code) {
    await q`delete from jr_presence where recipient=${guestKey} and person=${person}`;

    check(typeof code === "string" && /^[a-f0-9]{16}$/i.test(code.trim()));
    check(
      (
        await q`update jr_presence set person=${person},until_at=now()+interval '90 minutes',code_hash=null,code_until=null where code_hash=${digest(code.trim().toUpperCase())} and code_until>clock_timestamp() and not exists(select 1 from jr_presence where person=${person})`
      ).count,
    );
  } else if (
    action === "checkIn" ||
    action === "checkOut" ||
    action === "forgetDevice"
  ) {
    check(
      (
        await q`update jr_presence set until_at=case when ${action}::text='checkIn' then now()+interval '90 minutes' else now() end,person=case when ${action}::text='forgetDevice' then null else person end,code_hash=null,code_until=null where person=${person}`
      ).count,
    );
  }
  const [p] =
    await q`select recipient=${guestKey} as guest,case when until_at>now() then until_at end as until from jr_presence where person=${person}`;
  return p ?? null;
}
