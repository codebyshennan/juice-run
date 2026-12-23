import { directory, remember } from "./directory";
import { webPresence } from "./presence";
import { invite, deliver } from "./attendance";
import { reply } from "./reply";
import { sql, enabled, linkState, pair, reserve, dispatch } from "./bot";
import { NextRequest, NextResponse } from "next/server";
import { randomUUID as uuid, randomBytes, createHash } from "node:crypto";
import {
  check,
  integer,
  price,
  finalize,
  savings,
  usualLines,
  change,
  type Run,
  type Line,
  type Entry,
  type Bank,
  type Contact,
  zaloLink,
  type Item,
  type Shop,
} from "../domain";

function str(s: string, max = 80) {
  check(
    typeof s === "string" && s.trim() && s.length <= max && !/[\r\n]/.test(s),
  );
  return s.trim();
}
function recipient(input: Bank) {
  check(input);
  const bank = str(input.bank, 16).toUpperCase(),
    holder = str(input.holder, 60),
    account = str(input.account, 30);
  check(/^[A-Z0-9]+$/.test(bank) && /^\d{4,30}$/.test(account));
  return { bank, holder, account };
}
// PostgreSQL JSONB can reorder entries between saving and confirming a bill.
function roster(d: Run) {
  return Object.values(d.entries).sort((a, b) => a.ref.localeCompare(b.ref));
}
function identity(secret: string) {
  check(/^[a-f0-9]{64}$/.test(secret));
  return createHash("sha256")
    .update(secret)
    .digest("hex")
    .slice(0, 32)
    .replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
}
export async function POST(req: NextRequest) {
  try {
    check(
      req.headers.get("content-type") === "application/json" &&
        new URL(req.headers.get("origin")!).host === req.headers.get("host"),
    );
    const raw = await req.text();
    check(raw.length <= 40000);
    const b = JSON.parse(raw),
      a = b.action;
    const secret =
      a === "restore"
        ? str(b.secret)
        : req.cookies.get("jr")?.value || randomBytes(32).toString("hex");
    const me = identity(secret);
    let confirmedChat: string | undefined;
    const result = await sql.begin(async (q) => {
      if (a === "restore")
        check((await q`select 1 from jr_users where id=${me}`).length);
      if (a !== "read" || !req.cookies.has("jr"))
        await q`insert into jr_users(id) values(${me}) on conflict do nothing`;
      const pairing = ["pair", "unlink", "confirmBot"].includes(a);
      if (a === "backup") return { secret };
      async function saveContact(input: Contact, remove = false) {
        const [user] =
          await q`select preferences->'contacts' as contacts from jr_users where id=${me} for update`;
        const contacts: Contact[] = user.contacts ?? [];
        const old = contacts.find((c) => c.id === input.id);
        if (remove || input.id) check(old);
        if (
          old &&
          (remove ||
            old.name !== input.name ||
            old.zalo !== zaloLink(input.zalo))
        )
          await q`delete from jr_zalo_links where owner=${me} and target=${old.id}`;
        const rest = contacts.filter((c) => c !== old);
        let id = old?.id;
        if (!remove) {
          const name = str(input.name, 40),
            zalo = zaloLink(input.zalo);
          const existing = rest.find((c) => c.zalo === zalo);
          if (existing) {
            check(!old && existing.name === name);
            return existing.id;
          }
          check(rest.length < 300);
          id = id ?? uuid();
          rest.push({ id, name, zalo });
        }
        await q`update jr_users set preferences=preferences || ${q.json({ contacts: rest })}::jsonb where id=${me}`;
        if (remove)
          await q`update jr_users set preferences=preferences-array(select key from jsonb_object_keys(preferences) as key where key like 'friend:%' and right(key,36)=${input.id}::text) where id=${me}`;
        return id;
      }
      if (b.run) {
        const [r] =
          await q`select * from jr_runs where id=${str(b.run)} ${a === "read" ? q`` : q`for update`}`;
        check(r);
        const d: Run = r.data,
          host = !b.link && r.organizer === me,
          rows = roster(d);
        const [clock] =
          await q`select clock_timestamp() >= ${r.deadline} as expired`;
        if (clock.expired && d.stage === 0) d.stage = 1;
        const linked = b.link ? rows.find((e) => e.link === b.link) : undefined;
        if (b.link) check(linked && d.final && ["read", "payment"].includes(a));
        if (b.assisted !== undefined)
          check(
            host &&
              ["save", "remove"].includes(a) &&
              typeof b.assisted === "string" &&
              /^[a-f0-9-]{36}$/.test(b.assisted),
          );
        const shared = host ? await directory(q, me, r.community, d.shop) : [];
        const sharedMember = (id?: string) => shared.find((c) => c.id === id);
        const person = b.assisted ? "guest:" + b.assisted : me;
        const mine = linked || d.entries[person];
        const usualKey = (id: string) => "friend:" + d.shop.id + ":" + id;
        function friendLines(prefs: Record<string, any>, id: string) {
          const u = prefs[usualKey(id)];
          return u ? usualLines(u.menu, d.shop.menu, u.lines) : [];
        }
        function add(
          run: Run,
          key: string,
          name: string,
          lines: Line[],
          contactId?: string,
          member = false,
          old?: Entry,
        ) {
          const subtotal = price(run.shop.menu, lines, run.shop.revl);
          check(new Set(lines.map((l) => l.index)).size === lines.length);
          if (contactId)
            check(
              !Object.values(run.entries).some(
                (e) => e !== old && e.contactId === contactId,
              ),
            );
          run.entries[key] = {
            name,
            subtotal,
            member: !!run.shop.revl && member,
            ...(contactId ? { contactId } : {}),
            ...(key !== me ? { assisted: key.slice(6) } : {}),
            lines: lines.map(({ index, qty, note, scoops }) => ({
              ...(scoops ? { scoops } : {}),
              index,
              qty,
              note: note.replace(/[\r\n]/g, " ").trim(),
            })),
            link: old?.link || uuid(),
            ref:
              old?.ref || "JR" + randomBytes(7).toString("hex").toUpperCase(),
            version: (old?.version ?? 0) + 1,
          };
        }
        if (a === "repeat") {
          check(host);
          const [current] =
            await q`select data from jr_shops where id=${d.shop.id} and community=${r.community}`;
          check(current);
          const id = str(b.key),
            minutes = integer(d.minutes ?? 20, 1, 1440);
          if (current.data.revl && !current.data.menu[0].price)
            current.data.menu[0].price = d.shop.menu[0].price;
          const [profile] =
            await q`select preferences->>'organizer' as name from jr_users where id=${me}`;
          const fresh = {
            organizerName: profile.name || d.organizerName || "",
            shop: { ...current.data, id: d.shop.id },
            address: d.address,
            bank: d.bank,
            minutes,
            stage: 0,
            entries: {},
          };
          if (b.restoreGroup === true) {
            for (const e of rows) {
              if (!e.assisted && e !== d.entries[me]) continue;
              const lines = usualLines(d.shop.menu, current.data.menu, e.lines);
              check(lines.length);
              add(
                fresh,
                e.assisted ? "guest:" + uuid() : me,
                e.name,
                lines,
                e.contactId,
              );
            }
          }
          await q`insert into jr_runs values(${id},${r.community},${me},now()+${minutes} * interval '1 minute',${q.json(fresh)}) on conflict do nothing`;
          return { run: id };
        }
        async function log(ref: string, prev: string | null, status: string) {
          await q`insert into jr_events(run,actor,ref,previous,status) values(${r.id},${me},${ref},${prev},${status})`;
        }
        if (a === "inviteHere") {
          check(host && b.here === true);
          return {
            invitation: await invite(
              q,
              r.id,
              me,
              d,
              r.deadline,
              b.contact,
              b.checkedIn === true,
            ),
          };
        }
        if (a === "notify") {
          check(host);
          return { job: await reserve(q, me, r.id, d, b.ref, b.attempt) };
        }
        if (pairing) {
          check(
            !host &&
              !b.link &&
              mine &&
              mine.ref === b.target &&
              (!d.final || mine.status === "unpaid"),
          );
          confirmedChat = await pair(q, me, mine.ref, a, b.label);
        } else if (a === "batch") {
          check(
            host &&
              !d.stage &&
              Array.isArray(b.ids) &&
              b.ids.length &&
              rows.length + b.ids.length <= 100,
          );
          const [u] =
            await q`select preferences from jr_users where id=${me} for update`;
          const updates: Record<string, { menu: Item[]; lines: Line[] }> = {};
          for (const id of b.ids) {
            const c: Contact =
              sharedMember(id) ??
              u.preferences.contacts?.find((c: Contact) => c.id === id);
            check(c);
            const key = "guest:" + uuid();
            const lines =
              b.usual === true
                ? (c.usual ?? friendLines(u.preferences, id))
                : b.lines;
            add(d, key, c.name, lines, id, b.member === true);
            if (!c.shared)
              updates[usualKey(id)] = {
                menu: d.shop.menu,
                lines: d.entries[key].lines,
              };
          }
          await q`update jr_users set preferences=preferences || ${q.json(updates)}::jsonb where id=${me}`;
        } else if (a === "save" || a === "remove") {
          check(
            d.stage === 0 &&
              (mine?.version || 0) === b.version &&
              mine?.ref === b.original,
          );
          if (a === "remove") {
            check(mine);
            delete d.entries[person];
          } else {
            const name = str(b.name, 40);
            check(mine || rows.length < 100);
            let contactId;
            if (b.assisted && b.contactId) {
              const [user] =
                await q`select preferences->'contacts' as contacts from jr_users where id=${me}`;
              check(
                sharedMember(b.contactId)?.name === name ||
                  user.contacts?.some(
                    (c: Contact) => c.id === b.contactId && c.name === name,
                  ),
              );
              contactId = b.contactId;
            } else if (b.assisted && b.zalo)
              contactId = await saveContact({ id: "", name, zalo: b.zalo });
            add(d, person, name, b.lines, contactId, b.member === true, mine);
            if (contactId && !sharedMember(contactId))
              await q`update jr_users set preferences=preferences || ${q.json({ [usualKey(contactId)]: { menu: d.shop.menu, lines: d.entries[person].lines } })}::jsonb where id=${me}`;
            if (!b.assisted) {
              const usual = { menu: d.shop.menu, lines: d.entries[me].lines };
              await q`update jr_users set name=${name},preferences=preferences || ${q.json({ [d.shop.id]: usual })}::jsonb where id=${me}`;
            }
          }
        } else if (a === "advance") {
          check(host && d.stage === b.stage && d.stage < 5 && rows.length);
          if (!d.stage && b.review)
            check(
              JSON.stringify(b.review) ===
                JSON.stringify(rows.map((r) => [r.ref, r.version])),
            );
          d.stage++;
        } else if (a === "cancel") {
          check(host && !d.final && d.stage < 5);
          d.stage = 6;
        } else if (a === "finalize") {
          check(
            host &&
              !d.final &&
              d.stage >= 2 &&
              d.stage <= 5 &&
              JSON.stringify(rows.map((x) => x.ref)) === JSON.stringify(b.refs),
          );
          check(b.shopPaid === true);
          d.bank = recipient(b.bank ?? d.bank);
          d.paidAt = new Date().toISOString();
          await q`update jr_users set preferences=preferences || ${q.json({ bank: d.bank })}::jsonb where id=${me}`;
          const discount = d.shop.revl
            ? savings(
                rows,
                b.bill.verified,
                r.deadline.toISOString(),
                b.bill.offer,
              )
            : undefined;
          if (d.shop.revl) check(b.bill.discount === 0);
          Object.assign(d, finalize(rows, b.bill, discount), { bill: b.bill });
          if (d.entries[me]) d.entries[me].status = "payer";
          await remember(
            q,
            r.community,
            d.shop,
            rows.filter((e) => sharedMember(e.contactId)),
          );
          for (const e of rows) await log(e.ref, null, e.status!);
        } else if (a === "payment") {
          const e = rows.find((x) => x.ref === b.ref);
          check(
            d.final &&
              e?.status &&
              (host || e === mine) &&
              (b.to !== "pending" || e === mine),
          );
          if (change(e.status, b.to, host)) {
            check(b.from === e.status);
            await log(e.ref, e.status, b.to);
            e.status = b.to;
          }
        } else check(a === "read");
        const complete = !!(
          d.stage === 5 &&
          d.final &&
          Object.values(d.entries).every((e) =>
            ["paid", "waived", "refunded", "payer"].includes(e.status!),
          )
        );
        Object.assign(d, { complete });
        if (a !== "read")
          await q`update jr_runs set data=${q.json(d)} where id=${r.id}`;
        const list = roster(d);
        const [user] =
          await q`select name,preferences,preferences->'contacts' as contacts,preferences->'bank' as bank,preferences->${d.shop.id}::text as usual from jr_users where id=${me}`;

        const links = enabled && !b.link ? await linkState(q, me) : {};
        const delivery: Record<string, unknown> = {};
        if (enabled && host && d.final) {
          const attempts =
            await q`select distinct on (ref) ref,state,attempt,created<now()-interval '1 hour' as ready from jr_zalo_requests where run=${r.id} order by ref,attempt desc`;
          const self =
            await q`select target from jr_zalo_links l join jr_runs r on r.id=${r.id} and r.data->'entries'->(l.owner::text)->>'ref'=l.target where confirmed`;
          for (const e of list) {
            const connected = e.assisted
              ? sharedMember(e.contactId)?.name === e.name ||
                !!(
                  e.contactId &&
                  links[e.contactId]?.confirmed &&
                  user.contacts?.some(
                    (c: Contact) => c.id === e.contactId && c.name === e.name,
                  )
                )
              : self.some((x) => x.target === e.ref);
            delivery[e.ref] = {
              connected,
              ...attempts.find((x) => x.ref === e.ref),
            };
          }
        }
        return {
          guests:
            host && !d.stage
              ? (
                  await q`select u.preferences->>'checkInName' as name from jr_presence p join jr_users u on p.person=u.id where p.recipient like 'web:%' and p.until_at>now() and p.person<>${me} and exists(select 1 from jr_members where community=${r.community} and person=${me}) order by p.until_at desc limit 100`
                ).map((row) => row.name)
              : [],
          attendance:
            host && enabled && !d.stage
              ? Object.fromEntries(
                  (
                    await q`select contact,state from jr_attendance where run=${r.id}`
                  ).map((x) => [x.contact, x.state]),
                )
              : {},
          bot: enabled && !b.link,
          delivery,
          links:
            mine && !host && !linked ? { [mine.ref]: links[mine.ref] } : {},
          host,
          contacts: host
            ? [
                ...shared.map((c) => ({ ...c, connected: true })),
                ...(user?.contacts ?? []).map((c: Contact) => ({
                  ...c,
                  connected: !!links[c.id]?.confirmed,
                  present: links[c.id]?.present,
                  usual: friendLines(user.preferences, c.id),
                })),
              ]
            : undefined,
          organizerName: d.organizerName,
          shop: d.shop,
          address: d.address,
          deadline: r.deadline,
          stage: d.stage,
          final: d.final,
          total: d.total,
          covered: d.covered,
          bank: host
            ? (d.bank ?? user?.bank)
            : d.final && (linked || d.entries[me])
              ? d.bank
              : undefined,
          paidAt: d.paidAt,
          mine: linked
            ? { ...linked, contactId: undefined, assisted: undefined }
            : d.entries[me],
          count: list.length,
          rows: host ? list : [],
          complete,
          name: user?.name || "",
          usual:
            !mine && !d.stage && user?.usual
              ? usualLines(user.usual.menu, d.shop.menu, user.usual.lines)
              : [],
        };
      }
      if (pairing) {
        const [u] =
          await q`select preferences->'contacts' as contacts from jr_users where id=${me} for update`;
        check(!b.link && u.contacts?.some((c: Contact) => c.id === b.target));
        confirmedChat = await pair(q, me, b.target, a, b.label);
      }
      if (a === "sync" || a === "unsync") {
        check(!b.link && enabled);
        if (a === "sync") {
          await q`select id from jr_users where id=${me} for update`;
          const [current] =
            await q`select 1 from jr_zalo_links where owner=${me} and target='registration' and (confirmed or expires>now())`;
          if (!current) await pair(q, me, "registration", "pair");
        } else await pair(q, me, "registration", "unlink");
      }
      if (a === "contact" || a === "removeContact")
        await saveContact(b.contact, a === "removeContact");
      const [gym] =
        await q`select id,owner=${me} as admin,exists(select 1 from jr_members where community=g.id and person=${me}) as member from jr_groups g where name='REVL Gym'`;
      check(gym);
      const group = gym.id;
      if (b.group === group && !gym.member && a === "read") {
        await q`insert into jr_members values(${me},${group}) on conflict do nothing`;
        gym.member = true;
      }
      if (a === "shop") {
        check(gym.member);
        const s = b.shop;
        check(
          Array.isArray(s.menu) &&
            s.menu.length &&
            s.menu.length <= 60 &&
            (!s.id || gym.admin),
        );
        check(
          typeof s.zalo === "string" &&
            (!s.zalo || /^https:\/\/zalo\.me\/[\w.-]{1,80}$/.test(s.zalo)),
        );
        const revl =
          s.id &&
          (
            await q`select data from jr_shops where community=${group} and id=${s.id}`
          )[0]?.data.revl === true;
        if (revl) check(s.menu.every((i: Item) => i.price === s.menu[0].price));
        const data = q.json({
          revl: !!revl,
          name: str(s.name),
          zalo: s.zalo,
          fee: integer(s.fee),
          menu: s.menu.map((i: Item) => ({
            name: str(i.name),
            price: integer(i.price, 1),
          })),
        });
        if (s.id)
          check(
            (
              await q`update jr_shops set data=data || ${data}::jsonb where community=${group} and id=${s.id}`
            ).count,
          );
        else await q`insert into jr_shops values(${uuid()},${group},${data})`;
      }
      const shops: Shop[] = (
        await q`select * from jr_shops where community=${group} order by data->>'name'`
      ).map((s) => ({ ...s.data, id: s.id }));
      if (a === "start") {
        const shop = shops.find((s) => s.id === b.shop),
          address = str(b.address);
        if (shop?.revl && !shop.menu[0].price)
          shop.menu[0].price = integer(b.regular, 1);
        check(shop);
        const organizerName =
          b.organizer === undefined ? "" : str(b.organizer, 40);
        const minutes = integer(b.minutes, 1, 1440),
          id = str(b.key);
        await q`insert into jr_runs values(${id},${group},${me},now()+${minutes} * interval '1 minute',${q.json({ shop, address, minutes, organizerName, stage: 0, entries: {} })}) on conflict do nothing`;
        await q`update jr_users set preferences=preferences || ${q.json({ shop: shop.id, address, minutes, ...(organizerName ? { organizer: organizerName } : {}) })}::jsonb where id=${me}`;
        return { run: id };
      }
      check(
        pairing ||
          ((enabled || !b.webCode) &&
            !b.link &&
            ["checkIn", "checkOut", "forgetDevice"].includes(a)) ||
          [
            "read",
            "restore",
            "shop",
            "contact",
            "removeContact",
            "sync",
            "unsync",
          ].includes(a),
      );
      const runs =
        await q`select id,deadline,coalesce((data->>'minutes')::int,20) as minutes,coalesce((data->>'complete')::boolean,false) as complete,data->'shop'->>'name' as name,case when deadline<=now() then greatest(1,(data->>'stage')::int) else (data->>'stage')::int end as stage, organizer=${me} as host,(select count(*)::int from jsonb_object_keys(data->'entries')) as count from jr_runs where community=${group} and ((${gym.member}::boolean and (data->>'stage')::int=0 and deadline>now()) or organizer=${me} or (data->'entries') ? ${me}::text) order by deadline desc limit 100`;
      const balances =
        await q`select id,deadline,data->'shop'->>'name' as shop,e->>'name' as name,e->>'contactId' as contact,e->>'link' as link,e->>'status' as status,(e->>'due')::int as due from jr_runs cross join lateral jsonb_each(data->'entries') as entry(k,e) where organizer=${me} and community=${group} and data->>'final'='true' and e->>'status' in ('unpaid','pending') order by deadline`;
      return {
        presence: await webPresence(
          q,
          me,
          a,
          b.webCode,
          a === "checkIn" && b.guestName !== undefined && !b.webCode
            ? str(b.guestName, 40)
            : undefined,
        ),
        name:
          (await q`select name from jr_users where id=${me}`)[0]?.name || "",
        bot: enabled,
        links: await linkState(q, me),
        directory: gym.member ? await directory(q, me, group) : [],
        balances,
        admin: gym.admin,
        group: gym.member ? group : null,
        shops,
        runs,
        prefs:
          (
            await q`select jsonb_object_agg(key,value) as preferences from jr_users cross join lateral jsonb_each(preferences) where id=${me} and key not like 'friend:%'`
          )[0].preferences ?? {},
      };
    });
    if (confirmedChat) reply(confirmedChat, "connected");
    const response = NextResponse.json(
      "invitation" in result && result.invitation
        ? await deliver(result.invitation)
        : "job" in result && result.job
          ? await dispatch(result.job)
          : result,
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
    response.cookies.set("jr", secret, {
      httpOnly: true,
      secure: req.nextUrl.protocol === "https:",
      sameSite: "lax",
      maxAge: 31536000,
      path: "/",
    });
    return response;
  } catch (error) {
    const invalid = error instanceof Error && error.message === "invalid";
    if (!invalid)
      console.error((error as { code?: string }).code || "request failed");
    return NextResponse.json({}, { status: invalid ? 409 : 500 });
  }
}
