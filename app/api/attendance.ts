import { digest as recipient } from "./presence";
import { randomBytes, randomUUID } from "node:crypto";
import type postgres from "postgres";
import {
  check,
  price,
  usualLines,
  type Contact,
  type Run,
  type Line,
} from "../domain";
import { sql, enabled } from "./bot";
import { sendText } from "./reply";
type Q = postgres.TransactionSql;
const money = (v: number) => v.toLocaleString("vi-VN") + "₫";
export async function invite(
  q: Q,
  run: string,
  owner: string,
  d: Run,
  deadline: Date,
  id: string,
  checkedIn: boolean,
) {
  check(
    enabled &&
      !d.stage &&
      typeof id === "string" &&
      !Object.values(d.entries).some((e) => e.contactId === id),
  );
  const [u] =
    await q`select preferences from jr_users where id=${owner} for update`;
  const c: Contact = u.preferences.contacts?.find((c: Contact) => c.id === id);
  check(c);
  const [l] =
    await q`select chat from jr_zalo_links where owner=${owner} and target=${id} and confirmed for update`;
  check(l?.chat);
  const [presence] =
    await q`select until_at>clock_timestamp() as active from jr_presence where recipient=${recipient(l.chat)} for update`;
  check(checkedIn ? presence?.active : presence?.active !== false);

  const prior = u.preferences["friend:" + d.shop.id + ":" + id];
  const usual = prior ? usualLines(prior.menu, d.shop.menu, prior.lines) : [];
  const code = randomBytes(3).toString("hex").toUpperCase();
  const closing = deadline.toLocaleTimeString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
  });
  const text = [
    "🥤 REVL · " + d.shop.name + " · " + code,
    "Chốt đơn / Closes " + closing + " VN",
    ...(usual.length
      ? [
          "Món quen / Usual: " +
            usual
              .map(
                (l) =>
                  l.qty +
                  " × " +
                  d.shop.menu[l.index].name +
                  " " +
                  l.note +
                  (l.scoops ? " + " + l.scoops + " × protein" : ""),
              )
              .join(", ") +
            " · " +
            money(price(d.shop.menu, usual, d.shop.revl)),
          "YES · Đặt món quen / Order usual",
        ]
      : []),
    "MENU · Xem món / See menu",
    "SKIP · Bỏ qua / Pass",
    "STOP · Ngắt kết nối / Disconnect",
  ].join("\n");
  check(text.length <= 2000);
  check(
    (
      await q`insert into jr_attendance(run,contact,recipient,code,usual) select ${run},${id},${recipient(l.chat)},${code},${q.json(usual)} where clock_timestamp()<${deadline} on conflict do nothing`
    ).count,
  );
  return { run, id, chat: l.chat as string, text };
}
export async function deliver(job: Awaited<ReturnType<typeof invite>>) {
  const state = await sendText(job.chat, job.text);
  await sql`update jr_attendance set state=${state} where run=${job.run} and contact=${job.id} and state='unknown'`;
  return { state };
}
export async function respond(q: Q, chat: string, command: string) {
  const match = /^(YES|MENU|SKIP|[1-9][0-9]?\+?)(?:\s+([A-F0-9]{6}))?$/.exec(
    command,
  );
  if (!match) return null;
  const [, action, code] = match;
  const candidates =
    await q`select a.run,a.code from jr_attendance a join jr_runs r on a.run=r.id join jr_zalo_links l on l.owner=r.organizer and l.target=a.contact::text where l.confirmed and l.chat=${chat} and a.recipient=${recipient(chat)} and a.created>now()-interval '24 hours' and a.state!='rejected' ${code ? q`and a.code=${code}` : q``} order by a.created desc limit 5`;
  const closed = "Không có lời mời đang mở. / No open invitation.";
  if (!candidates.length) return closed;
  if (candidates.length > 1)
    return (
      "Thêm mã đơn / Include the run code, e.g. " +
      action +
      " " +
      candidates[0].code
    );
  const [r] =
    await q`select * from jr_runs where id=${candidates[0].run} for update`;
  const d: Run = r.data;
  if (d.stage !== 0) return closed;
  const [a] =
    await q`select a.*,u.preferences->'contacts' as contacts from jr_attendance a join jr_users u on u.id=${r.organizer} join jr_zalo_links l on l.owner=u.id and l.target=a.contact::text where a.code=${candidates[0].code} and l.chat=${chat} and l.confirmed and clock_timestamp()<${r.deadline} for update of a,l`;
  if (!a) return closed;
  const c: Contact = a.contacts?.find((c: Contact) => c.id === a.contact);
  if (
    !c ||
    ["ordered", "skipped"].includes(a.state) ||
    Object.values(d.entries).some((e) => e.contactId === a.contact)
  )
    return "Đã xử lý. / Already handled. Contact the organizer for changes.";
  if (action === "SKIP") {
    await q`update jr_attendance set state='skipped' where code=${a.code}`;
    return "Đã bỏ qua. / Skipped this run.";
  }
  if (action === "MENU" || (action === "YES" && !a.usual.length)) {
    const menu = d.shop.menu
      .map((i, n) => n + 1 + ". " + i.name + " · " + money(i.price))
      .join("\n");
    return menu.length > 1800
      ? "Xem thực đơn / Menu " + process.env.APP_ORIGIN + "/?run=" + r.id
      : d.shop.name +
          "\n" +
          menu +
          "\nĐặt 1 ly / Order one, e.g. 1 " +
          a.code +
          (d.shop.revl
            ? "\n1+ · Thêm 1 muỗng / Extra protein +15.000₫ (không giảm / no discount)"
            : "");
  }
  const extra = action.endsWith("+");
  if (extra && !d.shop.revl) return "Không có protein / Protein unavailable";
  const lines: Line[] =
    action === "YES"
      ? a.usual
      : [
          {
            ...(extra ? { scoops: 1 } : {}),
            index: parseInt(action, 10) - 1,
            qty: 1,
            note: "",
          },
        ];
  if (!d.shop.menu[lines[0].index] || Object.keys(d.entries).length >= 100)
    return "Chưa đặt được. / Unable to order. Try MENU or contact the organizer.";
  const assisted = randomUUID(),
    subtotal = price(d.shop.menu, lines, d.shop.revl);
  d.entries["guest:" + assisted] = {
    assisted,
    contactId: c.id,
    name: c.name,
    lines,
    subtotal,
    member: false,
    version: 1,
    link: randomUUID(),
    ref: "JR" + randomBytes(7).toString("hex").toUpperCase(),
  };
  if (
    !(
      await q`update jr_runs set data=${q.json(d)} where id=${r.id} and deadline>clock_timestamp()`
    ).count
  )
    return closed;
  await q`update jr_attendance set state='ordered' where code=${a.code}`;
  return (
    "✅ Đã đặt / Ordered · " +
    d.shop.name +
    " · " +
    money(subtotal) +
    (extra ? " (+1 protein)" : "") +
    " (tạm tính / estimated)"
  );
}
