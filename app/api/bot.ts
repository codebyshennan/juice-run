import { digest } from "./presence";
import sharp from "sharp";
import postgres from "postgres";
import { randomBytes } from "node:crypto";
import { check, type Run, type Contact } from "../domain";
export const sql = postgres(process.env.DATABASE_URL!, {
  prepare: false,
  max: 4,
});
export const enabled =
  !!process.env.APP_ORIGIN &&
  !!process.env.NEXT_PUBLIC_ZALO_BOT_URL &&
  !!process.env.ZALO_BOT_TOKEN &&
  (process.env.ZALO_WEBHOOK_SECRET?.length ?? 0) >= 32;
type Q = postgres.TransactionSql;
export async function linkState(q: Q, owner: string) {
  if (!enabled) return {};
  const links =
    await q`select target,chat,label,confirmed,expires,case when expires>now() then code end as code from jr_zalo_links where owner=${owner} and (confirmed or expires>now())`;
  const keys = links
    .filter((l) => l.confirmed && l.chat)
    .map((l) => digest(l.chat));
  const active = keys.length
    ? await q`select recipient,until_at>now() as present from jr_presence where recipient in ${q(keys)} and until_at is not null`
    : [];
  const status = new Map(active.map((p) => [p.recipient, p.present]));
  return Object.fromEntries(
    links.map(({ target, chat, ...v }) => [
      target,
      {
        ...v,
        present: v.confirmed && chat ? status.get(digest(chat)) : undefined,
      },
    ]),
  );
}
export async function pair(
  q: Q,
  owner: string,
  target: string,
  action: string,
  label?: string,
) {
  check(enabled);
  if (action === "pair") {
    const code = "JR" + randomBytes(10).toString("hex").toUpperCase();
    await q`insert into jr_zalo_links(owner,target,code,expires) values(${owner},${target},${code},now()+interval '15 minutes') on conflict(owner,target) do update set code=excluded.code,expires=excluded.expires,chat=null,label=null,confirmed=false`;
  } else if (action === "confirmBot") {
    check(label);
    const [linked] =
      await q`update jr_zalo_links set confirmed=true where owner=${owner} and target=${target} and label=${label} and chat is not null and expires>now() and not confirmed returning chat`;
    check(linked);
    return String(linked.chat);
  } else {
    check(action === "unlink");
    await q`delete from jr_zalo_links where owner=${owner} and target=${target}`;
  }
}
export async function reserve(
  q: Q,
  owner: string,
  id: string,
  d: Run,
  ref: string,
  attempt: number,
) {
  check(enabled && d.final && d.bank && [1, 2].includes(attempt));
  const person = Object.keys(d.entries).find((k) => d.entries[k].ref === ref);
  check(person);
  const entry = d.entries[person];
  check(
    entry.status === "unpaid" && entry.due && entry.link && person !== owner,
  );
  const assisted = !!entry.assisted;
  const [listed] =
    assisted && entry.contactId
      ? await q`select d.chat from jr_directory d join jr_members m on m.community=d.community where d.id=${entry.contactId} and d.label=${entry.name} and m.person=${owner} for update of d`
      : [];
  if (assisted && !listed) {
    const [u] =
      await q`select preferences->'contacts' as contacts from jr_users where id=${owner} for update`;
    check(
      entry.contactId &&
        u.contacts?.some(
          (c: Contact) => c.id === entry.contactId && c.name === entry.name,
        ),
    );
  }
  const [linked] = listed
    ? [listed]
    : await q`select chat from jr_zalo_links where owner=${assisted ? owner : person} and target=${assisted ? entry.contactId! : ref} and confirmed for update`;
  check(linked?.chat);
  if (attempt === 2)
    check(
      (
        await q`select 1 from jr_zalo_requests where run=${id} and ref=${ref} and attempt=1 and state='accepted' and created<now()-interval '1 hour'`
      ).length,
    );
  check(
    (
      await q`insert into jr_zalo_requests(run,ref,attempt,state) values(${id},${ref},${attempt},'unknown') on conflict do nothing`
    ).count,
  );
  const bank = d.bank;
  const photo =
    "https://img.vietqr.io/image/" +
    bank.bank +
    "-" +
    bank.account +
    "-compact2.png?" +
    new URLSearchParams({
      amount: String(entry.due),
      addInfo: ref,
      accountName: bank.holder,
    });
  const caption =
    (attempt === 2 ? "Nhắc thanh toán · " : "") +
    "REVL · Juice Run" +
    (d.organizerName ? " · " + d.organizerName : "") +
    "\n" +
    entry.name +
    " · " +
    entry.due.toLocaleString("vi-VN") +
    " ₫\n" +
    ref +
    "\n" +
    process.env.APP_ORIGIN +
    "/?run=" +
    id +
    "#" +
    entry.link +
    "\nGửi STOP để ngừng nhận tin.";
  return {
    id,
    ref,
    attempt,
    payload: { chat_id: linked.chat, caption, photo },
  };
}
export async function dispatch(job: Awaited<ReturnType<typeof reserve>>) {
  let state = "unknown";
  try {
    const image = await fetch(job.payload.photo, {
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    if (!image.ok || !image.headers.get("content-type")?.startsWith("image/"))
      throw Error("QR unavailable");
    const bytes = await image.arrayBuffer();
    if (bytes.byteLength > 3000000) throw Error("QR too large");
    const png = await sharp(Buffer.from(bytes), { limitInputPixels: 4000000 })
      .png()
      .toBuffer();
    const body = new FormData();
    body.set(
      "photo",
      new Blob([new Uint8Array(png)], { type: "image/png" }),
      "vietqr.png",
    );
    body.set("chat_id", job.payload.chat_id);
    body.set("caption", job.payload.caption);
    const res = await fetch(
      "https://bot-api.zaloplatforms.com/bot" +
        process.env.ZALO_BOT_TOKEN +
        "/sendPhoto",
      {
        method: "POST",
        redirect: "error",
        body,
        signal: AbortSignal.timeout(8500),
      },
    );
    const data = await res.json();
    if (res.ok && data.ok === true && data.result?.message_id)
      state = "accepted";
    else if (data.ok === false) state = "rejected";
  } catch {
    /* A timeout may still mean Zalo received the request. Never auto-retry. */
  }
  await sql`update jr_zalo_requests set state=${state} where run=${job.id} and ref=${job.ref} and attempt=${job.attempt}`;
  return { state };
}
