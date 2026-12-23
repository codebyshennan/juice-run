import { join } from "../directory";
import { botPresence } from "../presence";
import { respond } from "../attendance";
import { reply, replies } from "../reply";
import { createHash, timingSafeEqual } from "node:crypto";
import { enabled, sql } from "../bot";
export async function POST(req: Request) {
  const secret = Buffer.from(process.env.ZALO_WEBHOOK_SECRET ?? "");
  const given = Buffer.from(req.headers.get("X-Bot-Api-Secret-Token") ?? "");
  if (
    !enabled ||
    given.length !== secret.length ||
    !timingSafeEqual(given, secret)
  )
    return new Response(null, { status: 403 });
  const body = await req.json().catch(() => null);
  const m = body?.message;
  if (
    body?.event_name === "message.text.received" &&
    m?.chat?.chat_type === "PRIVATE" &&
    typeof m.chat.id === "string" &&
    m.chat.id &&
    m.from?.is_bot === false &&
    typeof m.text === "string"
  ) {
    const code = m.text.trim().toUpperCase();
    const chat = m.chat.id;
    const kind = await sql.begin(
      async (q): Promise<keyof typeof replies | { text: string } | null> => {
        if (m.message_id) {
          const digest = createHash("sha256")
            .update(JSON.stringify([chat, m.message_id]))
            .digest("hex");
          if (
            !(
              await q`insert into jr_zalo_inbox(digest) values(${digest}) on conflict do nothing`
            ).count
          )
            return null;
          await q`delete from jr_zalo_inbox where received<now()-interval '7 days'`;
        }
        const registration = /^JOIN(?: (JR[A-F0-9]{20}))?$/.exec(code);
        if (registration)
          return {
            text: await join(q, chat, m.from.display_name, registration[1]),
          };
        if (code === "LEAVE" || code === "STOP") {
          await q`update jr_zalo_links set confirmed=false,chat=null,label=null,expires=now() where chat=${chat} and target='registration'`;
          await q`delete from jr_directory where chat=${chat}`;
          if (code === "LEAVE")
            return {
              text: "Đã rời danh bạ REVL. / Removed from the REVL directory. STOP disconnects private pairings too.",
            };
        }
        const presence = await botPresence(q, chat, code);
        if (presence && code !== "STATUS") return { text: presence };
        if (code === "STOP") {
          await q`delete from jr_zalo_links where chat=${chat}`;
          return "stopped";
        }
        if (code === "STATUS") {
          const links =
            await q`select confirmed from jr_zalo_links where chat=${chat} and (confirmed or expires>now())`;
          const listed = (
            await q`select label from jr_directory where chat=${chat}`
          )[0];
          if (listed)
            return {
              text:
                presence +
                "\nREVL · " +
                listed.label +
                "\nLEAVE · Rời danh bạ / Leave directory",
            };
          const state = links.some((l) => !l.confirmed)
            ? "received"
            : links.length
              ? "connected"
              : "offline";
          return { text: presence + "\n" + replies[state] };
        }
        if (/^JR[A-F0-9]{20}$/.test(code)) {
          const label = String(m.from.display_name || "Zalo").slice(0, 80);
          const result =
            await q`update jr_zalo_links set chat=${chat},label=${label},code=null where target!='registration' and code=${code} and expires>now() and chat is null`;
          return result.count ? "received" : "invalid";
        }
        const text = await respond(q, chat, code);
        if (text) return { text };
        return code.startsWith("JR") ? "invalid" : "help";
      },
    );
    if (kind) reply(chat, kind);
  }
  return Response.json({ ok: true });
}
