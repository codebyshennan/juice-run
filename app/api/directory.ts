import type postgres from "postgres";
import { randomUUID } from "node:crypto";
import { usualLines, type Contact, type Shop, type Entry } from "../domain";
import { digest } from "./presence";
type Q = postgres.TransactionSql;
export async function join(
  q: Q,
  chat: string,
  display: string,
  token?: string,
) {
  if (token) {
    const changed =
      await q`update jr_zalo_links set confirmed=true,chat=${chat},code=null where code=${token} and expires>now() and target='registration' and not confirmed`;
    if (!changed.count)
      return "Liên kết hết hạn hoặc đã dùng. / Expired or used. Reopen Connect Zalo in Juice Run.";
  }
  const name =
    String(display || "REVL")
      .replace(/[\r\n]+/g, " ")
      .trim()
      .slice(0, 30) || "REVL";
  const id = randomUUID();
  const [member] =
    await q`insert into jr_directory(id,community,chat,label) select ${id},id,${chat},${name + " · " + id.slice(0, 6).toUpperCase()} from jr_groups where name='REVL Gym' on conflict(chat) do update set chat=excluded.chat returning label`;
  if (token)
    await q`update jr_zalo_links set label=${member.label} where target='registration' and chat=${chat} and confirmed`;
  return (
    "✅ " +
    member.label +
    "\nĐã tham gia REVL. Người tổ chức thấy tên và món quen, có thể gửi QR riêng.\nJoined REVL. Organizers can see your name and usual drinks and send private payment QRs.\nLEAVE · Rời danh bạ / Leave directory"
  );
}
export async function directory(
  q: Q,
  owner: string,
  group: string,
  shop?: Shop,
) {
  const rows =
    await q`select d.id,d.label,d.chat,d.usual->${shop?.id ?? ""}::text as usual from jr_directory d join jr_members m on m.community=d.community where m.person=${owner} and d.community=${group} and not exists(select 1 from jr_zalo_links z where z.owner=${owner} and z.target='registration' and z.confirmed and z.chat=d.chat) order by d.label`;
  const [self] = rows.length
    ? await q`select recipient from jr_presence where person=${owner}`
    : [];
  return rows
    .filter((r) => !self || digest(r.chat) !== self.recipient)
    .map((r): Contact => ({
      id: r.id,
      name: r.label,
      zalo: "",
      shared: true,
      usual:
        shop && r.usual
          ? usualLines(r.usual.menu, shop.menu, r.usual.lines)
          : [],
    }));
}
export async function remember(
  q: Q,
  group: string,
  shop: Shop,
  entries: Entry[],
) {
  for (const e of entries
    .filter((e) => e.contactId)
    .sort((a, b) => a.contactId!.localeCompare(b.contactId!))) {
    const usual = {
      menu: shop.menu,
      lines: e.lines.map(({ index, qty, scoops }) => ({
        index,
        qty,
        scoops,
        note: "",
      })),
    };
    await q`update jr_directory set usual=usual || ${q.json({ [shop.id]: usual })}::jsonb where id=${e.contactId!} and community=${group} and label=${e.name}`;
  }
}
