"use client";
import { Illustration, Sheet, Tabs } from "./Mobile";
import Welcome, { useInstall } from "./Welcome";
import Scanner from "./Scanner";
import { useState, useEffect, useRef } from "react";
import {
  finalize,
  savings,
  weekday,
  message,
  type Shop,
  type Contact,
  zaloLink,
  type Entry,
  type Bank,
  type Line,
  lineTotal,
  proteinPrice,
  type Payment,
} from "./domain";
type Data = {
  organizerName?: string;
  directory: Contact[];
  presence: { until: string | null; guest: boolean } | null;
  guests: string[];
  attendance: Record<string, string>;
  bot: boolean;
  links: Record<
    string,
    {
      code?: string;
      label?: string;
      present?: boolean;
      confirmed: boolean;
      expires: string;
    }
  >;
  delivery: Record<
    string,
    { connected: boolean; state?: string; attempt?: number; ready?: boolean }
  >;
  balances: {
    id: string;
    name: string;
    shop: string;
    contact?: string;
    due: number;
    deadline: string;
    status: "pending" | "unpaid";
    link: string;
  }[];
  admin: boolean;
  contacts?: (Contact & { connected?: boolean; present?: boolean })[];
  group: string | null;
  shops: Shop[];
  prefs: {
    organizer?: string;
    checkInName?: string;
    contacts?: Contact[];
    bank?: Bank;
    minutes?: number;
    address?: string;
    shop?: string;
  };
  usual: Line[];
  runs: {
    minutes: number;
    complete: boolean;
    id: string;
    stage: number;
    deadline: string;
    name: string;
    host: boolean;
    count: number;
  }[];
  shop: Shop;
  host: boolean;
  stage: number;
  deadline: string;
  rows: Entry[];
  mine?: Entry;
  bank?: Bank;
  final: boolean;
  paidAt?: string;
  complete: boolean;
  address: string;
  name: string;
  total: number;
  count: number;
  covered: number;
};
const money = (v: number) => v.toLocaleString("vi-VN") + " ₫";
const time = (v: string) =>
  new Date(v).toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "numeric",
    month: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  });
type T = (v: string, e: string) => string;
async function api(action: string, body: object = {}) {
  const query = new URLSearchParams(location.search);
  const r = await fetch("/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      link: location.hash.slice(1),
      run: query.get("run"),
      group: query.get("group"),
      action,
      ...body,
    }),
  });
  if (!r.ok) throw Error(String(r.status));
  return r.json();
}
function field(f: FormData, key: string) {
  return String(f.get(key) || "").trim();
}
export default function Page() {
  const install = useInstall();
  const [en, language] = useState(false),
    [d, set] = useState<Data>(),
    [busy, lock] = useState(false),
    [error, warn] = useState(""),
    [secret, reveal] = useState(""),
    [toast, tell] = useState(""),
    [key] = useState(() => crypto.randomUUID());
  const t: T = (v, e) => (en ? e : v);
  const [theme, setTheme] = useState("system");
  const [stale, offline] = useState(false);
  const serial = useRef(0);
  const waitingForBot = Object.values(d?.links ?? {}).some((l) => l?.code);
  useEffect(() => {
    if (!d || busy) return;
    let active = true,
      pending = false;
    const refresh = async () => {
      if (document.hidden || pending || !active) return;
      const version = serial.current;
      pending = true;
      try {
        const next = await api("read");
        if (active && serial.current === version) {
          offline(false);
          set(next);
        }
      } catch {
        if (active) offline(true);
      } finally {
        pending = false;
      }
    };
    const timer = setInterval(
      refresh,
      waitingForBot ? 2200 : d.shop ? 6000 : 15000,
    );
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [busy, d?.group, !!d?.shop, !!d, waitingForBot]);
  async function send(a: string, body: object = {}) {
    if (busy) return false;
    serial.current++;
    lock(true);
    warn("");
    try {
      const data = await api(a, body);
      offline(false);
      if (a === "backup") reveal(data.secret);
      else if (data.run) location.assign("?run=" + data.run);
      else if (a === "restore") location.assign("/");
      else {
        set(data);
        if (
          a === "finalize" &&
          "sendQR" in body &&
          Array.isArray(body.sendQR) &&
          body.sendQR.length
        ) {
          const recipients = data.rows.filter(
            (e: Entry) =>
              e.status === "unpaid" &&
              data.delivery[e.ref]?.connected &&
              (body.sendQR as string[]).includes(e.ref),
          );
          for (const [index, e] of recipients.entries()) {
            tell(
              t("Đang gửi QR ", "Sending QR ") +
                (index + 1) +
                " / " +
                recipients.length,
            );
            try {
              await api("notify", { ref: e.ref, attempt: 1 });
            } catch {
              break;
            }
          }
          tell("");
          set(await api("read"));
        }
        if (a === "advance" || a === "finalize") window.scrollTo(0, 0);
        if (
          !["read", "pair", "confirmBot", "unlink", "sync", "unsync"].includes(
            a,
          )
        ) {
          tell(
            a === "save" && "name" in body
              ? String(body.name) + t(" · Đã lưu", " · Saved")
              : t("Đã lưu", "Saved"),
          );
          setTimeout(() => tell(""), 2200);
        }
      }
      return true;
    } catch (e) {
      warn(String(e).includes("409") ? "conflict" : "network");
      return false;
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    setTheme(document.documentElement.dataset.theme || "system");
    language(localStorage.lang === "en");
    const reloadBill = () => location.reload();
    window.addEventListener("hashchange", reloadBill);
    void send("read");
    return () => window.removeEventListener("hashchange", reloadBill);
  }, []);
  useEffect(() => {
    document.documentElement.lang = en ? "en" : "vi";
    if (d?.shop && d.stage === 0) {
      const timer = setTimeout(
        () => send("read"),
        Math.max(1500, Date.parse(d.deadline) - Date.now() + 500),
      );
      return () => clearTimeout(timer);
    }
  }, [en, d]);
  async function copy(value: string, share = false) {
    if (share && navigator.share)
      try {
        await navigator.share({ text: value });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    try {
      await navigator.clipboard.writeText(value);
      tell(t("Đã sao chép", "Copied"));
      setTimeout(() => tell(""), 2000);
    } catch {
      prompt(t("Sao chép", "Copy"), value);
    }
  }
  const [tab, setTab] = useState(0);
  const tabs = [
    t("Đặt món", "Order"),
    t("Đơn hàng", "Activity"),
    t("Danh bạ", "Contacts"),
    t("Cài đặt", "Settings"),
  ];
  const active = d?.runs?.filter((r) => !r.complete && r.stage !== 6) ?? [];
  function navigate(next: number) {
    setTab(next);
    reveal("");
    window.scrollTo(0, 0);
  }
  const [repeatRun, repeat] = useState("");
  const [target, pick] = useState("new");
  const [setting, openSetting] = useState("");
  const closeSetting = () => {
    openSetting("");
    reveal("");
  };
  function setLanguage(english: boolean) {
    localStorage.lang = english ? "en" : "vi";
    language(english);
  }
  function appearance(mode: string) {
    setTheme(mode);
    document.documentElement.dataset.theme = mode;
    try {
      localStorage.setItem("jr-theme", mode);
    } catch {}
  }
  const [selection, choose] = useState("");
  const selected =
    d?.shops?.find((s) => s.id === (selection || d.prefs.shop)) ||
    d?.shops?.[0];

  const stages = en
    ? [
        "Open",
        "Closed",
        "Sent to shop",
        "Confirmed",
        "On the way",
        "Delivered",
        "Cancelled",
      ]
    : [
        "Đang mở",
        "Đã chốt",
        "Đã gửi quán",
        "Quán xác nhận",
        "Đang giao",
        "Đã nhận",
        "Đã hủy",
      ];
  return (
    <main className={d && !d.shop ? "home" : ""}>
      <header>
        <a href="/" className="logo">
          {d?.shop && <b aria-hidden="true">‹</b>}
          <i />
          Juice Run
        </a>
        {tab !== 3 && (
          <>
            {" "}
            <button
              onClick={() => {
                setLanguage(!en);
              }}
            >
              {en ? "Tiếng Việt" : "English"}
            </button>
            <label className="theme">
              <span aria-hidden="true">
                {theme === "dark" ? "☾" : theme === "light" ? "☀" : "◐"}
              </span>
              <select
                aria-label={t("Giao diện", "Appearance")}
                value={theme}
                onChange={(e) => {
                  appearance(e.target.value);
                }}
              >
                <option value="system">{t("Theo thiết bị", "System")}</option>
                <option value="dark">{t("Tối", "Dark")}</option>
                <option value="light">{t("Sáng", "Light")}</option>
              </select>
            </label>
          </>
        )}{" "}
        <button
          className="refresh"
          aria-label={t("Tải lại", "Refresh")}
          onClick={() => send("read")}
        >
          ↻
        </button>
      </header>
      {stale && (
        <aside>
          {t("Mất kết nối · Đang thử lại", "Updates paused · Reconnecting")}
        </aside>
      )}
      {error && (
        <aside role="alert">
          {error === "conflict"
            ? t(
                "Kiểm tra dữ liệu hoặc tải lại đơn trước khi thử lại.",
                "Check your inputs or refresh the order before retrying.",
              )
            : t(
                "Không thể kết nối. Kiểm tra lại trước khi gửi.",
                "Connection failed. Refresh before retrying.",
              )}
        </aside>
      )}
      {toast && <aside role="status">{toast}</aside>}
      <fieldset disabled={busy}>
        {!d ? (
          <p>{busy ? "…" : ""}</p>
        ) : d.shop ? (
          <Order key={target} {...{ d, t, send, copy, stages, target, pick }} />
        ) : (
          <>
            <div className="row homeTitle">
              <h1>{tab === 0 ? "REVL Gym" : tabs[tab]}</h1>
              {tab === 0 && d.group && (
                <button
                  onClick={() =>
                    copy(location.origin + "/?group=" + d.group, true)
                  }
                >
                  {t("Mời thành viên", "Invite members")}
                </button>
              )}
            </div>
            <div hidden={tab !== 0}>
              <div className="organizerIntro">
                <strong>
                  {d.prefs.organizer
                    ? t("Người đặt · ", "Organizing as ") + d.prefs.organizer
                    : t(
                        "Ai cũng có thể đặt cho nhóm",
                        "Anyone can organize a run",
                      )}
                </strong>
                <small>
                  {t(
                    "Chọn quán rồi ghi món cho từng người.",
                    "Choose a shop, then add each person’s drinks.",
                  )}
                </small>
              </div>
              <Welcome
                t={t}
                enabled={d.bot}
                registration={d.links.registration}
                send={send}
                install={install}
                member={!!d.group}
              />
              {active.length > 0 && (
                <button className="activeRun" onClick={() => navigate(1)}>
                  <b>{active.length}</b>
                  {t("Đơn đang diễn ra", "Active orders")}
                  <strong>→</strong>
                </button>
              )}
              {d.shops.length > 0 && (
                <section className="chooseShop">
                  <h2>{t("Chọn quán", "Choose a shop")}</h2>
                  {d.shops.map((s) => (
                    <button
                      className={"store " + (s.revl ? "berry" : "coconut")}
                      key={s.id}
                      aria-haspopup="dialog"
                      onClick={() => choose(s.id)}
                    >
                      <div className="storeText">
                        <strong>{s.name}</strong>
                        <span>
                          {s.revl
                            ? t(
                                "Sinh tố protein · 21g",
                                "Protein smoothies · 21g",
                              )
                            : s.menu
                                .slice(0, 2)
                                .map((item) => item.name)
                                .join(" · ")}
                        </span>
                        <b>
                          {new Set(s.menu.map((item) => item.price)).size > 1
                            ? t("Từ ", "From ")
                            : ""}
                          {money(Math.min(...s.menu.map((item) => item.price)))}{" "}
                          <em>→</em>
                        </b>
                      </div>
                      <Illustration smoothie={!!s.revl} />
                    </button>
                  ))}
                  {selection && selected && (
                    <Sheet
                      title={selected.name}
                      label={t("Đóng", "Close")}
                      close={() => choose("")}
                    >
                      <div className="menuPreview">
                        {selected.menu.map((item) => (
                          <div key={item.name}>
                            <Drink name={item.name} />
                            <strong>{item.name}</strong>
                            <span>{money(item.price)}</span>
                          </div>
                        ))}
                      </div>
                      {selected.revl && (
                        <details>
                          <summary>
                            {t("Ưu đãi REVL", "REVL member offers")}
                          </summary>
                          <Offers t={t} />
                        </details>
                      )}
                      <form
                        className="startRun"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const f = new FormData(e.currentTarget);
                          send("start", {
                            key,
                            organizer: f.get("organizer"),
                            shop: f.get("shop"),
                            regular: Number(f.get("regular")),
                            address: f.get("address"),
                            minutes: Number(f.get("minutes")),
                          });
                        }}
                      >
                        <input type="hidden" name="shop" value={selected.id} />
                        <label>
                          {t("Tên người đặt", "Organizer name")}
                          <input
                            name="organizer"
                            autoComplete="given-name"
                            required
                            maxLength={40}
                            defaultValue={
                              d.prefs.organizer ||
                              d.links.registration?.label?.split(" · ")[0] ||
                              d.name ||
                              d.prefs.checkInName ||
                              ""
                            }
                          />
                        </label>
                        <small>
                          {d.group
                            ? t(
                                "Danh bạ REVL và liên hệ riêng có sẵn trong đơn.",
                                "Use the REVL directory or your private contacts.",
                              )
                            : t(
                                "Bạn có thể nhập tên từng người trực tiếp.",
                                "You can enter everyone’s names directly.",
                              )}
                        </small>
                        {selected?.revl && !selected.menu[0].price && (
                          <label>
                            {t(
                              "Giá gốc mỗi ly trước ưu đãi",
                              "Regular price per cup before discounts",
                            )}{" "}
                            ₫
                            <input
                              required
                              type="number"
                              min="1"
                              name="regular"
                              inputMode="numeric"
                            />
                          </label>
                        )}
                        <details className="timing">
                          <summary>
                            {d.prefs.address || "REVL"} ·{" "}
                            {d.prefs.minutes || 20} {t("phút", "min")} ·{" "}
                            {t("Sửa", "Edit")}
                          </summary>{" "}
                          <label>
                            {t("Chốt sau (phút)", "Close in minutes")}
                            <input
                              type="number"
                              name="minutes"
                              min="1"
                              max="1440"
                              required
                              defaultValue={d.prefs.minutes || 20}
                            />
                          </label>
                          <label>
                            {t("Giao đến", "Deliver to")}
                            <input
                              name="address"
                              required
                              defaultValue={
                                d.prefs.address ||
                                (d.shops.some((s) => s.revl) ? "REVL" : "")
                              }
                            />
                          </label>
                        </details>{" "}
                        {error && (
                          <p role="alert">
                            {t(
                              "Kiểm tra thông tin và thử lại.",
                              "Check the details and try again.",
                            )}
                          </p>
                        )}
                        <button className="cta" disabled={busy}>
                          {t("Thêm món cho nhóm", "Add everyone’s orders")}
                        </button>
                      </form>
                    </Sheet>
                  )}
                </section>
              )}
            </div>
            <div hidden={tab !== 1}>
              {repeatRun && (
                <Sheet
                  title={t("Đặt lại", "Repeat order")}
                  label={t("Đóng", "Close")}
                  close={() => repeat("")}
                >
                  <p>
                    {t(
                      "Dùng giá hiện tại cho phần của bạn và các phần bạn đặt hộ. Người tự đặt cần tham gia lại. Kiểm tra lại thẻ REVL.",
                      "Use current prices for your own drinks and those you entered for friends. Self-ordering guests join again. Recheck REVL eligibility.",
                    )}
                  </p>
                  <button
                    className="cta"
                    onClick={() => {
                      repeat("");
                      void send("repeat", {
                        run: repeatRun,
                        key,
                        restoreGroup: true,
                      });
                    }}
                  >
                    {t("Giữ món đã đặt", "Reuse drinks")}
                  </button>
                  <button
                    onClick={() => {
                      repeat("");
                      void send("repeat", { run: repeatRun, key });
                    }}
                  >
                    {t("Tạo đơn trống", "Start empty")}
                  </button>
                </Sheet>
              )}
              {!!d.balances.length && (
                <details className="panel debts">
                  <summary>
                    {t("Cần thu", "To collect")} ·{" "}
                    {money(
                      d.balances
                        .filter((b) => b.status === "unpaid")
                        .reduce((n, b) => n + b.due, 0),
                    )}{" "}
                    · {d.balances.filter((b) => b.status === "pending").length}{" "}
                    {t("chờ xác nhận", "to verify")}
                  </summary>
                  {d.balances.map((b) => {
                    const c = d.prefs.contacts?.find(
                      (c) => c.id === b.contact && c.name === b.name,
                    );
                    const href = "/?run=" + b.id;
                    const reminder =
                      b.name +
                      " ơi, bạn chuyển giúp mình " +
                      money(b.due) +
                      " cho đơn " +
                      b.shop +
                      " nhé. Mã QR của bạn " +
                      location.origin +
                      href +
                      "#" +
                      b.link;
                    return (
                      <article key={b.link}>
                        <div>
                          <strong>
                            {b.name} · {money(b.due)}
                          </strong>
                          <br />
                          <a href={href}>
                            {b.shop} · {time(b.deadline)}
                          </a>
                        </div>
                        {b.status === "pending" ? (
                          <a href={href}>{t("Xác nhận", "Verify")}</a>
                        ) : c ? (
                          <a
                            href={c.zalo}
                            target="_blank"
                            rel="noreferrer"
                            onClick={() => void copy(reminder)}
                          >
                            {t("Sao chép + mở Zalo", "Copy + open Zalo")}
                          </a>
                        ) : (
                          <button onClick={() => copy(reminder, true)}>
                            {t("Nhắc trả", "Remind")}
                          </button>
                        )}
                      </article>
                    );
                  })}
                </details>
              )}
              {!d.runs.length && (
                <section className="empty">
                  <h2>{t("Chưa có đơn nào", "No orders yet")}</h2>
                  <button className="cta" onClick={() => navigate(0)}>
                    {t("Chọn quán", "Choose a shop")}
                  </button>
                </section>
              )}
              {[false, true].map((history) => (
                <div key={String(history)}>
                  {history &&
                    d.runs.some((r) => r.complete || r.stage === 6) && (
                      <h3>{t("Lịch sử", "History")}</h3>
                    )}
                  {d.runs
                    .filter(
                      (r) => Boolean(r.complete || r.stage === 6) === history,
                    )
                    .map((r) => (
                      <div className="activityRow" key={r.id}>
                        <a className="runInfo" href={"?run=" + r.id}>
                          <strong>
                            {r.name}
                            {r.host && (
                              <span
                                aria-label={t("Người tạo", "Organizer")}
                                className="ownerStar"
                              >
                                ★
                              </span>
                            )}
                          </strong>
                          <span className="runState">
                            <b className={r.stage === 0 ? "liveDot" : ""} />
                            {r.complete
                              ? t("Hoàn tất", "Complete")
                              : stages[r.stage]}{" "}
                            · {r.count}{" "}
                            {t("người", r.count === 1 ? "person" : "people")}
                          </span>
                          <span>{time(r.deadline)} VN</span>
                        </a>
                        {r.host ? (
                          <button
                            className="repeat"
                            aria-label={
                              t("Đặt lại", "Repeat order") +
                              " · " +
                              r.name +
                              " · " +
                              r.minutes +
                              t(" phút", " min")
                            }
                            onClick={() =>
                              r.count
                                ? repeat(r.id)
                                : send("repeat", { run: r.id, key })
                            }
                          >
                            <strong>
                              <Glyph icon="repeat" />
                              {t("Đặt lại", "Repeat")}
                            </strong>
                            <span>
                              {r.minutes} {t("phút", "min")}
                            </span>
                          </button>
                        ) : (
                          <span className="chevron" aria-hidden="true">
                            ›
                          </span>
                        )}
                      </div>
                    ))}
                </div>
              ))}
            </div>
            <div hidden={tab !== 2}>
              <details
                className="panel memberList"
                open={!!d.group && !!d.directory.length}
              >
                <summary>
                  {t("Thành viên REVL", "REVL members")} · {d.directory.length}
                </summary>
                <p>
                  {d.group
                    ? t(
                        "Nhắn JOIN cho Bot Juice Run để chia sẻ tên, món quen và nhận QR riêng. Nhắn LEAVE để rời danh bạ.",
                        "Message JOIN to Bot Juice Run to share your name and usual drinks and receive private QRs. Send LEAVE to leave the directory.",
                      )
                    : t(
                        "Mở liên kết mời REVL để xem danh bạ chung. Bạn vẫn có thể đặt cho mọi người.",
                        "Open a REVL member invite to access the shared directory. You can already organize with private contacts or names.",
                      )}
                </p>
                {d.directory.map((c) => (
                  <p key={c.id}>{c.name}</p>
                ))}
              </details>
              <Contacts
                d={d}
                copy={copy}
                contacts={d.prefs.contacts ?? []}
                t={t}
                send={send}
              />
            </div>
            <div hidden={tab !== 3} className="settings">
              <h2>{t("Tùy chọn", "Preferences")}</h2>
              <div className="directory">
                <label className="settingRow">
                  <Glyph icon="globe" />
                  <strong>{t("Ngôn ngữ", "Language")}</strong>
                  <select
                    value={en ? "en" : "vi"}
                    onChange={(e) => setLanguage(e.target.value === "en")}
                  >
                    <option value="vi">Tiếng Việt</option>
                    <option value="en">English</option>
                  </select>
                </label>
                <label className="settingRow">
                  <Glyph icon="moon" />
                  <strong>{t("Giao diện", "Appearance")}</strong>
                  <select
                    value={theme}
                    onChange={(e) => appearance(e.target.value)}
                  >
                    <option value="system">
                      {t("Theo thiết bị", "System")}
                    </option>
                    <option value="dark">{t("Tối", "Dark")}</option>
                    <option value="light">{t("Sáng", "Light")}</option>
                  </select>
                </label>
              </div>
              <h2>{t("Quán đã lưu", "Saved shops")}</h2>
              <div className="directory">
                {(d.group ? [...d.shops, undefined] : d.shops).map((s) => (
                  <div key={s?.id || "new"}>
                    <button
                      className="settingRow"
                      onClick={() => openSetting(s?.id || "new")}
                    >
                      {s ? (
                        <span
                          className={"shopAvatar " + (s.revl ? "pink" : "")}
                          aria-hidden="true"
                        >
                          {s.revl ? "🥤" : s.cane ? "🥥" : "🛍️"}
                        </span>
                      ) : (
                        <Glyph icon="plus" />
                      )}
                      <div>
                        <strong>{s?.name || t("Thêm quán", "Add shop")}</strong>
                        {s && (
                          <span>
                            {s.menu.length}{" "}
                            {t("món", s.menu.length === 1 ? "item" : "items")} ·{" "}
                            {d.admin
                              ? t("Chỉnh sửa", "Edit menu")
                              : t("Xem thực đơn", "View menu")}
                          </span>
                        )}
                      </div>
                      <span className="chevron" aria-hidden="true">
                        ›
                      </span>
                    </button>
                    {setting === (s?.id || "new") && (
                      <Sheet
                        title={s?.name || t("Thêm quán", "Add shop")}
                        close={closeSetting}
                        label={t("Đóng", "Close")}
                      >
                        {s && !d.admin ? (
                          <>
                            <div className="menuPreview">
                              {s.menu.map((item, i) => (
                                <div key={i}>
                                  <Drink name={item.name} />
                                  <strong>{item.name}</strong>
                                  <span>{money(item.price)}</span>
                                </div>
                              ))}
                            </div>
                            {s.revl && <Offers t={t} />}
                            {s.zalo && (
                              <a href={s.zalo} target="_blank" rel="noreferrer">
                                Zalo ↗
                              </a>
                            )}
                          </>
                        ) : (
                          <>
                            {error && (
                              <p role="alert">
                                {t(
                                  "Kiểm tra lại thông tin quán.",
                                  "Check the shop details and retry.",
                                )}
                              </p>
                            )}
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                const f = new FormData(e.currentTarget);
                                send("shop", {
                                  shop: {
                                    id: s?.id,
                                    name: f.get("name"),
                                    zalo: f.get("zalo"),
                                    fee: Number(f.get("fee")),
                                    menu: field(f, "menu")
                                      .split("\n")
                                      .map((row) => {
                                        const parts = row.trim().split(/\s+/);
                                        const price = Number(parts.pop());
                                        return { name: parts.join(" "), price };
                                      }),
                                  },
                                }).then((ok) => {
                                  if (ok) closeSetting();
                                });
                              }}
                            >
                              <fieldset>
                                <label>
                                  {t("Tên quán", "Shop name")}
                                  <input
                                    required
                                    name="name"
                                    defaultValue={s?.name}
                                  />
                                </label>
                                <label>
                                  Zalo
                                  <input
                                    type="url"
                                    name="zalo"
                                    placeholder="https://zalo.me/..."
                                    defaultValue={s?.zalo}
                                  />
                                </label>
                                <label>
                                  {t("Phí giao dự kiến", "Estimated delivery")}{" "}
                                  ₫
                                  <input
                                    required
                                    type="number"
                                    min="0"
                                    name="fee"
                                    defaultValue={s?.fee ?? 0}
                                  />
                                </label>
                                {s?.revl ? (
                                  <p>
                                    {t(
                                      "Nhập cùng giá gốc cho các loại sinh tố",
                                      "Use the same regular price for each smoothie",
                                    )}
                                  </p>
                                ) : (
                                  <Scanner t={t} />
                                )}
                                <label>
                                  {t(
                                    "Mỗi dòng một món và giá ₫",
                                    "One item and VND price per line",
                                  )}
                                  <textarea
                                    required
                                    rows={5}
                                    name="menu"
                                    placeholder="Cam ép M 45000"
                                    defaultValue={s?.menu
                                      .map(
                                        (i) => i.name + " " + (i.price || ""),
                                      )
                                      .join("\n")}
                                  />
                                </label>
                                <button>{t("Lưu", "Save")}</button>
                              </fieldset>
                            </form>
                          </>
                        )}
                      </Sheet>
                    )}
                  </div>
                ))}
              </div>
              <h2>{t("Tài khoản", "Account")}</h2>
              <details className="panel">
                <summary>
                  {t("Điểm danh tùy chọn", "Optional check-in")}
                </summary>
                <CheckIn {...{ d, t, send }} />
              </details>
              {d.bot && (!d.presence || d.presence.guest) && (
                <details className="panel">
                  <summary>
                    {t("Đồng bộ điểm danh với Zalo", "Sync check-in with Zalo")}
                  </summary>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void send("checkIn", {
                        webCode: new FormData(e.currentTarget).get("webCode"),
                      });
                    }}
                  >
                    <label>
                      {t(
                        "Nhắn WEB cho Bot Juice Run rồi nhập mã riêng trong 10 phút.",
                        "Message WEB to Bot Juice Run and enter your private code within 10 minutes.",
                      )}
                      <input
                        name="webCode"
                        required
                        autoComplete="one-time-code"
                        maxLength={20}
                      />
                    </label>
                    <button className="cta">
                      {t("Liên kết và điểm danh", "Link and check in")}
                    </button>
                  </form>
                </details>
              )}
              {d.presence && !d.presence.guest && (
                <button onClick={() => send("forgetDevice")}>
                  {t(
                    "Rời phòng và hủy liên kết điểm danh",
                    "Check out and unlink check-in",
                  )}
                </button>
              )}
              <details className="panel">
                <summary>
                  Bot Juice Run ·{" "}
                  {d.bot
                    ? t("Đã cấu hình", "Configured")
                    : t("Chưa kết nối", "Not connected")}
                </summary>
                <p>
                  {d.bot
                    ? t(
                        "Mở một liên hệ để kết nối. Gửi STOP cho bot để ngừng nhận tin.",
                        "Open a contact to pair. Message STOP to the bot to opt out.",
                      )
                    : t(
                        "Quản trị viên cần thiết lập bot trên máy chủ. Bạn vẫn có thể chia sẻ thủ công.",
                        "The project owner needs to configure the bot on the server. Manual sharing is available.",
                      )}
                </p>
              </details>
              <div className="directory">
                <button
                  className="settingRow"
                  onClick={() => openSetting("recovery")}
                >
                  <Glyph icon="key" />
                  <strong>
                    {t("Khôi phục & đổi thiết bị", "Recovery & device access")}
                  </strong>
                  <span className="chevron" aria-hidden="true">
                    ›
                  </span>
                </button>
              </div>
              {setting === "recovery" && (
                <Sheet
                  title={t(
                    "Khôi phục & đổi thiết bị",
                    "Recovery & device access",
                  )}
                  close={closeSetting}
                  label={t("Đóng", "Close")}
                >
                  {error && (
                    <p role="alert">
                      {t(
                        "Kiểm tra mã và thử lại.",
                        "Check your recovery code and retry.",
                      )}
                    </p>
                  )}
                  <p>
                    {t(
                      "Giữ kín mã này. Ai có mã sẽ có toàn quyền.",
                      "Keep this code private. It grants full account access.",
                    )}
                  </p>
                  <button
                    onClick={() => (secret ? reveal("") : send("backup"))}
                  >
                    {secret
                      ? t("Ẩn mã", "Hide code")
                      : t("Hiện mã", "Show code")}
                  </button>
                  {secret && <p>{secret}</p>}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      send("restore", {
                        secret: new FormData(e.currentTarget).get("secret"),
                      });
                    }}
                  >
                    <label>
                      {t("Mã khôi phục", "Recovery code")}
                      <input name="secret" type="password" required />
                    </label>
                    <button>{t("Đổi tài khoản", "Switch account")}</button>
                  </form>
                </Sheet>
              )}
            </div>
            <Tabs labels={tabs} tab={tab} setTab={navigate} />
          </>
        )}
      </fieldset>
    </main>
  );
}
function Order({
  target,
  pick,
  d,
  t,
  send,
  copy,
  stages,
}: {
  target: string;
  pick: (key: string) => void;
  d: Data;
  t: T;
  send: (a: string, b?: object) => Promise<boolean>;
  copy: (s: string, share?: boolean) => Promise<void>;
  stages: string[];
}) {
  const { shop, stage, rows, bank } = d;
  const [id] = useState(() => crypto.randomUUID());
  const reviewing = d.host && !stage && target === "review";
  const assisting = d.host && !stage && !reviewing && target !== "self";
  const assisted = assisting ? (target === "new" ? id : target) : undefined;
  const mine = assisting ? rows.find((r) => r.assisted === assisted) : d.mine;
  function selectPerson(value: string) {
    pick(value);
    window.scrollTo({ top: 0 });
  }
  function saved(review = false) {
    sessionStorage.removeItem(draftKey);
    if (d.host) selectPerson(review ? "review" : crypto.randomUUID());
    else editing(false);
  }

  const draftKey =
    "jr:" +
    location.search +
    ":" +
    (mine?.ref || (assisting ? "assisted" : "new")) +
    ":" +
    (mine?.version || 0);
  const [draft] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(draftKey) || "null");
    } catch {
      return null;
    }
  });
  const [queue, startQueue] = useState(false),
    [skipped, skip] = useState<string[]>([]);
  const [member, claim] = useState<boolean>(draft?.member ?? !!mine?.member);
  const day = weekday(d.deadline);
  const [name, rename] = useState<string>(
    draft?.name ??
      mine?.name ??
      (assisting ? "" : (d.host && d.organizerName) || d.name),
  );
  const [contactId, selectContact] = useState<string>(
    draft?.contactId ?? mine?.contactId ?? "",
  );
  const contacts = d.contacts ?? [];
  const payees = rows.filter(
    (r) =>
      r.ref !== d.mine?.ref &&
      contacts.some(
        (c) => c.connected && c.id === r.contactId && c.name === r.name,
      ),
  );
  const [ids, choose] = useState<string[]>([]);
  const friends = contacts.filter((c) => ids.includes(c.id));
  const available = contacts.filter(
    (c) => !rows.some((r) => r.contactId === c.id),
  );
  const hasUsual =
    friends.length === ids.length && friends.every((c) => c.usual?.length);
  const swipe = useRef([0, 0]);
  const contact = contacts.find((c) => c.id === contactId && c.name === name);
  const [edit, editing] = useState(assisting || !mine || !!draft),
    [lines, set] = useState<Line[]>(draft?.lines ?? mine?.lines ?? []),
    [mode, split] = useState("equal");
  const base = useRef(mine);
  function calculate(form: HTMLFormElement) {
    const f = new FormData(form),
      num = (k: string) => Number(f.get(k));
    const bill = {
      mode: String(f.get("split")),
      verified: f.getAll("verified").map(String),
      offer: String(f.get("offer")),
      fee: num("fee"),
      service: num("service"),
      tip: num("tip"),
      other: num("other"),
      discount: num("discount"),
      manual: rows.map((r) => num(r.ref)),
      adjust: rows.map((r) => num("a" + r.ref)),
    };
    const preview = rows.map((r) => ({ ...r }));

    const { total, covered } = finalize(
      preview,
      bill,
      shop.revl
        ? savings(preview, bill.verified, d.deadline, bill.offer)
        : undefined,
    );
    return { preview, total, covered, bill, f };
  }
  const [estimate, showEstimate] = useState<
    ReturnType<typeof calculate>["preview"] | null
  >();
  const [estimateTotal, showTotal] = useState<number>();
  function updatePreview(form: HTMLFormElement) {
    try {
      const result = calculate(form);
      showEstimate(result.preview);
      showTotal(result.total);
    } catch {
      showEstimate(null);
      showTotal(undefined);
    }
  }
  const reviewButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (edit && !stage && !reviewing)
      try {
        sessionStorage.setItem(
          draftKey,
          JSON.stringify({ lines, name, member, contactId }),
        );
      } catch {}
  }, [lines, name, member, contactId, edit, stage, draftKey]);

  const url = location.origin + location.pathname + location.search,
    summary = message(shop, rows, d.address);
  const names = {
    payer: t("Phần của người trả", "Payer’s share"),
    unpaid: t("Chưa trả", "Unpaid"),
    pending: t("Chờ xác nhận", "Pending verification"),
    paid: t("Đã nhận tiền", "Paid"),
    waived: t("Miễn trả", "Waived"),
    refunded: t("Đã hoàn", "Refunded"),
  };
  const total = lines.reduce((a, l) => a + lineTotal(shop.menu, l), 0);
  function scoopLabel(l: Line) {
    return l.scoops
      ? " + " +
          l.scoops +
          t(" muỗng protein", " × extra protein") +
          " (" +
          money(l.scoops * proteinPrice) +
          ")"
      : "";
  }
  function update(
    index: number,
    qty: number,
    note: string,
    scoops = Math.min(qty, lines.find((l) => l.index === index)?.scoops ?? 0),
  ) {
    set([
      ...lines.filter((l) => l.index !== index),
      ...(qty ? [{ index, qty, note, ...(scoops ? { scoops } : {}) }] : []),
    ]);
  }
  function addFriends(usual: boolean) {
    void send("batch", { ids, member, usual, lines }).then((ok) => {
      if (ok) saved(true);
    });
  }
  function previewSavings() {
    if (!shop.revl || stage || !d.host) return null;
    const eligible = rows.filter(
      (r) => r.member && (reviewing || r.ref !== mine?.ref),
    );
    if (!reviewing && member && total)
      eligible.push({
        ref: "preview",
        member: true,
        lines: lines.map((l) => ({
          ...l,
          scoops: (l.scoops ?? 0) * (ids.length || 1),
          qty: l.qty * (ids.length || 1),
        })),
        subtotal: total * (ids.length || 1),
        name,
        version: 0,
      });
    const offers = [
      "daily",
      ...(day === 1 ? ["monday"] : day === 0 || day === 6 ? ["weekend"] : []),
    ];
    const best = Math.max(
      ...offers.map((o) =>
        savings(
          eligible,
          eligible.map((r) => r.ref),
          d.deadline,
          o,
        ).reduce((a, b) => a + b, 0),
      ),
    );
    return best ? (
      <small>
        {t("Cả nhóm có thể giảm", "Potential group savings")} · {money(best)} ·{" "}
        {t("Cần xác minh thẻ", "Subject to member verification")}
      </small>
    ) : null;
  }
  const groupTotal = rows.reduce((sum, r) => sum + r.subtotal, 0);
  const cups = rows.reduce(
    (n, r) => n + r.lines.reduce((v, l) => v + l.qty, 0),
    0,
  );
  const steps = [
    t("Thêm món", "Drinks"),
    t("Kiểm tra", "Review"),
    t("Gửi quán", "Shop"),
    t("Chia tiền", "Split"),
  ];
  const step = d.final ? 3 : stage ? 2 : reviewing ? 1 : 0;
  const unpaid = rows.filter((r) => r.status === "unpaid"),
    next = unpaid.find((r) => !skipped.includes(r.ref));
  const outstanding = rows.filter((r) =>
    ["pending", "unpaid"].includes(r.status!),
  );
  const sum = (list: Entry[]) => money(list.reduce((a, r) => a + r.due!, 0));
  return (
    <>
      {d.host && stage !== 6 && (
        <ol className="steps">
          {steps.map((text, i) => (
            <li
              key={i}
              aria-current={i === step ? "step" : undefined}
              className={i < step ? "done" : ""}
            >
              {text}
            </li>
          ))}
        </ol>
      )}
      <div className="orderHero">
        <div>
          <h1>{shop.name}</h1>
          {!!d.organizerName && (
            <div>
              {t("Người đặt · ", "Organized by ")}
              {d.organizerName}
            </div>
          )}
          <span>
            {stage
              ? d.complete
                ? t("Hoàn tất", "Complete")
                : stages[stage]
              : t("Chốt ", "Closes ") + time(d.deadline) + " VN"}{" "}
            · {d.address}
          </span>
        </div>
        {!stage && (
          <button
            onClick={() =>
              copy("Đặt món cùng nhóm tại " + shop.name + " · " + url, true)
            }
          >
            {t("Chia sẻ", "Share link")} ↗
          </button>
        )}
      </div>
      {d.host &&
        !stage &&
        (d.guests.length > 0 || (d.bot && contacts.some((c) => !c.shared))) && (
          <Attendance {...{ d, t, send }} />
        )}
      {d.host && !stage && !reviewing && (
        <>
          {rows.length > 0 && (
            <button
              className="reviewBar"
              onClick={() => {
                if (edit && total > 0) {
                  reviewButton.current?.click();
                } else selectPerson("review");
              }}
            >
              <strong>
                {edit && total
                  ? t("Lưu & xem", "Save & review")
                  : t("Kiểm tra đơn", "Review shop order")}{" "}
                · {rows.length + (edit && total && !mine ? 1 : 0)}
              </strong>
              <b>
                {money(
                  groupTotal +
                    (edit && total ? total - (mine?.subtotal ?? 0) : 0),
                )}{" "}
                →
              </b>
            </button>
          )}
          <div className="who">
            <button
              aria-pressed={assisting}
              onClick={() => selectPerson("new")}
            >
              {t("＋ Thêm người", "＋ Add person")}
            </button>
            <button
              aria-pressed={!assisting}
              onClick={() => selectPerson("self")}
            >
              {t("Phần của tôi", "My share")}
            </button>
          </div>
        </>
      )}
      {reviewing && (
        <section className="reviewList">
          {previewSavings()}
          <h2>{t("Kiểm tra đơn", "Review shop order")}</h2>
          <p>
            {rows.length} {t("người", "people")} · {cups} {t("ly", "cups")} ·{" "}
            {t("Chưa gồm phí và ưu đãi", "Before fees and discounts")}
          </p>
          {rows.map((r) => (
            <article
              key={r.ref}
              onTouchStart={(e) => {
                swipe.current = [e.touches[0].clientX, e.touches[0].clientY];
              }}
              onTouchEnd={(e) => {
                const dx = e.changedTouches[0].clientX - swipe.current[0],
                  dy = e.changedTouches[0].clientY - swipe.current[1];
                if (r.assisted && Math.abs(dx) > 85 && Math.abs(dy) < 32)
                  e.currentTarget
                    .querySelector<HTMLButtonElement>(
                      dx > 0 ? "button:first-of-type" : "button:last-of-type",
                    )
                    ?.click();
              }}
            >
              <strong>
                {r.name} · {money(r.subtotal)}
              </strong>
              <span>
                {r.lines
                  .map(
                    (l) =>
                      l.qty +
                      " × " +
                      shop.menu[l.index].name +
                      " " +
                      l.note +
                      scoopLabel(l),
                  )
                  .join(" · ")}
              </span>
              {r.ref === d.mine?.ref && (
                <button onClick={() => selectPerson("self")}>
                  {t("Phần của tôi", "My share")}
                </button>
              )}
              {r.assisted && (
                <>
                  <button onClick={() => selectPerson(r.assisted!)}>
                    {t("Sửa", "Edit")}
                  </button>
                  <button
                    onClick={() => {
                      if (
                        confirm(
                          t("Xóa phần của ", "Remove order for ") +
                            r.name +
                            "?",
                        )
                      )
                        send("remove", {
                          assisted: r.assisted,
                          version: r.version,
                          original: r.ref,
                        }).then((ok) => {
                          if (ok && target === r.assisted) selectPerson("new");
                        });
                    }}
                  >
                    {t("Xóa", "Remove")}
                  </button>
                </>
              )}
            </article>
          ))}
          <button onClick={() => selectPerson("new")}>
            ＋ {t("Thêm người", "Add another person")}
          </button>
          <footer>
            <button
              className="cta"
              disabled={!rows.length}
              onClick={() => {
                if (
                  confirm(
                    t(
                      "Chốt đơn? Sau bước này không thể sửa món.",
                      "Close orders? Items will be locked.",
                    ),
                  )
                )
                  send("advance", {
                    stage,
                    review: rows.map((r) => [r.ref, r.version]),
                  }).then((ok) => {
                    if (ok) window.scrollTo(0, 0);
                  });
              }}
            >
              {t("Chốt đơn", "Close orders")} · {money(groupTotal)}
            </button>
          </footer>
        </section>
      )}
      {d.host && stage !== 6 && stage > 0 && (
        <section className="checkout">
          {stage === 1 && (
            <>
              <h2>{t("Gửi đơn cho quán", "Send to shop")}</h2>
              <p>
                {cups} {t("ly", "cups")} · {money(groupTotal)}
              </p>
              <pre>{summary}</pre>
              <button onClick={() => copy(summary)}>
                {t("Sao chép đơn", "Copy shop order")}
              </button>
              {shop.zalo && (
                <a target="_blank" rel="noreferrer" href={shop.zalo}>
                  {" "}
                  Zalo ↗
                </a>
              )}
              <button
                className="cta"
                onClick={() => send("advance", { stage })}
              >
                {t("Đã gửi · Chia tiền", "Sent to shop · Split bill")} →
              </button>
            </>
          )}
          {stage > 1 && (
            <details>
              <summary>
                {t("Đơn và giao hàng", "Shop order & delivery")} ·{" "}
                {stages[stage]}
              </summary>
              <pre>{summary}</pre>
              <button onClick={() => copy(summary)}>
                {t("Sao chép đơn", "Copy shop order")}
              </button>
              {stage < 5 && (
                <button
                  className="cta"
                  onClick={() =>
                    confirm(stages[stage + 1] + "?") &&
                    send("advance", { stage })
                  }
                >
                  → {stages[stage + 1]}
                </button>
              )}
            </details>
          )}
          {shop.revl &&
            shop.name === "Hi! Juice" &&
            process.env.NEXT_PUBLIC_SHOP_QR && (
              <details className="shopPayment">
                <summary>
                  {t("Thanh toán cho Hi! Juice", "Pay Hi! Juice")} · VietQR
                </summary>
                <p>
                  {t(
                    "Nhập số tiền quán xác nhận. Kiểm tra người nhận trước khi chuyển khoản.",
                    "Enter the total confirmed by the shop. Check the recipient before transferring.",
                  )}
                </p>
                <img
                  loading="lazy"
                  src={process.env.NEXT_PUBLIC_SHOP_QR}
                  alt={t("Mã thanh toán HI JUICE", "HI JUICE payment QR")}
                />
                <a
                  href={process.env.NEXT_PUBLIC_SHOP_QR}
                  download="Hi-Juice.png"
                >
                  {t("Lưu mã QR", "Save QR")}
                </a>
              </details>
            )}
          {!d.final && stage >= 2 && (
            <form
              onChange={(e) => updatePreview(e.currentTarget)}
              onSubmit={(e) => {
                e.preventDefault();
                try {
                  const { preview, total, covered, bill, f } = calculate(
                    e.currentTarget,
                  );
                  const prompt = [
                    t(
                      "Xác nhận đã trả tiền quán và chốt đơn?",
                      "Confirm you paid the shop and lock these amounts?",
                    ),
                    ...preview.map((r) => r.name + " · " + money(r.due!)),
                    t("Người tạo trả phí giao", "Host delivery") +
                      " · " +
                      money(covered),
                    t("Tổng", "Total") + " · " + money(total),
                    ...(f.has("sendQR")
                      ? [
                          t(
                            "Gửi QR riêng qua Zalo cho ",
                            "Send private Zalo QRs to ",
                          ) + payees.map((e) => e.name).join(", "),
                        ]
                      : []),
                  ].join("\n");
                  if (confirm(prompt))
                    send("finalize", {
                      shopPaid: true,
                      sendQR: f.has("sendQR") ? payees.map((e) => e.ref) : [],
                      bank: {
                        bank: f.get("bank"),
                        holder: f.get("holder"),
                        account: f.get("account"),
                      },
                      refs: rows.map((r) => r.ref),
                      bill,
                    });
                } catch {
                  alert(
                    t(
                      "Kiểm tra phí giao và số tiền từng người.",
                      "Check delivery shares and each amount.",
                    ),
                  );
                }
              }}
            >
              <h2>{t("Trả tiền quán", "Pay the shop")}</h2>
              <p>
                {t(
                  "Thanh toán trực tiếp với quán, sau đó xác nhận số tiền bên dưới.",
                  "Pay the shop directly, then confirm the bill below.",
                )}
              </p>
              <label>
                {t("Phí giao", "Delivery")} ₫
                <input
                  type="number"
                  required
                  min="0"
                  name="fee"
                  defaultValue={shop.fee}
                />
              </label>
              <select
                name="split"
                aria-label={t("Cách chia", "Delivery split")}
                value={mode}
                onChange={(e) => split(e.target.value)}
              >
                {["equal", "value", "manual", "host"].map((v, i) => (
                  <option key={v} value={v}>
                    {
                      [
                        t("Chia đều", "Equal"),
                        t("Theo giá trị", "Proportional"),
                        t("Tự chia", "Manual"),
                        t("Người tạo trả", "Organizer covers"),
                      ][i]
                    }
                  </option>
                ))}
              </select>
              <details>
                <summary>
                  {t(
                    "Phụ phí, tiền tip và chi chung",
                    "Service charge, tip & shared costs",
                  )}
                </summary>
                <label>
                  {t("Tiền tip · chia đều", "Tip · split equally")} ₫
                  <input type="number" min="0" name="tip" defaultValue="0" />
                </label>
                <label>
                  {t(
                    "Chi chung khác · chia đều",
                    "Other costs · split equally",
                  )}{" "}
                  ₫<input type="number" min="0" name="other" defaultValue="0" />
                </label>
                <label>
                  {t("Phụ phí", "Service")} ₫
                  <input
                    type="number"
                    name="service"
                    min="0"
                    defaultValue="0"
                  />
                </label>
              </details>
              {shop.revl ? (
                <label>
                  {t(
                    "Ưu đãi quán xác nhận · chỉ chọn một",
                    "Shop-confirmed offer · choose one",
                  )}
                  <select name="offer" required defaultValue="">
                    <option value="" disabled>
                      {t("Chọn ưu đãi", "Select offer")}
                    </option>
                    <option value="none">
                      {t("Không giảm", "No discount")}
                    </option>
                    <option value="daily">15%</option>
                    {day === 1 && (
                      <option value="monday">
                        {t("Giảm 20% ly thứ hai", "20% off second cup")}
                      </option>
                    )}
                    {[0, 6].includes(day) && (
                      <option value="weekend">
                        {t("Mua 3 tặng 1", "Buy 3 get 1 free")}
                      </option>
                    )}
                  </select>
                  <p>
                    {t(
                      "Chia đều ưu đãi theo số ly đã xác minh.",
                      "Savings are split per verified cup.",
                    )}
                  </p>
                </label>
              ) : (
                <label>
                  {t("Giảm giá", "Discount")} ₫
                  <input
                    type="number"
                    name="discount"
                    min="0"
                    defaultValue="0"
                  />
                </label>
              )}
              {rows.map((r, i) => (
                <article key={r.ref}>
                  <strong>
                    {r.name} · {money(estimate?.[i]?.due ?? r.subtotal)}
                  </strong>
                  {shop.revl &&
                    (r.member ? (
                      <label>
                        <input type="checkbox" name="verified" value={r.ref} />{" "}
                        {t(
                          "Đã xem thẻ REVL còn hiệu lực",
                          "Valid REVL membership checked",
                        )}
                      </label>
                    ) : (
                      <p>{t("Giá gốc", "Regular price")}</p>
                    ))}
                  {mode === "manual" && (
                    <label>
                      {t("Phí giao", "Delivery share")}
                      <input type="number" required min="0" name={r.ref} />
                    </label>
                  )}
                  <details>
                    <summary>{t("Điều chỉnh", "Adjustment")}</summary>
                    <label>
                      {t("Điều chỉnh", "Adjustment")} ± ₫
                      <input
                        type="number"
                        defaultValue="0"
                        name={"a" + r.ref}
                      />
                    </label>
                  </details>
                </article>
              ))}
              <h3>{t("Tài khoản nhận tiền", "Receiving account")}</h3>
              <label>
                {t("Mã ngân hàng", "Bank code")}
                <input
                  name="bank"
                  placeholder="VCB"
                  required
                  defaultValue={bank?.bank}
                />
              </label>
              <label>
                {t("Số tài khoản", "Account number")}
                <input
                  name="account"
                  inputMode="numeric"
                  pattern="[0-9]{4,30}"
                  required
                  defaultValue={bank?.account}
                />
              </label>
              <label>
                {t("Chủ tài khoản", "Account holder")}
                <input name="holder" required defaultValue={bank?.holder} />
              </label>
              {d.bot && !!payees.length && (
                <label>
                  <input type="checkbox" name="sendQR" defaultChecked />{" "}
                  {t(
                    "Gửi QR riêng sau khi xác nhận",
                    "Send private QRs on confirmation",
                  )}{" "}
                  · {payees.length}
                </label>
              )}
              <footer className="billTotal">
                <strong aria-live="polite">
                  {estimate === null
                    ? t("Kiểm tra cách chia và ưu đãi", "Check split and offer")
                    : estimateTotal === undefined
                      ? t("Tiền món", "Item subtotal") +
                        " · " +
                        money(groupTotal)
                      : t("Tổng trả quán", "Shop total") +
                        " · " +
                        money(estimateTotal)}
                </strong>
                <button className="cta">
                  {t(
                    "Đã trả quán · Tạo liên kết",
                    "I paid the shop · Create links",
                  )}
                </button>
              </footer>
            </form>
          )}
          {!d.final && stage < 5 && (
            <button
              onClick={() =>
                confirm(t("Hủy cả đơn?", "Cancel entire run?")) &&
                send("cancel")
              }
            >
              {t("Hủy đơn nhóm", "Cancel run")}
            </button>
          )}
          {d.final && (
            <>
              {d.paidAt && (
                <p>
                  {t("Đã xác nhận trả quán", "Shop payment confirmed by you")} ·{" "}
                  {time(d.paidAt)} VN
                </p>
              )}
              <h2>
                {t("Tổng", "Total")} {money(d.total)}
              </h2>
              <p>
                {t("Đã thu", "Collected")}{" "}
                {sum(rows.filter((r) => r.status === "paid"))} ·{" "}
                {t("Còn thiếu", "Outstanding")} {sum(outstanding)}
              </p>
              {d.bot && unpaid.length > 0 && (
                <Requests {...{ d, t, send, unpaid }} />
              )}
              {bank && unpaid.length > 0 && (
                <div className="panel">
                  {!queue ? (
                    <button
                      className="cta"
                      onClick={() => {
                        skip([]);
                        startQueue(true);
                      }}
                    >
                      {t("Gửi liên kết qua Zalo", "Send links via Zalo")} ·{" "}
                      {unpaid.length}
                    </button>
                  ) : (
                    <>
                      <button onClick={() => startQueue(false)}>
                        {t("Đóng", "Close queue")}
                      </button>
                      {next ? (
                        <>
                          <h3>
                            {next.name} · {money(next.due!)}
                          </h3>
                          <small>{next.ref}</small>
                          <PaymentQR
                            key={next.ref}
                            contact={contacts.find(
                              (c) =>
                                !c.shared &&
                                c.id === next.contactId &&
                                c.name === next.name,
                            )}
                            entry={next}
                            bank={bank}
                            url={url}
                            t={t}
                            copy={copy}
                            host
                          />
                          <button onClick={() => skip([...skipped, next.ref])}>
                            {t("Tiếp theo", "Next person")} →
                          </button>
                          <p>
                            {t(
                              "Chuyển tiếp không xác nhận thanh toán.",
                              "Moving on does not confirm payment.",
                            )}
                          </p>
                        </>
                      ) : (
                        <p>{t("Đã xem hết danh sách", "End of queue")}</p>
                      )}
                    </>
                  )}
                </div>
              )}
              {rows.map((r) => (
                <article key={r.ref}>
                  <strong>
                    {r.name} · {money(r.due!)}
                  </strong>
                  <p>
                    {r.ref} · {names[r.status!]}
                  </p>
                  {(r.status === "paid"
                    ? ["refunded"]
                    : outstanding.includes(r)
                      ? [
                          "paid",
                          "waived",
                          ...(r.status === "pending" ? ["unpaid"] : []),
                        ]
                      : []
                  ).map((v) => (
                    <button
                      key={v}
                      onClick={() =>
                        confirm(r.name + " · " + names[v as Payment] + "?") &&
                        send("payment", { ref: r.ref, from: r.status, to: v })
                      }
                    >
                      {names[v as Payment]}
                    </button>
                  ))}
                  {!queue && r.status === "unpaid" && bank && (
                    <PaymentQR
                      contact={contacts.find(
                        (c) =>
                          !c.shared &&
                          c.id === r.contactId &&
                          c.name === r.name,
                      )}
                      entry={r}
                      bank={bank}
                      url={url}
                      t={t}
                      copy={copy}
                      host
                    />
                  )}
                </article>
              ))}
            </>
          )}
        </section>
      )}
      {!reviewing && stage !== 6 && mine && (!edit || stage > 0) && (
        <section>
          <small>
            {mine.name} ·{" "}
            {mine.status
              ? names[mine.status]
              : t("Chờ chốt tiền", "Awaiting final bill")}
          </small>
          <h1>{money(mine.due ?? mine.subtotal)}</h1>
          {!!mine.shared && (
            <p>
              {t("Tip và chi chung", "Tip & shared costs")} ·{" "}
              {money(mine.shared)}
            </p>
          )}
          {shop.revl && (
            <p>
              {mine.saving
                ? "REVL − " + money(mine.saving)
                : mine.member && !d.final
                  ? t("Chờ kiểm tra thẻ REVL", "REVL verification pending")
                  : t("Giá gốc", "Regular price")}
            </p>
          )}
          {d.bot && !d.host && (!d.final || mine.status === "unpaid") && (
            <Pair {...{ d, t, send, copy }} target={mine.ref} />
          )}
          {mine.lines.map((l) => (
            <p key={l.index}>
              {l.qty} × {shop.menu[l.index].name} {l.note}
              {scoopLabel(l)}
            </p>
          ))}
          {!stage && (
            <>
              <button
                onClick={() => {
                  base.current = mine;
                  rename(mine.name);
                  set(mine.lines);
                  editing(true);
                }}
              >
                {t("Sửa", "Edit")}
              </button>
              <button
                onClick={() => {
                  if (confirm(t("Hủy phần của bạn?", "Remove your order?")))
                    send("remove", {
                      original: mine.ref,
                      version: mine.version,
                    }).then((ok) => {
                      if (ok) {
                        base.current = undefined;
                        set([]);
                        editing(true);
                      }
                    });
                }}
              >
                {t("Hủy phần của tôi", "Cancel mine")}
              </button>
            </>
          )}
          {bank && mine.status === "unpaid" && (
            <>
              <h3>
                {bank.bank} · {bank.holder}
              </h3>
              {[bank.account, String(mine.due), mine.ref].map((v, i) => (
                <button key={i} onClick={() => copy(v)}>
                  ⧉{" "}
                  {
                    [
                      t("Tài khoản", "Account"),
                      t("Số tiền", "Amount"),
                      t("Nội dung", "Reference"),
                    ][i]
                  }{" "}
                  · {v}
                </button>
              ))}
              <PaymentQR
                key={mine.ref}
                entry={mine}
                bank={bank}
                url={url}
                t={t}
                copy={copy}
              />
              <button
                className="cta"
                onClick={() =>
                  send("payment", {
                    ref: mine.ref,
                    from: mine.status,
                    to: "pending",
                  })
                }
              >
                {t("Tôi đã chuyển khoản", "I've paid")}
              </button>
            </>
          )}
        </section>
      )}
      {!reviewing && !stage && (!mine || edit) && (
        <form
          className="personForm"
          onSubmit={(e) => {
            e.preventDefault();
            if (ids.length) return addFriends(false);
            const review =
              (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                "value",
              ) === "review";
            send("save", {
              assisted,
              contactId: contact?.id,
              zalo: new FormData(e.currentTarget).get("personZalo"),
              member,
              lines,
              name: new FormData(e.currentTarget).get("name"),
              original: base.current?.ref,
              version: base.current?.version || 0,
            }).then((ok) => {
              if (ok) {
                saved(review);
              }
            });
          }}
        >
          {assisting && !mine && contacts.some((c) => c.shared) && (
            <small>
              {t(
                "Chọn thành viên REVL hoặc nhập tên bên dưới. Không cần điểm danh.",
                "Choose REVL members or enter a name below. No check-in needed.",
              )}
            </small>
          )}
          {assisting && !mine && available.length > 0 && (
            <details className="panel friends">
              <summary>
                {t("Chọn bạn", "Select friends")} · {ids.length}
              </summary>
              {available.map((c) => (
                <label key={c.id}>
                  <input
                    type="checkbox"
                    checked={ids.includes(c.id)}
                    onChange={(e) =>
                      choose(
                        e.target.checked
                          ? [...ids, c.id]
                          : ids.filter((x) => x !== c.id),
                      )
                    }
                  />
                  <span>
                    {c.name} · {c.shared ? "REVL" : c.zalo.slice(-4)}
                    <br />
                    <small>
                      {c.usual
                        ?.map(
                          (l) =>
                            l.qty +
                            " × " +
                            shop.menu[l.index].name +
                            " " +
                            l.note +
                            scoopLabel(l),
                        )
                        .join(", ") || t("Chưa có món quen", "No usual yet")}
                    </small>
                  </span>
                </label>
              ))}
            </details>
          )}
          {!!ids.length ? (
            <div className="panel">
              <strong>{friends.map((c) => c.name).join(", ")}</strong>
              <p>
                {t(
                  "Chọn món bên dưới cho mỗi người hoặc dùng món quen.",
                  "Choose the same drinks below for each friend, or use their saved orders.",
                )}
              </p>
              <button
                type="button"
                disabled={!hasUsual}
                onClick={() => addFriends(true)}
              >
                {t("Dùng món quen", "Use usuals")} ·{" "}
                {money(
                  friends.reduce(
                    (n, c) =>
                      n +
                      (c.usual ?? []).reduce(
                        (a, l) => a + lineTotal(shop.menu, l),
                        0,
                      ),
                    0,
                  ),
                )}
              </button>
              <button type="button" onClick={() => choose([])}>
                {t("Bỏ chọn", "Clear")}
              </button>
            </div>
          ) : (
            <>
              {assisting && contacts.length > 0 && (
                <div className="quickPeople">
                  {contacts.slice(0, 8).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={contact?.id === c.id}
                      onClick={() => {
                        selectContact(c.id);
                        rename(c.name);
                      }}
                    >
                      {c.name}
                      {contacts.filter((other) => other.name === c.name)
                        .length > 1
                        ? " · " + c.zalo.slice(-4)
                        : ""}
                    </button>
                  ))}
                </div>
              )}
              {assisting && contacts.length > 8 && (
                <label>
                  {t("Chọn liên hệ", "Saved contact")}
                  <select
                    value={contact?.id ?? ""}
                    onChange={(e) => {
                      const c = contacts.find((c) => c.id === e.target.value);
                      selectContact(c?.id ?? "");
                      rename(c?.name ?? "");
                    }}
                  >
                    <option value="">
                      {t("Nhập tên mới", "Enter a new name")}
                    </option>
                    {contacts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} · {c.shared ? "REVL" : c.zalo.slice(16)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                {assisting
                  ? t("Tên người đặt", "Person’s name")
                  : t("Tên bạn", "Your name")}
                <input
                  name="name"
                  required
                  maxLength={40}
                  value={name}
                  onChange={(e) => {
                    selectContact("");
                    rename(e.target.value);
                  }}
                  autoComplete={assisting ? "off" : "given-name"}
                />
              </label>
              {assisting && !contact && (
                <details className="optional">
                  <summary>＋ {t("Lưu Zalo", "Save Zalo contact")}</summary>
                  <ZaloField t={t} optional />
                </details>
              )}
              {!!contact?.usual?.length && !mine && (
                <button type="button" onClick={() => set(contact.usual!)}>
                  {t("Món quen", "Use usual")} · {contact.name}
                </button>
              )}
            </>
          )}
          {shop.revl && (
            <label>
              <input
                type="checkbox"
                checked={member}
                onChange={(e) => claim(e.target.checked)}
              />{" "}
              {ids.length
                ? t(
                    "Tất cả đều có thẻ REVL hợp lệ, không tập thử",
                    "All selected friends are active REVL members, no trials",
                  )
                : assisting
                  ? t(
                      "Hội viên REVL còn hiệu lực, không tập thử",
                      "Active REVL member, not on trial",
                    )
                  : t(
                      "Tôi có thẻ REVL còn hiệu lực, không tập thử",
                      "I have an active REVL membership and am not on a trial",
                    )}
            </label>
          )}
          {!assisting && !mine && d.usual?.length > 0 && (
            <div className="panel">
              <small>{t("Món quen", "My usual")}</small>
              {d.usual.map((l) => (
                <p key={l.index}>
                  {l.qty} × {shop.menu[l.index].name} · {l.note}
                  {scoopLabel(l)}
                </p>
              ))}
              <button
                type="button"
                disabled={!name.trim()}
                onClick={() =>
                  send("save", {
                    member,
                    lines: d.usual,
                    name,
                    version: 0,
                  }).then((ok) => {
                    if (ok) {
                      editing(false);
                      sessionStorage.removeItem(draftKey);
                    }
                  })
                }
              >
                {t("Đặt món quen", "Order my usual")} ·{" "}
                {money(
                  d.usual.reduce((a, l) => a + lineTotal(shop.menu, l), 0),
                )}
              </button>
            </div>
          )}
          {shop.menu.map((item, i) => {
            const l = lines.find((l) => l.index === i),
              qty = l?.qty || 0,
              note = l?.note || "";
            return (
              <article className={qty ? "drink selected" : "drink"} key={i}>
                <div className="row">
                  <div>
                    <Drink name={item.name} />
                    <strong>{item.name}</strong>
                    <span>{money(item.price)}</span>
                  </div>
                  <button
                    type="button"
                    aria-label={"− " + item.name}
                    disabled={!qty}
                    onClick={() => update(i, qty - 1, note)}
                  >
                    −
                  </button>
                  <b>{qty}</b>
                  <button
                    type="button"
                    aria-label={"+ " + item.name}
                    disabled={qty >= 50}
                    onClick={() => update(i, qty + 1, note)}
                  >
                    ＋
                  </button>
                </div>
                {shop.revl && qty > 0 && (
                  <label className="optional">
                    {t("Thêm protein", "Extra protein")} · +
                    {money(proteinPrice)} {t("mỗi ly", "per cup")}
                    <select
                      aria-label={
                        t("Thêm protein", "Extra protein") +
                        " · " +
                        shop.menu[i].name
                      }
                      value={l?.scoops ?? 0}
                      onChange={(e) =>
                        update(i, qty, note, Number(e.target.value))
                      }
                    >
                      {Array.from({ length: qty + 1 }, (_, n) => (
                        <option key={n} value={n}>
                          {n
                            ? n +
                              " " +
                              t(
                                "ly × 1 muỗng",
                                n === 1 ? "cup × 1 scoop" : "cups × 1 scoop",
                              ) +
                              " · +" +
                              money(n * proteinPrice)
                            : t("Không thêm", "None")}
                        </option>
                      ))}
                    </select>
                    <small>
                      {t(
                        "Không áp dụng ưu đãi REVL",
                        "No REVL discount on extra protein",
                      )}
                    </small>
                  </label>
                )}
                {!!qty && (
                  <details className="optional" open={!!l?.note}>
                    <summary>{t("Ghi chú", "Notes")}</summary>
                    <input
                      aria-label={t("Ghi chú", "Notes")}
                      maxLength={120}
                      placeholder={t(
                        "Ít đá, không đường…",
                        "Ice, sugar, special requests…",
                      )}
                      value={note}
                      onChange={(e) => update(i, qty, e.target.value)}
                    />
                  </details>
                )}
              </article>
            );
          })}
          <footer className="personActions">
            {previewSavings()}
            <span>
              {t("Chưa gồm phí giao", "Before delivery")} ·{" "}
              {money(total * (ids.length || 1))}
            </span>
            <div className="row">
              <button className="cta" disabled={!total}>
                {ids.length
                  ? t("Thêm cho nhóm", "Add for all") + " · " + ids.length
                  : mine
                    ? t("Lưu thay đổi", "Save changes")
                    : assisting
                      ? t("Lưu + tiếp", "Save & next")
                      : t("Gửi đơn", "Submit order")}
              </button>
              {d.host && !ids.length && (
                <button
                  disabled={!total}
                  ref={reviewButton}
                  type="submit"
                  value="review"
                >
                  {t("Lưu & xem", "Save & review")} →
                </button>
              )}
            </div>
          </footer>
        </form>
      )}
      {shop.revl && !d.final && (
        <details>
          <summary>{t("Ưu đãi REVL", "REVL member offers")}</summary>
          <Offers t={t} />
        </details>
      )}
      {d.host && !stage && (
        <details>
          <summary>
            {t("Quản lý đơn", "Manage order")} · {d.count}
          </summary>
          <button
            onClick={() =>
              confirm(t("Hủy cả đơn?", "Cancel run?")) && send("cancel")
            }
          >
            {t("Hủy đơn nhóm", "Cancel run")}
          </button>
        </details>
      )}
    </>
  );
}

function PaymentQR({
  contact,
  entry,
  bank,
  url,
  t,
  copy,
  host = false,
}: {
  contact?: Contact;
  entry: Entry;
  bank: Bank;
  url: string;
  t: T;
  copy: (s: string, share?: boolean) => Promise<void>;
  host?: boolean;
}) {
  const [open, show] = useState(false);
  const [png, save] = useState<File>();
  const [failed, fail] = useState(false);
  const [download, href] = useState("");
  useEffect(() => {
    if (!png) return;
    const path = URL.createObjectURL(png);
    href(path);
    return () => URL.revokeObjectURL(path);
  }, [png]);
  const link = url + "#" + entry.link;
  const text =
    entry.name +
    " ơi, vui lòng thanh toán " +
    money(entry.due!) +
    " · " +
    entry.ref +
    "\n" +
    link;
  const src =
    "https://img.vietqr.io/image/" +
    bank.bank +
    "-" +
    bank.account +
    "-compact2.svg?" +
    new URLSearchParams({
      amount: String(entry.due),
      addInfo: entry.ref,
      accountName: bank.holder,
    });
  function prepare(img: HTMLImageElement) {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw Error();
      ctx.drawImage(img, 0, 0);
      canvas.toBlob(
        (blob) =>
          blob
            ? save(new File([blob], entry.ref + ".png", { type: "image/png" }))
            : fail(true),
        "image/png",
      );
    } catch {
      fail(true);
    }
  }
  async function share() {
    if (!png) return;
    try {
      await navigator.share({ files: [png], text });
    } catch (e) {
      if ((e as Error).name !== "AbortError") fail(true);
    }
  }
  return (
    <div>
      {host && (
        <>
          {contact && (
            <div className="zaloChat">
              <span>
                {contact.name} · {contact.zalo.slice(16)}
              </span>
              <a
                target="_blank"
                rel="noreferrer"
                href={contact.zalo}
                onClick={() => void copy(text)}
              >
                {t("Sao chép tin và mở Zalo", "Copy message & open Zalo")} ↗
              </a>
              <small>
                {t(
                  "Kiểm tra người nhận rồi dán và gửi.",
                  "Check the recipient, then paste and send.",
                )}
              </small>
            </div>
          )}
          <button onClick={() => copy(link)}>
            {t("Sao chép liên kết", "Copy link")}
          </button>
          <button onClick={() => copy(text)}>
            {t("Sao chép tin nhắn", "Copy message")}
          </button>
        </>
      )}
      <button className={host ? "cta" : ""} onClick={() => copy(text, true)}>
        {host
          ? t("Gửi riêng qua Zalo · ", "Share via Zalo · ") + entry.name
          : t(
              "Chia sẻ riêng liên kết thanh toán",
              "Share private payment link",
            )}
      </button>
      <p>
        {t(
          "Tạo QR sẽ gửi thông tin chuyển khoản tới VietQR.",
          "Generating a QR sends transfer details to VietQR.",
        )}
      </p>
      {!open ? (
        <button className="cta" onClick={() => show(true)}>
          {host ? t("Tạo QR cho ", "Prepare QR for ") + entry.name : "VietQR"}
        </button>
      ) : (
        <>
          <p>
            {host
              ? t("Chỉ gửi riêng cho ", "Send privately only to ") +
                entry.name +
                ". "
              : ""}
            {t("Kiểm tra người nhận", "Check recipient")} · {bank.bank} ·{" "}
            {bank.holder} · {bank.account}
          </p>
          <img
            crossOrigin="anonymous"
            referrerPolicy="no-referrer"
            src={src}
            alt={
              "VietQR · " +
              entry.name +
              " · " +
              money(entry.due!) +
              " · " +
              entry.ref
            }
            onLoad={(e) => prepare(e.currentTarget)}
            onError={() => fail(true)}
          />
          {png &&
          typeof navigator.share === "function" &&
          navigator.canShare?.({ files: [png] }) &&
          !failed ? (
            <button className="cta" onClick={share}>
              {t("Chia sẻ ảnh QR qua Zalo", "Share QR image via Zalo")}
            </button>
          ) : (
            <p>
              {t(
                "Lưu ảnh rồi gửi trong Zalo hoặc chia sẻ liên kết riêng.",
                "Save the image and send it in Zalo, or share the private link.",
              )}
            </p>
          )}
          {download && (
            <a className="save" href={download} download={png?.name}>
              {t("Lưu ảnh QR", "Save QR image")} ↓
            </a>
          )}
          {failed && (
            <p role="alert">
              {t(
                "Không thể chia sẻ ảnh trực tiếp.",
                "Direct image sharing failed.",
              )}{" "}
              <a href={src} target="_blank" rel="noreferrer">
                {t("Mở VietQR", "Open VietQR")} ↗
              </a>
            </p>
          )}
        </>
      )}
    </div>
  );
}

function Offers({ t }: { t: T }) {
  return (
    <>
      <strong>{t("Ưu đãi hội viên REVL", "REVL member offers")}</strong>
      <p>
        {t("Hằng ngày · giảm 15%", "Every day · 15% off")}
        <br />
        {t("Thứ hai · giảm 20% ly thứ hai", "Monday · 20% off the second cup")}
        <br />
        {t(
          "Thứ bảy & Chủ nhật · mua 3 tặng 1",
          "Saturday & Sunday · buy 3, get 1 free",
        )}
      </p>
      <p>
        {t(
          "Xuất trình thẻ còn hiệu lực trên ứng dụng REVL. Không áp dụng cho tập thử. Miễn phí giao tới phòng tập từ 2 ly.",
          "Show active membership in the REVL app. Trials excluded. Free studio delivery from 2 cups.",
        )}
      </p>
    </>
  );
}

const icons: Record<string, string> = {
  "Choco Banana": "🍌",
  "The Warrior": "🥬",
  "The Ocean": "🌊",
  "Berry Burst": "🫐",
  "Nước dừa": "🥥",
  "Nước mía": "🎋",
};
function Drink({ name }: { name: string }) {
  return (
    <span className="drinkIcon" aria-hidden="true">
      {icons[name] ?? "🥤"}
    </span>
  );
}
function ZaloField({
  t,
  value,
  optional = false,
}: {
  t: T;
  value?: string;
  optional?: boolean;
}) {
  return (
    <label>
      {t("Số điện thoại hoặc liên kết Zalo", "Zalo phone or profile link")}
      {optional && t(" · tùy chọn, lưu riêng", " · optional, saves privately")}
      <input
        name="personZalo"
        defaultValue={value}
        required={!optional}
        autoComplete="off"
        placeholder="09… · https://zalo.me/…"
        onChange={(e) => {
          const input = e.currentTarget;
          input.setCustomValidity("");
          if (input.value)
            try {
              zaloLink(input.value);
            } catch {
              input.setCustomValidity(
                t(
                  "Nhập số Việt Nam hoặc liên kết zalo.me",
                  "Use a Vietnamese phone number or zalo.me profile URL",
                ),
              );
            }
        }}
      />
    </label>
  );
}
type Send = (a: string, b?: object) => Promise<boolean>;
function Pair({
  target,
  d,
  t,
  send,
  copy,
}: {
  target: string;
  d: Data;
  t: T;
  send: Send;
  copy: (s: string) => Promise<void>;
}) {
  const link = d.links[target];
  const [now, tick] = useState(Date.now);
  const [error, fail] = useState(false);
  const [copied, mark] = useState("");
  const wasWaiting = useRef(false);
  useEffect(() => {
    if (!link || link.confirmed) return;
    wasWaiting.current = true;
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [link?.expires, link?.confirmed]);
  const seconds = link
    ? Math.max(0, Math.ceil((Date.parse(link.expires) - now) / 1000))
    : 0;
  const state = link?.confirmed
    ? "done"
    : !seconds
      ? "idle"
      : link?.label
        ? "check"
        : "waiting";
  async function act(a: string) {
    fail(false);
    if (a === "unlink") wasWaiting.current = false;
    tick(Date.now());
    if (!(await send(a, { target, label: link?.label }))) fail(true);
  }
  return (
    <section className="panel pairing" data-phase={state}>
      <div key={state} className="pairPhase">
        <div className="row">
          <strong>Bot Juice Run</strong>
          {state === "done" ? (
            <svg width="28" height="28" aria-hidden="true" viewBox="0 0 28 28">
              <circle cx="14" cy="14" r="14" fill="#cbf88b" />
              <path
                d="m7 14 5 5 9-10"
                fill="none"
                stroke="#143f34"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </svg>
          ) : link && seconds > 0 ? (
            <small role="timer">
              {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
            </small>
          ) : null}
        </div>
        <p role="status">
          {state === "done"
            ? t(
                "Đã kết nối · Sẵn sàng nhận QR",
                "Connected · Ready for payment QRs",
              )
            : state === "check"
              ? t(
                  "Đã nhận mã. Kiểm tra tên Zalo bên dưới.",
                  "Code received. Check the Zalo name below.",
                )
              : state === "waiting"
                ? t("Đang chờ tin nhắn Zalo", "Waiting for a Zalo message")
                : wasWaiting.current
                  ? t(
                      "Mã đã hết hạn hoặc bị hủy.",
                      "Code expired or cancelled.",
                    )
                  : t(
                      "Nhận mã QR qua tin nhắn riêng.",
                      "Receive payment QRs in a private chat.",
                    )}
        </p>
        {state === "done" ? (
          <strong>✓ {link.label}</strong>
        ) : state === "check" ? (
          <button
            type="button"
            className="cta"
            onClick={() => act("confirmBot")}
          >
            {t("Xác nhận tài khoản", "Confirm account")} · {link.label}
          </button>
        ) : state === "waiting" ? (
          <>
            <p>
              {t(
                "Gửi riêng mã này cho Bot Juice Run, rồi quay lại đây để xác nhận.",
                "Send this code privately to Bot Juice Run, then return here to confirm.",
              )}
            </p>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(link.code!);
                  mark(link.code!);
                } catch {
                  await copy(link.code!);
                }
              }}
            >
              {copied === link.code
                ? t("Đã chép", "Copied")
                : t("Sao chép", "Copy")}{" "}
              · {link.code}
            </button>
          </>
        ) : (
          <button type="button" onClick={() => act("pair")}>
            {t("Tạo mã kết nối", "Create pairing code")}
          </button>
        )}
        {state !== "idle" && (
          <button
            className="pairCancel"
            type="button"
            onClick={() => {
              if (
                !link.confirmed ||
                confirm(
                  t("Ngắt kết nối Zalo?", "Disconnect this Zalo account?"),
                )
              )
                void act("unlink");
            }}
          >
            {link.confirmed
              ? t("Ngắt kết nối", "Disconnect")
              : t("Hủy", "Cancel")}
          </button>
        )}
        {error && (
          <p role="alert">
            {t(
              "Không thể cập nhật. Kiểm tra kết nối rồi thử lại.",
              "Couldn’t update pairing. Check your connection and try again.",
            )}
          </p>
        )}
      </div>
    </section>
  );
}
function CheckIn({ d, t, send }: { d: Data; t: T; send: Send }) {
  const [editing, edit] = useState(false);
  const until = d.presence?.until;
  const guest = !d.presence || d.presence.guest;
  const saved = d.prefs.checkInName || d.name;
  const here = d.prefs.contacts?.filter((c) => d.links[c.id]?.present) ?? [];
  return (
    <section className="checkIn">
      <form
        className="row"
        onSubmit={async (e) => {
          e.preventDefault();
          const name = new FormData(e.currentTarget).get("guestName") ?? saved;
          if (
            await send(
              until ? "checkOut" : "checkIn",
              guest && !until ? { guestName: name } : {},
            )
          )
            edit(false);
        }}
      >
        <div aria-live="polite">
          {until ? (
            <strong>{t("Đang ở REVL", "Checked in at REVL")}</strong>
          ) : guest && (!saved || editing) ? (
            <input
              aria-label={t("Tên của bạn", "Your name")}
              placeholder={t("Tên của bạn", "Your name")}
              autoComplete="given-name"
              required
              name="guestName"
              defaultValue={saved}
              maxLength={40}
              pattern=".*\S.*"
            />
          ) : guest ? (
            <button
              type="button"
              className="renameGuest"
              onClick={() => edit(true)}
            >
              {saved} ✎
            </button>
          ) : (
            <strong>{t("Đang ở phòng tập?", "At the gym?")}</strong>
          )}
          <small>
            {until
              ? t("Đến ", "Until ") + time(until) + " VN"
              : guest
                ? t(
                    "Hiện tên cho người tổ chức REVL · 90 phút",
                    "Name visible to REVL organizers for 90 min",
                  )
                : t("90 phút · Đã liên kết Zalo", "90 min · Linked to Zalo")}
          </small>
        </div>
        <button type="submit" className={until ? "" : "cta"}>
          {until ? t("Rời phòng", "Check out") : t("Tôi ở REVL", "I’m at REVL")}
        </button>
      </form>
      {!!here.length && (
        <details>
          <summary>
            {t("Đang ở REVL", "At REVL now")} · {here.length}
          </summary>
          {here.map((c) => c.name).join(", ")}
        </details>
      )}
    </section>
  );
}
function Attendance({ d, t, send }: { d: Data; t: T; send: Send }) {
  const [selected, choose] = useState<string[]>([]);
  const [progress, show] = useState("");
  const [failed, fail] = useState(false);
  const choices = (d.contacts ?? [])
    .filter((c) => !c.shared)
    .map((c) => {
      const state = d.rows.some((e) => e.contactId === c.id)
        ? "ordered"
        : d.attendance[c.id] ||
          (!c.connected ? "offline" : c.present === false ? "away" : "");
      return { ...c, state };
    });
  const labels: Record<string, string> = {
    ordered: t("Đã đặt", "Ordered"),
    skipped: t("Bỏ qua", "Skipped"),
    accepted: t("Đã gửi lời mời", "Invited"),
    rejected: t("Bị từ chối", "Rejected"),
    unknown: t("Chưa rõ · kiểm tra Zalo", "Unknown · check Zalo"),
    away: t("Đã rời hoặc hết giờ", "Checked out or expired"),
    offline: t("Chưa kết nối · đặt hộ", "Unlinked · order manually"),
  };
  const here = choices.filter((c) => !c.state && selected.includes(c.id));
  const checked = choices.filter((c) => c.present && !c.state);
  async function inviteHere(here: typeof choices) {
    if (
      progress ||
      !here.length ||
      !confirm(
        t(
          "Chỉ mời những người đang ở REVL?",
          "Invite only these people at REVL?",
        ) +
          "\n" +
          here.map((c) => c.name + " · " + c.zalo.slice(-4)).join("\n"),
      )
    )
      return;
    fail(false);
    for (const [index, c] of here.entries()) {
      show(index + 1 + " / " + here.length);
      try {
        const res = await api("inviteHere", {
          here: true,
          contact: c.id,
          checkedIn: !!c.present,
        });
        if (res.state !== "accepted") fail(true);
      } catch {
        fail(true);
        break;
      }
    }
    choose([]);
    await send("read");
    show("");
  }
  return (
    <details className="panel friends attendance">
      <summary>
        {t("Ai đang ở REVL?", "Who’s at REVL?")} · {here.length}{" "}
        {t("đã chọn", "selected")}
        {!!d.guests.length &&
          " · " + d.guests.length + t(" trên web", " on web")}
      </summary>
      <p>
        {t(
          "Chỉ chọn người đang ở đây. Lời mời riêng chỉ áp dụng cho đơn này.",
          "Select only people here now. Private invitations apply to this run only.",
        )}
      </p>
      {!!d.guests.length && (
        <div className="webGuests">
          <strong>{t("Điểm danh trên web", "Website check-ins")}</strong>
          <p>{d.guests.join(" · ")}</p>
          <small>
            {t(
              "Đặt hộ trực tiếp. Không gửi tin Zalo tự động.",
              "Take these orders in person. No automatic Zalo invitations.",
            )}
          </small>
        </div>
      )}
      {checked.length > 0 && (
        <button
          type="button"
          disabled={!!progress}
          onClick={() => inviteHere(checked)}
        >
          {t("Mời tất cả đã điểm danh", "Invite all checked in")} ·{" "}
          {checked.length}
        </button>
      )}
      {choices
        .sort((a, b) => Number(!!b.present) - Number(!!a.present))
        .map((c) => (
          <label key={c.id}>
            <input
              type="checkbox"
              disabled={!!c.state || !!progress}
              checked={!c.state && selected.includes(c.id)}
              onChange={(e) =>
                choose(
                  e.target.checked
                    ? [...selected, c.id]
                    : selected.filter((id) => id !== c.id),
                )
              }
            />
            <span>
              {c.name} · {c.shared ? "REVL" : c.zalo.slice(-4)}
              <br />
              <small>
                {labels[c.state] ||
                  (c.present
                    ? t("● Đang ở REVL", "● Checked in")
                    : t(
                        "Chọn thủ công nếu đang ở đây",
                        "Select manually if present",
                      ))}
              </small>
            </span>
          </label>
        ))}
      <button
        type="button"
        className="cta"
        disabled={!here.length || !!progress}
        onClick={() => inviteHere(here)}
      >
        {t("Mời riêng qua Zalo", "Invite privately on Zalo")} ·{" "}
        {progress || here.length}
      </button>
      {failed && (
        <p role="alert">
          {t(
            "Kiểm tra trạng thái lời mời trước khi chia sẻ thủ công.",
            "Check invitation status before sharing manually.",
          )}
        </p>
      )}
    </details>
  );
}
function Requests({
  d,
  t,
  send,
  unpaid,
}: {
  d: Data;
  t: T;
  send: Send;
  unpaid: Entry[];
}) {
  const [progress, setProgress] = useState("");
  const [failed, setFailed] = useState(false);
  const batch = unpaid.filter(
    (e) => d.delivery[e.ref]?.connected && !d.delivery[e.ref].state,
  );
  async function notify(entries: Entry[], attempt: number) {
    if (
      progress ||
      !confirm(
        t(
          "Gửi QR qua Bot Juice Run cho ",
          "Send private QR via Bot Juice Run to ",
        ) +
          entries.map((e) => e.name).join(", ") +
          "?",
      )
    )
      return;
    setFailed(false);
    for (const [i, e] of entries.entries()) {
      setProgress(i + 1 + " / " + entries.length);
      try {
        const res = await api("notify", { ref: e.ref, attempt });
        if (res.state !== "accepted") setFailed(true);
      } catch {
        setFailed(true);
        break;
      }
    }
    await send("read");
    setProgress("");
  }
  return (
    <section className="panel">
      <strong>Bot Juice Run</strong>
      {unpaid.map((e) => {
        const r = d.delivery[e.ref];
        return (
          <p key={e.ref}>
            {e.name} ·{" "}
            {r?.state === "accepted"
              ? t("Zalo đã tiếp nhận", "Accepted by Zalo")
              : r?.state === "rejected"
                ? t("Bị từ chối · gửi thủ công", "Rejected · share manually")
                : r?.state
                  ? t("Chưa rõ · kiểm tra Zalo", "Unknown · check Zalo")
                  : r?.connected
                    ? t("Sẵn sàng", "Ready")
                    : t("Gửi thủ công", "Manual sharing")}
            {r?.connected &&
              r.state === "accepted" &&
              r.attempt === 1 &&
              r.ready && (
                <button disabled={!!progress} onClick={() => notify([e], 2)}>
                  {t("Nhắc trả", "Remind")}
                </button>
              )}
          </p>
        );
      })}
      {batch.length > 0 && (
        <button
          className="cta"
          disabled={!!progress}
          onClick={() => notify(batch, 1)}
        >
          {t("Gửi QR riêng", "Send private QRs")} · {batch.length}
        </button>
      )}
      {progress && <p role="status">{progress}</p>}
      {failed && (
        <p role="alert">
          {t(
            "Kiểm tra trạng thái trước khi gửi lại.",
            "Check request status before sharing manually.",
          )}
        </p>
      )}
    </section>
  );
}
function Contacts({
  d,
  copy,
  contacts,
  t,
  send,
}: {
  d: Data;
  copy: (s: string) => Promise<void>;
  contacts: Contact[];
  t: T;
  send: (a: string, b?: object) => Promise<boolean>;
}) {
  const [editing, edit] = useState("");
  const current = contacts.find((c) => c.id === editing);
  const [query, search] = useState("");
  const [failed, fail] = useState(false);
  function select(id: string) {
    edit(id);
    fail(false);
  }
  const normalize = (value: string) =>
    value
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .replaceAll("đ", "d")
      .replace(/\s/g, "");
  const visible = contacts
    .filter((c) =>
      normalize(c.name + " " + c.zalo.slice(16)).includes(normalize(query)),
    )
    .sort((a, b) => a.name.localeCompare(b.name, "vi"));
  return (
    <div className="addressBook">
      <div className="bookTools">
        <label>
          <Glyph icon="search" />
          <input
            type="search"
            aria-label={t("Tìm liên hệ", "Search contacts")}
            placeholder={t("Tên hoặc số Zalo", "Name or Zalo number")}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <button
          className="addPerson"
          aria-label={t("Thêm liên hệ", "New contact")}
          onClick={() => select("new")}
        >
          <Glyph icon="plus" />
        </button>
      </div>
      <h2>
        {t("Danh bạ Zalo của tôi", "My Zalo contacts")} · {contacts.length}
      </h2>
      {!contacts.length ? (
        <section className="emptyBook">
          <Glyph icon="people" />
          <h3>{t("Lưu liên hệ đầu tiên", "Save your first contact")}</h3>
          <p>
            {t(
              "Chọn nhanh khi đặt món và gửi liên kết thanh toán riêng qua Zalo.",
              "Pick them when ordering and send their private payment link via Zalo.",
            )}
          </p>
          <button className="cta" onClick={() => select("new")}>
            {t("Thêm liên hệ", "Add contact")}
          </button>
        </section>
      ) : (
        <>
          {visible.length === 0 && (
            <p>{t("Không tìm thấy liên hệ", "No contacts found")}</p>
          )}
          <div className="directory">
            {visible.map((c) => {
              const words = c.name.trim().split(/\s+/);
              const initials = (
                words[0][0] + (words.length > 1 ? words.at(-1)![0] : "")
              ).toUpperCase();
              return (
                <div className="contactRow" key={c.id}>
                  <button
                    aria-label={t("Sửa ", "Edit ") + c.name}
                    onClick={() => select(c.id)}
                  >
                    <span
                      aria-hidden="true"
                      className="initials"
                      style={{
                        background: [
                          "#d6f699",
                          "#ffc8ac",
                          "#d8d5ff",
                          "#bdeada",
                        ][c.name.charCodeAt(0) % 4],
                      }}
                    >
                      {initials}
                    </span>
                    <div>
                      <strong>{c.name}</strong>
                      <span>
                        {c.zalo.slice(16)}
                        {d.bot &&
                          (d.links[c.id]?.confirmed
                            ? " · ✓ Bot"
                            : t(" · Chưa kết nối", " · Unlinked"))}
                      </span>
                    </div>
                  </button>
                  <a
                    className="chatLink"
                    href={c.zalo}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={"Zalo · " + c.name}
                  >
                    Zalo <Glyph icon="arrow" />
                  </a>
                </div>
              );
            })}
          </div>
          <p className="privacy">
            <Glyph icon="key" />
            {t(
              "Chỉ bạn xem được danh bạ này.",
              "Only you can see these contacts.",
            )}
          </p>
        </>
      )}
      {editing && (
        <Sheet
          title={
            current
              ? t("Sửa liên hệ", "Edit contact")
              : t("Liên hệ mới", "New contact")
          }
          label={t("Đóng", "Close")}
          close={() => select("")}
        >
          {current && d.bot && (
            <Pair {...{ d, t, send, copy }} target={current.id} />
          )}
          {failed && (
            <p role="alert">
              {t(
                "Kiểm tra liên hệ trùng hoặc thử lại.",
                "Check for a duplicate Zalo contact or try again.",
              )}
            </p>
          )}
          <form
            key={editing}
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget,
                f = new FormData(form);
              if (
                await send("contact", {
                  contact: {
                    id: current?.id,
                    name: f.get("contactName"),
                    zalo: f.get("personZalo"),
                  },
                })
              ) {
                form.reset();
                search("");
                select("");
              } else fail(true);
            }}
          >
            <label>
              {t("Tên", "Name")}
              <input
                required
                name="contactName"
                maxLength={40}
                defaultValue={current?.name}
              />
            </label>
            <ZaloField t={t} value={current?.zalo} />
            <button className="cta">
              {current
                ? t("Lưu thay đổi", "Save changes")
                : t("Thêm liên hệ", "Add contact")}
            </button>
            {current && (
              <button
                type="button"
                className="removeContact"
                onClick={async () => {
                  if (
                    confirm(
                      t("Xóa liên hệ ", "Delete contact ") + current.name + "?",
                    )
                  ) {
                    if (
                      await send("removeContact", {
                        contact: { id: current.id },
                      })
                    )
                      select("");
                    else fail(true);
                  }
                }}
              >
                {t("Xóa liên hệ", "Delete contact")}
              </button>
            )}
          </form>
        </Sheet>
      )}
    </div>
  );
}
const glyphs = {
  repeat:
    "M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4m14-1v2a3 3 0 0 1-3 3H3",
  globe:
    "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2c-6 5-6 15 0 20 6-5 6-15 0-20",
  moon: "M21 14A9 9 0 0 1 10 3a9.5 9.5 0 1 0 11 11Z",
  plus: "M5 12h14M12 5v14",
  key: "M14 13a6 6 0 1 0-3-3L3 18v3h4v-3h3v-2l4-3Zm3-6h.01",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6",
  arrow: "M5 19 19 5M6 5h13v13",
  people:
    "M16 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM19 7v6m-3-3h6",
};
function Glyph({ icon }: { icon: keyof typeof glyphs }) {
  return (
    <svg
      width="21"
      height="21"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
      viewBox="0 0 24 24"
    >
      <path d={glyphs[icon]} />
    </svg>
  );
}
